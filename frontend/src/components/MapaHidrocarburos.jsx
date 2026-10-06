import { useEffect, useMemo } from 'react';
import { MapContainer, GeoJSON, CircleMarker, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Mapa del modulo Hidrocarburos: mismo fondo que MapView.jsx (limites del IGN,
// sin TileLayer externo) pero con sus propias capas -> se mantiene como
// componente aparte, sin tocar MapView.jsx, para no mezclar la logica de
// choropleth de deforestacion (gravedad ha/año) con esto.
const ARGENTINA_CENTER = [-38.4161, -63.6167];
const ARGENTINA_ZOOM = 4;

const estiloLimites = {
  color: '#1e3d38',
  weight: 1,
  fillColor: '#13251f',
  fillOpacity: 1,
  interactive: false,
};

const AZUL_POZO = '#3b82f6';
const AZUL_CUENCA = '#60a5fa';
const ROJO_SISMO = '#ef4444';

function pozoPointToLayer(feature, latlng) {
  return L.circleMarker(latlng, { radius: 2.5, color: AZUL_POZO, fillColor: AZUL_POZO, fillOpacity: 0.6, weight: 0 });
}

function pozoOnEachFeature(feature, layer) {
  const p = feature.properties || {};
  layer.bindTooltip(
    `<strong>${p.yacimiento || 'Pozo'}</strong><br/>${p.cuenca}, ${p.PROVINCIA}<br/>Año ${p.anio}`,
    { sticky: true },
  );
}

function sismoPointToLayer(feature, latlng) {
  const magnitud = feature.properties?.magnitud || 3;
  const radio = Math.min(3 + magnitud, 12);
  return L.circleMarker(latlng, { radius: radio, color: ROJO_SISMO, fillColor: ROJO_SISMO, fillOpacity: 0.45, weight: 1 });
}

function sismoOnEachFeature(feature, layer) {
  const p = feature.properties || {};
  // Ya vienen filtrados a solo candidatos a inducido (ver sismosFiltrados),
  // asi que la aclaracion es fija, no condicional.
  layer.bindTooltip(
    `<strong>M ${p.magnitud}</strong> (${p.tipoMagnitud})<br/>${p.cuenca}<br/>${p.fecha} ${p.hora}<br/><em>candidato a sismicidad inducida</em>`,
    { sticky: true },
  );
}

function AjustarVista({ geojson }) {
  const map = useMap();
  useEffect(() => {
    if (!geojson?.features?.length) return;
    const layer = L.geoJSON(geojson);
    const bounds = layer.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [30, 30] });
  }, [geojson, map]);
  return null;
}

export default function MapaHidrocarburos({
  limites,
  pozosGeojson,
  sismosGeojson,
  cuencas, // resumen liviano de /hidrocarburos/cuencas (todas, incluidas las en cero)
  cuencasSeleccionadas, // claves elegidas en el TopBar, [] = todas
  cargando,
}) {
  const hayFiltro = cuencasSeleccionadas?.length > 0;

  const pozosFiltrados = useMemo(() => {
    if (!pozosGeojson) return null;
    if (!hayFiltro) return pozosGeojson;
    return {
      ...pozosGeojson,
      features: pozosGeojson.features.filter((f) => cuencasSeleccionadas.includes((f.properties?.cuenca || '').toUpperCase())),
    };
  }, [pozosGeojson, hayFiltro, cuencasSeleccionadas]);

  // Sismos: solo se pintan los "asociados", es decir los candidatos a
  // sismicidad inducida (mismo criterio que la caja "Sismos asociados" del
  // sidebar) -> un sismo tectonico comun de la zona no tiene nada que ver con
  // la fractura, mostrar los 299 sin distincion exageraba la asociacion.
  const sismosFiltrados = useMemo(() => {
    if (!sismosGeojson) return null;
    const soloAsociados = {
      ...sismosGeojson,
      features: sismosGeojson.features.filter((f) => f.properties?.candidatoInducido),
    };
    if (!hayFiltro) return soloAsociados;
    return {
      ...soloAsociados,
      features: soloAsociados.features.filter((f) => cuencasSeleccionadas.includes((f.properties?.cuenca || '').toUpperCase())),
    };
  }, [sismosGeojson, hayFiltro, cuencasSeleccionadas]);

  // Cuencas sin geometria de pozos (Cuyana/Noroeste, ver nota_ubicacion de
  // hidrocarburos.json): se marcan con un circulo en su ubicacion
  // aproximada, con tooltip al pasar el cursor. Las que SI tienen pozos
  // (Neuquina/Golfo San Jorge/Austral) llevan un marcador mas grande en su
  // centroide real, ademas de la nube de puntos de pozos. Las cuencas SIN
  // produccion registrada (c.activa === false) se sacan del mapa por
  // completo (pedido de Valentina) -> antes se mostraban en gris como
  // referencia, ahora ni entran a cuencasVisibles.
  const cuencasVisibles = useMemo(() => {
    if (!cuencas) return [];
    return cuencas.filter(
      (c) => c.activa && !c.excluirDelMapa && c.ubicacion && (!hayFiltro || cuencasSeleccionadas.includes(c.clave)),
    );
  }, [cuencas, hayFiltro, cuencasSeleccionadas]);

  return (
    // z-0 ademas de "relative": crea un contexto de apilamiento propio para
    // que los controles internos de Leaflet (z-index alto, mas visible al
    // hacer zoom) queden contenidos DENTRO del mapa y no le tapen los
    // desplegables a la TopBar (ver mismo comentario en MapView.jsx).
    <div className="relative z-0 h-full w-full">
      <MapContainer
        center={ARGENTINA_CENTER}
        zoom={ARGENTINA_ZOOM}
        className="h-full w-full bg-terra-bg"
        zoomControl={false}
        attributionControl={false}
      >
        {limites && <GeoJSON data={limites} style={estiloLimites} />}

        {pozosFiltrados && (
          <GeoJSON key={`pozos-${cuencasSeleccionadas.join(',')}`} data={pozosFiltrados} pointToLayer={pozoPointToLayer} onEachFeature={pozoOnEachFeature} />
        )}

        {sismosFiltrados && (
          <GeoJSON key={`sismos-${cuencasSeleccionadas.join(',')}`} data={sismosFiltrados} pointToLayer={sismoPointToLayer} onEachFeature={sismoOnEachFeature} />
        )}

        {cuencasVisibles.map((c) => (
          <CircleMarker
            key={c.clave}
            center={[c.ubicacion.lat, c.ubicacion.lon]}
            radius={c.ubicacion.fuente === 'centroide_pozos' ? 9 : 7}
            color={AZUL_CUENCA}
            fillColor={AZUL_CUENCA}
            fillOpacity={0.5}
            weight={2}
          >
            <Tooltip sticky>
              <strong>{c.cuenca}</strong>
              <br />
              {c.provincias?.join(', ') || 'Sin provincia registrada'}
              <br />
              Con producción registrada
              {c.ubicacion.fuente === 'aproximada' && (
                <>
                  <br />
                  <em>Ubicación aproximada ({c.ubicacion.confianza} confianza)</em>
                </>
              )}
            </Tooltip>
          </CircleMarker>
        ))}

        <AjustarVista geojson={hayFiltro ? pozosFiltrados : limites} />
      </MapContainer>

      <div className="absolute bottom-4 left-4 z-[1000] rounded-md border border-terra-border bg-terra-panel px-3 py-2 shadow text-terra-text">
        <p className="text-[11px] text-terra-muted mb-1.5">Referencias</p>
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: AZUL_POZO }} />
            <span className="text-[10px] text-terra-muted">Pozo de fractura</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: AZUL_CUENCA }} />
            <span className="text-[10px] text-terra-muted">Cuenca con producción</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: ROJO_SISMO }} />
            <span className="text-[10px] text-terra-muted">Sismo asociado (candidato a inducido)</span>
          </div>
        </div>
      </div>

      {cargando && (
        <div className="absolute inset-0 flex items-center justify-center bg-terra-bg/60 text-terra-muted text-sm pointer-events-none">
          Cargando datos de Hidrocarburos...
        </div>
      )}
    </div>
  );
}
