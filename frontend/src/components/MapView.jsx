import { useEffect } from 'react';
import { MapContainer, GeoJSON, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const ARGENTINA_CENTER = [-38.4161, -63.6167];
const ARGENTINA_ZOOM = 4;

// Sin TileLayer: no se pide ningun mapa base a un servicio externo (CARTO,
// OpenStreetMap, Mapbox, Google...), asi que no hay ninguna atribucion/credito
// obligatorio que mostrar. Leaflet en si mismo (la libreria) tampoco lo exige,
// solo lo agrega por defecto como cortesia. Lo unico que se dibuja es tu propio
// GeoJSON: el de deforestacion (rojo) y, si sumamos el archivo de limites del
// IGN, el contorno de provincias/departamentos como fondo de contexto.

// Escala de gravedad verde -> amarillo -> naranja -> rojo, con CORTES FIJOS
// en hectareas/anio (no relativos al maximo de la consulta actual: antes un
// mismo valor podia verse rojo en una provincia y verde en "Todas" solo
// porque cambiaba el maximo de esa consulta puntual). No existe un estandar
// oficial para esto -ni UMSEF/Ministerio de Ambiente ni Global Forest Watch
// clasifican asi la deforestacion, y el rojo/amarillo/verde de la Ley de
// Bosques (OTBN) es otra cosa (valor de conservacion del suelo, no ritmo de
// perdida)-, asi que los cortes se definieron sobre la distribucion real de
// este dataset propio. Recalculados el 29/9/2026 sobre el dataset completo
// actual (2001-2024, 9.378 filas departamento-anio): mediana=26,28,
// percentil75=274,48, percentil90=1.765,78 ha/año -> redondeados a 25/275/1750
// para que sean numeros faciles de leer, sin mover el reparto real (da
// 49,4%/25,6%/14,9%/10,1%, practicamente el 50/25/15/10 buscado). Si el
// dataset crece con años nuevos conviene recalcular esta distribucion de
// nuevo mas adelante, no asumir que estos cortes quedan fijos para siempre.
const CORTES_GRAVEDAD = [
  { hasta: 25, color: 'rgb(12, 163, 12)', etiqueta: '< 25 ha/año' },
  { hasta: 275, color: 'rgb(250, 178, 25)', etiqueta: '25 – 275 ha/año' },
  { hasta: 1750, color: 'rgb(236, 131, 90)', etiqueta: '275 – 1.750 ha/año' },
  { hasta: Infinity, color: 'rgb(208, 59, 59)', etiqueta: '> 1.750 ha/año' },
];

function colorPorGravedad(haPorAnio) {
  const nivel = CORTES_GRAVEDAD.find((c) => haPorAnio <= c.hasta);
  return nivel.color;
}

// La tasa se calcula en hectareas POR AÑO del rango de cada feature (usa
// desde/hasta que ya vienen en las properties), no el acumulado crudo: asi
// seleccionar 2 años o 17 años no cambia el color de un mismo ritmo de
// deforestacion.
// Funcion ya resuelta (no una fabrica): mantiene SIEMPRE la misma identidad
// de referencia entre renders. Antes `estiloFeature()` se llamaba inline en
// el JSX y devolvia una funcion nueva en cada render -> react-leaflet mira la
// identidad de `style` y, si cambia, vuelve a aplicar .setStyle() a TODOS los
// departamentos ya dibujados aunque el resultado sea exactamente igual (por
// ejemplo, en cada re-render mientras cargandoMapa pasa de true a false). Ver
// 2.2 de la revision general.
function estiloFeature(feature) {
  const p = feature.properties || {};
  const hectareas = p.hectareas || 0;
  const anios = p.desde != null && p.hasta != null ? Number(p.hasta) - Number(p.desde) + 1 : 1;
  const haPorAnio = anios > 0 ? hectareas / anios : hectareas;
  const color = colorPorGravedad(haPorAnio);
  return {
    color,
    weight: 1,
    fillColor: color,
    fillOpacity: 0.55,
  };
}

const estiloLimites = {
  color: '#1e3d38',
  weight: 1,
  fillColor: '#13251f',
  fillOpacity: 1,
  interactive: false,
};

// limites de departamento: mismo tono que el de provincia pero con un trazo
// mas fino y sin relleno, para que se lea como subdivision interna y no
// compita con el contorno de provincia ni con el color de deforestacion
const estiloDepartamentos = {
  color: '#2d5049',
  weight: 0.5,
  opacity: 0.7,
  fillOpacity: 0,
  interactive: false,
};

// Contorno de provincia, pedido de Valentina (antes casi no se notaba: el
// trazo de estiloLimites de arriba es casi del mismo tono que su propio
// relleno, y ademas queda TAPADO por los trazos de departamento y del
// choropleth de deforestacion, que se dibujan despues/encima). En vez de
// tocar estiloLimites (sigue haciendo su trabajo de relleno de fondo del
// pais, capa de mas abajo), esto es una SEGUNDA capa con la misma geometria
// de limites, sin relleno (fillOpacity 0) y dibujada AL FINAL -> por encima
// de departamentos y del choropleth, para que el contorno azul se vea
// siempre entero en vez de competir con lo que haya debajo. Mismo azul que
// ya se usa en Hidrocarburos (AZUL_POZO/Petroleo, #3987e5 en MapaHidrocarburos.jsx/
// GraficoModalHidrocarburos.jsx) para no inventar un segundo azul de
// referencia en la app.
const estiloContornoProvincias = {
  color: '#3987e5',
  weight: 1.5,
  opacity: 0.9,
  fillOpacity: 0,
  interactive: false,
};

// "Imagen satelital": aclara que el numero de este tooltip (por
// departamento, al pasar el cursor por el mapa) sale de la estimacion
// satelital (Hansen/GFW), no del dato oficial de UMSEF que se ve en el
// sidebar -> son dos fuentes distintas y pueden no coincidir. Sin "i" aca
// (pedido de Valentina: el detalle de por que se puede llegar a este nivel
// de departamento/localidad va en el "i" de "Estimación satelital" en
// Sidebar.jsx, no acá -> este tooltip lo arma Leaflet como HTML plano
// directo al DOM via bindTooltip, fuera del arbol de React, asi que un
// segundo nivel de hover con estado propio hubiera sido mas fragil que
// tenerlo en un solo lugar).
function onEachFeature(feature, layer) {
  const p = feature.properties || {};
  const hectareas = p.hectareas != null ? p.hectareas.toLocaleString('es-AR') : '—';
  const rango = p.desde === p.hasta ? p.hasta : `${p.desde}–${p.hasta}`;
  layer.bindTooltip(
    `<strong>${p.departamento}</strong>, ${p.provincia}<br/>${hectareas} ha (${rango})` +
      `<div style="margin-top:4px;font-size:10px;color:#666;">Estimación satelital</div>`,
    { sticky: true },
  );
}

// activo: Deforestacion e Hidrocarburos ahora quedan SIEMPRE montados (ver
// App.jsx) -> el que no esta activo se oculta con CSS (display:none) en vez
// de desmontarse, para no pagar de nuevo el costo de inicializar Leaflet y
// redibujar todos los poligonos cada vez que Valentina cambia de modulo
// (antes tardaba ~1,5s en percibirse, aunque el geojson ya estuviera en
// cache y no hiciera falta ningun pedido de red nuevo). Mientras un mapa
// esta oculto, Leaflet no sabe su tamaño real -> apenas vuelve a estar
// activo hay que avisarle (invalidateSize) y recien ahi reajustar la vista;
// no hace falta preservar el zoom/paneo que tenia antes de ocultarse
// (pedido de Valentina), asi que siempre se vuelve a encuadrar el geojson
// actual, igual que lo hacia el remontaje viejo.
function AjustarVista({ geojson, activo = true }) {
  const map = useMap();
  useEffect(() => {
    if (!activo) return;
    map.invalidateSize();
    if (!geojson?.features?.length) return;
    const layer = L.geoJSON(geojson);
    const bounds = layer.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30] });
  }, [geojson, map, activo]);
  return null;
}

// Reemplaza el viejo minimizar/maximizar (que tapaba topbar y sidebar) por
// zoom in/out directo sobre el mapa, con icono de lupa +/- (pedido de
// Valentina: nunca sacar el sidebar). Va DENTRO de MapContainer (igual que
// AjustarVista) para poder usar useMap() y llamar zoomIn()/zoomOut() sobre
// la instancia real de Leaflet; se usa en vez de reactivar zoomControl de
// Leaflet para mantener la posicion/estilo propios (ver zoomControl={false}
// mas abajo) y no competir en z-index con los desplegables de la TopBar.
function ControlesZoom() {
  const map = useMap();
  return (
    <div className="absolute bottom-4 right-4 z-[1000] flex gap-1.5">
      <button
        type="button"
        onClick={() => map.zoomIn()}
        title="Acercar"
        aria-label="Acercar mapa"
        className="flex h-8 w-8 items-center justify-center rounded-md border border-terra-border bg-terra-panel text-terra-text shadow hover:bg-terra-card"
      >
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="6.8" cy="6.8" r="4.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 14l-3.8-3.8M6.8 4.7v4.2M4.7 6.8h4.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <button
        type="button"
        onClick={() => map.zoomOut()}
        title="Alejar"
        aria-label="Alejar mapa"
        className="flex h-8 w-8 items-center justify-center rounded-md border border-terra-border bg-terra-panel text-terra-text shadow hover:bg-terra-card"
      >
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
          <circle cx="6.8" cy="6.8" r="4.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 14l-3.8-3.8M4.7 6.8h4.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}

export default function MapView({
  rangoLabel,
  capaKey,
  geojson,
  limites,
  departamentos,
  cargando,
  error,
  titulo,
  activo = true,
}) {
  const hayDatos = Boolean(geojson?.features?.length);

  return (
    // z-0 (ademas de "relative"): sin un z-index explicito, este div NO
    // forma un contexto de apilamiento propio, y los controles internos de
    // Leaflet (z-index:1000 en .leaflet-top/.leaflet-control-container,
    // sobre todo visible al hacer zoom) terminan compitiendo por z-index
    // directamente contra los desplegables de la TopBar en vez de quedar
    // contenidos adentro del mapa. Con z-0 sí se crea ese contexto propio:
    // todo lo de Leaflet queda encerrado aca adentro, sin poder taparle
    // nada a elementos de afuera (ver tambien TopBar.jsx, que ahora tiene
    // z-30 en el header).
    <div className="relative z-0 h-full w-full">
      {titulo && (
        <div className="absolute top-3 left-3 z-[1000] rounded-md border border-terra-border bg-terra-panel px-3 py-1.5 shadow text-terra-text text-sm font-semibold">
          {titulo}
        </div>
      )}

      <MapContainer
        center={ARGENTINA_CENTER}
        zoom={ARGENTINA_ZOOM}
        className="h-full w-full bg-terra-bg"
        zoomControl={false}
        attributionControl={false}
      >
        {limites && <GeoJSON data={limites} style={estiloLimites} />}
        {departamentos && <GeoJSON data={departamentos} style={estiloDepartamentos} />}
        {geojson && (
          <GeoJSON key={capaKey} data={geojson} style={estiloFeature} onEachFeature={onEachFeature} />
        )}
        {/* Contorno de provincia por encima de todo lo anterior -> ver
            comentario de estiloContornoProvincias. */}
        {limites && <GeoJSON data={limites} style={estiloContornoProvincias} />}
        <AjustarVista geojson={geojson} activo={activo} />
        <ControlesZoom />
      </MapContainer>

      {/* Credito de Hansen/UMD/Google/USGS/NASA, esquina inferior izquierda,
          chico y en gris (texto plano, sin recuadro, con sombra leve para que
          se lea igual sobre cualquier color del mapa) - exigido por la
          licencia CC BY 4.0 del dataset, ver comentario en FuentesModal.jsx
          (el mismo credito corto vive ahi tambien, en el modal de Fuentes).
          pointer-events-none: es solo informativo, no debe interceptar el
          pan/zoom del mapa en esa esquina. */}
      <p
        className="absolute bottom-1 left-2 z-[1000] text-[10px] text-terra-muted/90 pointer-events-none"
        style={{ textShadow: '0 1px 2px rgba(0,0,0,0.7)' }}
      >
        Source: Hansen/UMD/Google/USGS/NASA
      </p>

      {hayDatos && (
        <div className="absolute bottom-4 left-4 z-[1000] rounded-md border border-terra-border bg-terra-panel px-3 py-2 shadow text-terra-text">
          <p className="text-[11px] text-terra-muted mb-1.5">Gravedad (ha/año)</p>
          <div className="flex flex-col gap-1">
            {CORTES_GRAVEDAD.map((nivel) => (
              <div key={nivel.etiqueta} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: nivel.color }} />
                <span className="text-[10px] text-terra-muted">{nivel.etiqueta}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {cargando && (
        <div className="absolute inset-0 flex items-center justify-center bg-terra-bg/60 text-terra-muted text-sm pointer-events-none">
          Cargando datos de {rangoLabel}...
        </div>
      )}
      {error && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 rounded-md border border-terra-border bg-terra-panel px-4 py-2 text-sm text-red-400">
          {error}
        </div>
      )}
    </div>
  );
}
