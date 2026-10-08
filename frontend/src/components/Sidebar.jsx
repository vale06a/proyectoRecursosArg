import { compararArea } from '../utils/compararArea';
import Noticias from './Noticias';
import IconoInfo from './IconoInfo';

function rangoAnios(anios) {
  if (!anios || anios.length === 0) return '';
  if (anios.length === 1) return String(anios[0]);
  return `${Math.min(...anios)}–${Math.max(...anios)}`;
}

// El icono "i" con tooltip al pasar el cursor (o foco de teclado) vive en
// IconoInfo.jsx, compartido con HidrocarburosSidebar.jsx -> antes cada uso
// de aca repetia su propio useState + onMouseEnter/onMouseLeave/onFocus/
// onBlur, ver 3 de la revision general.

export default function Sidebar({
  provincia,
  desde,
  hasta,
  totalHectareasAcumulado,
  hectareasAnio,
  cargando,
  oficialTotalHectareasAcumulado,
  oficialHectareasAnio,
  oficialAniosSinCobertura,
  oficialAniosParcial,
  oficialProvinciasParcial,
  oficialAnioHastaEsPropio,
  oficialAnioHastaUnidad,
  oficialAniosSinDatoOficial,
  oficialRangoAmpliado,
  oficialDesdeEfectivo,
  oficialHastaEfectivo,
  oficialUnidadesInvolucradas,
  oficialProvinciasEstimadas,
  oficialAniosEstimacion,
  cargandoOficial,
  temperaturaHasta,
  temperaturaDesde,
  temperaturaVariacion,
  cargandoTemperatura,
  noticias,
  cargandoNoticias,
}) {
  const formatear = (n) => (n == null ? '—' : `${Math.round(n).toLocaleString('es-AR')} ha`);

  // Comparaciones de superficie (canchas de futbol, CABA, etc.), elegidas
  // automaticamente segun el tamano de cada total oficial mostrado - ver
  // utils/compararArea.js. Solo para los valores de UMSEF, que es el dato
  // que se muestra en el recuadro principal.
  const comparacionAcumulado = compararArea(oficialTotalHectareasAcumulado);
  const comparacionAnio = compararArea(oficialHectareasAnio);

  // Recuadro "Oficial (UMSEF)": UMSEF no publico cifra anual antes de 2014,
  // sino dos totales unicos multi-anio (2008-2011 y 2011-2013, ver
  // build_totales_oficiales.py). Para los anios en los que ni siquiera eso
  // hay (hoy en dia, antes de 2007) se muestra directamente "Sin datos" en
  // vez de un numero (ver oficialAniosSinDatoOficial, que llega ya calculado
  // sobre el rango EFECTIVO - ver mas abajo -, y la prop
  // oficialAnioHastaEsPropio para "Solo año"). 2014-2017 tienen cobertura
  // oficial pero les falta alguna provincia chica en superficie de bosque
  // nativo - ese caso si sigue avisandose con texto, porque ahi el numero
  // mostrado ES oficial (solo incompleto en geografia).
  const mostrarAcumuladoSinDatos = oficialAniosSinDatoOficial?.length > 0;

  // "Rango ampliado": si el rango elegido corta a la mitad el total unico
  // 2008-2011 o 2011-2013, el backend ya sumo la unidad ENTERA (no se puede
  // desglosar por año sin inventar un promedio) y devuelve el rango que ese
  // numero en verdad representa en oficialDesdeEfectivo/oficialHastaEfectivo
  // (por ej. elegis 2009-2012 y el Acumulado oficial que ves es el de
  // 2008-2012). El recuadro satelital de abajo, en cambio, siempre muestra
  // el rango elegido tal cual (desde-hasta), sin ampliar.
  const hayRangoAmpliado = oficialRangoAmpliado && oficialUnidadesInvolucradas?.length > 0;
  const acumuladoDesdeMostrado = hayRangoAmpliado ? oficialDesdeEfectivo : desde;
  const acumuladoHastaMostrado = hayRangoAmpliado ? oficialHastaEfectivo : hasta;

  // Texto que explica la ampliacion: nombra el/los periodo(s) UMSEF
  // involucrados (etiqueta ya viene como "2008-2011") y aclara a que rango
  // corresponde en verdad el numero mostrado.
  const leyendaRangoAmpliado = (() => {
    if (!hayRangoAmpliado) return null;
    const etiquetas = oficialUnidadesInvolucradas.map((u) => u.etiqueta);
    const listado =
      etiquetas.length === 1
        ? `el período ${etiquetas[0]}`
        : `los períodos ${etiquetas.slice(0, -1).join(', ')} y ${etiquetas[etiquetas.length - 1]}`;
    return `Los datos oficiales de UMSEF registran ${listado} en un único total, sin desglose por año, por lo que el acumulado mostrado corresponde al rango ${acumuladoDesdeMostrado}–${acumuladoHastaMostrado} en vez de ${desde}–${hasta}.`;
  })();
  // Aviso del pico de 2008: se muestra SOLO si "desde" o "hasta" (los limites
  // elegidos, no cualquier anio que quede en el medio del rango) caen en la
  // ventana 2006-2010 -> ej. 2006-2024 muestra el aviso (desde=2006 es
  // limite), pero 2000-2024 no lo muestra aunque 2008 quede adentro, porque
  // ninguno de los dos limites esta en esa ventana. El texto cambia segun si
  // el limite en la ventana es "hasta" (se ve tal cual en "Solo año") o solo
  // "desde" (se nota en el "Acumulado", diluido entre mas años, no en "Solo
  // año" que muestra otro anio).
  const ANIOS_VENTANA_2008 = [2006, 2007, 2008, 2009, 2010];
  const hastaEnVentana2008 = hasta !== '—' && ANIOS_VENTANA_2008.includes(Number(hasta));
  const desdeEnVentana2008 = desde !== '—' && ANIOS_VENTANA_2008.includes(Number(desde));
  const mostrarAviso2008 = hastaEnVentana2008 || desdeEnVentana2008;

  // Mismo criterio que leyendaRangoAmpliado (arriba), pero para el recuadro
  // de "Solo año": cuando el anio hasta elegido cae dentro de una unidad
  // multi-anio de UMSEF (ej. 2012 dentro de "2011-2013"), el numero mostrado
  // ya no es "Sin datos" sino el total real de esa unidad completa (ver
  // oficialAnioHastaUnidad, llega desde anio_hasta_fuente==='oficial_ampliado'
  // en /api/totales-oficiales/rango) -> este aviso aclara que rango
  // representa en verdad ese numero.
  const leyendaAnioAmpliado = oficialAnioHastaUnidad
    ? `Los datos oficiales de UMSEF registran el período ${oficialAnioHastaUnidad.etiqueta} en un único total, sin desglose por año, por lo que el valor de "Año ${oficialAnioHastaUnidad.inicio}–${oficialAnioHastaUnidad.fin}" corresponde a ese período completo en vez de solo ${hasta}.`
    : null;

  // Aviso de provincias sin dato oficial en el rango (ej. Mendoza): antes se
  // mostraba siempre debajo del recuadro, igual que los otros avisos.
  // Pedido de Valentina: que aparezca solo al pasar el cursor por el icono
  // "i" de arriba (junto con la explicacion general de UMSEF), con una
  // aclaracion mas explicita de que UMSEF directamente no publica dato
  // oficial para esa provincia en esos anios (no es que el numero mostrado
  // la "excluya" de paso, no existe esa informacion oficial).
  const avisoProvinciasParcial = oficialAniosParcial?.length
    ? (() => {
        const provincias = oficialProvinciasParcial?.length ? oficialProvinciasParcial.join(', ') : 'algunas provincias';
        const esPlural = (oficialProvinciasParcial?.length || 0) > 1;
        return `La cifra oficial de ${rangoAnios(oficialAniosParcial)} no incluye datos de ${provincias}: no hay información oficial de UMSEF disponible para ${esPlural ? 'esas provincias' : 'esa provincia'} en esos años.`;
      })()
    : null;

  const avisos = [];
  if (!mostrarAcumuladoSinDatos && leyendaRangoAmpliado) {
    avisos.push(leyendaRangoAmpliado);
  }
  if (leyendaAnioAmpliado) {
    avisos.push(leyendaAnioAmpliado);
  }
  // Provincias completadas con una estimación (repartida de un informe
  // regional que no publica cifra anual, ver Fuentes) en vez de una medición
  // anual exacta de UMSEF - distinto del aviso de "sin dato" de arriba, que
  // es para provincias que directamente no tienen ningún valor. El nombre
  // completo de Tierra del Fuego (el mismo que se usa para cruzar con el
  // geojson de límites) queda muy largo para este texto -> se acorta solo
  // acá, para mostrar.
  if (!mostrarAcumuladoSinDatos && oficialProvinciasEstimadas?.length) {
    const provinciasCorto = oficialProvinciasEstimadas.map((p) =>
      p === 'Tierra del Fuego, Antártida e Islas del Atlántico Sur' ? 'Tierra del Fuego' : p,
    );
    // Antes decia "la cifra oficial de {acumuladoDesde}-{acumuladoHasta}"
    // (el RANGO ACUMULADO ENTERO que se esta mostrando, ej. 2007-2024) aunque
    // la Patagonia solo se estima hasta 2017 (desde 2018 ya hay medicion
    // anual real) -> pedido de Valentina, corregido para que el aviso hable
    // del rango en el que la estimacion REALMENTE aplica (mismo patron que
    // el aviso de "no incluye datos de Mendoza" de arriba, con
    // oficialAniosParcial). Si por algun motivo no llega el detalle por año
    // (oficialAniosEstimacion vacio), se cae al rango acumulado como antes,
    // para no dejar el aviso sin ningun rango.
    const rangoEstimacion = oficialAniosEstimacion?.length
      ? rangoAnios(oficialAniosEstimacion)
      : `${acumuladoDesdeMostrado}–${acumuladoHastaMostrado}`;
    avisos.push(
      `La cifra oficial de ${rangoEstimacion} incluye una estimación (no una medición anual exacta) para ${provinciasCorto.join(', ')}, porque hasta 2017 el Bosque Andino Patagónico se medía cada cuatro años.`,
    );
  }

  return (
    <aside className="w-[28rem] shrink-0 h-full overflow-y-auto bg-terra-panel border-r border-terra-border px-5 py-5 text-terra-text">
      <h2 className="text-[13px] font-semibold tracking-wide">Totales de</h2>
      {/* Mismo tamano que el titulo de cuenca en HidrocarburosSidebar
          (text-xl font-bold text-terra-accent), pedido por Valentina para
          que las dos sidebars se vean uniformes. */}
      <p className="text-xl font-bold text-terra-accent mt-1">
        {provincia === 'Todas' ? 'Todo el país' : provincia} · {desde}–{hasta}
      </p>

      {/* Oficial (UMSEF): recuadro principal */}
      <div className="rounded-lg border border-terra-accent/50 bg-terra-card px-3.5 py-3 mt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] font-medium text-terra-text">Oficial (UMSEF)</p>
          <IconoInfo
            label="Más información sobre el dato oficial"
            texto={
              <>
                <p>
                  Todos los datos fueron recopilados de los informes oficiales de la UMSEF (Unidad de Manejo del Sistema de Evaluación Forestal), dependiente de la Secretaría de Ambiente de la Nación. Para el período 2001–2006, dicho organismo no publica información oficial desagregada por provincia, motivo por el cual no se dispone de dato oficial correspondiente a esos años.
                </p>
                {avisoProvinciasParcial && <p className="mt-2">{avisoProvinciasParcial}</p>}
              </>
            }
          />
        </div>
        <div className="grid grid-cols-2 gap-3 mt-2">
          <div>
            <p className="text-xl font-semibold text-terra-accent">
              {cargandoOficial ? '—' : mostrarAcumuladoSinDatos ? 'Sin datos' : formatear(oficialTotalHectareasAcumulado)}
            </p>
            <p className="text-[11px] text-terra-muted mt-1">
              Acumulado {acumuladoDesdeMostrado}–{acumuladoHastaMostrado}
            </p>
            {!cargandoOficial && !mostrarAcumuladoSinDatos && comparacionAcumulado && (
              <p className="text-[11px] text-terra-muted/80 mt-0.5 italic">{comparacionAcumulado}</p>
            )}
          </div>
          <div>
            <p className="text-xl font-semibold text-terra-accent">
              {cargandoOficial ? '—' : oficialAnioHastaEsPropio ? 'Sin datos' : formatear(oficialHectareasAnio)}
            </p>
            <p className="text-[11px] text-terra-muted mt-1">
              {oficialAnioHastaUnidad ? `Año ${oficialAnioHastaUnidad.inicio}–${oficialAnioHastaUnidad.fin}` : `Solo año ${hasta}`}
            </p>
            {!cargandoOficial && !oficialAnioHastaEsPropio && comparacionAnio && (
              <p className="text-[11px] text-terra-muted/80 mt-0.5 italic">{comparacionAnio}</p>
            )}
          </div>
        </div>
        {/* Pedido de Valentina: estos avisos (rango/año ampliado,
            estimaciones) son aclaraciones necesarias para leer bien el
            numero oficial mostrado arriba, asi que se muestran siempre que
            existan, sin depender de pasar el cursor por el icono "i". El
            aviso de "provincias sin dato" (ej. Mendoza) es la excepcion: ese
            SI quedo atado al hover del icono "i" de arriba
            (avisoProvinciasParcial, ver mas arriba), pedido aparte de
            Valentina. */}
        {!cargandoOficial && avisos.length > 0 && (
          <p className="text-[11px] text-terra-muted mt-2 pt-2 border-t border-terra-border leading-snug">
            {avisos.join(' ')}
          </p>
        )}
      </div>

      {/* Totales según imágenes satelitales: recuadro secundario */}
      <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3 mt-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[13px] text-terra-muted">Estimación satelital</p>
          <IconoInfo
            label="Por qué difiere del dato oficial"
            texto={
              <>
                <p>
                  La estimación da un total menor que UMSEF en bosques abiertos y de baja densidad (monte/chaqueño
                  occidental, como Catamarca): su umbral de 30% de cobertura arbórea y su detección de caídas
                  abruptas no captan bien el desmonte gradual o selectivo típico de esos bosques. Da un total mayor
                  que UMSEF donde hay forestación comercial (Misiones, Corrientes), porque no distingue cosecha de
                  plantación de desmonte de bosque nativo.
                </p>
                <p className="mt-2">
                  Aun así es valioso porque cubre todo el país con la misma metodología y sin los baches que tiene
                  UMSEF (sin datos anuales antes de 2014, provincias con huecos). Sirve como chequeo cruzado
                  independiente, sin variaciones ni datos parciales en rangos de años como algunos rangos de UMSEF y
                  permite la comparación incluyendo los bosques artificiales. También permite un dato más fino a
                  nivel localidad: al pasar el cursor sobre el mapa se ve el detalle por departamento, algo que
                  UMSEF no publica.
                </p>
              </>
            }
          />
        </div>
        <div className="grid grid-cols-2 gap-3 mt-2">
          <div>
            <p className="text-lg font-semibold">{cargando ? '—' : formatear(totalHectareasAcumulado)}</p>
            <p className="text-[11px] text-terra-muted mt-1">Acumulado {desde}–{hasta}</p>
          </div>
          <div>
            <p className="text-lg font-semibold">{cargando ? '—' : formatear(hectareasAnio)}</p>
            <p className="text-[11px] text-terra-muted mt-1">Solo año {hasta}</p>
          </div>
        </div>
      </div>

      {/* Temperatura (grilla propia de Valentina, promedio/min/max por provincia
          y anio): valor del anio "hasta" (mismo criterio que "Solo año" arriba)
          y variacion respecto de "desde" = temperatura en hasta menos
          temperatura en desde, aunque el rango tenga mas de dos anios en
          el medio. */}
      {!cargandoTemperatura && temperaturaHasta && (
        <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3 mt-3">
          <p className="text-[13px] text-terra-muted">Temperatura {hasta}</p>
          <div className="grid grid-cols-3 gap-2 mt-2">
            <div>
              <p className="text-lg font-semibold">{temperaturaHasta.media.toFixed(1)}°</p>
              <p className="text-[11px] text-terra-muted mt-1">Media</p>
            </div>
            <div>
              <p className="text-lg font-semibold">{temperaturaHasta.minima.toFixed(1)}°</p>
              <p className="text-[11px] text-terra-muted mt-1">Mínima</p>
            </div>
            <div>
              <p className="text-lg font-semibold">{temperaturaHasta.maxima.toFixed(1)}°</p>
              <p className="text-[11px] text-terra-muted mt-1">Máxima</p>
            </div>
          </div>
          {temperaturaVariacion != null && (
            <p
              className={`text-[11px] mt-2 pt-2 border-t border-terra-border ${
                temperaturaVariacion > 0 ? 'text-red-400' : temperaturaVariacion < 0 ? 'text-green-400' : 'text-terra-muted'
              }`}
            >
              {temperaturaVariacion > 0 ? '▲ +' : temperaturaVariacion < 0 ? '▼ ' : ''}
              {temperaturaVariacion.toFixed(1)}° desde {desde}
              {temperaturaDesde ? ` (${temperaturaDesde.media.toFixed(1)}° → ${temperaturaHasta.media.toFixed(1)}°)` : ''}
            </p>
          )}
          {temperaturaVariacion == null && desde === hasta && (
            <p className="text-[11px] text-terra-muted mt-2 pt-2 border-t border-terra-border">
              Elegí un rango de más de un año para ver la variación de temperatura.
            </p>
          )}
        </div>
      )}

      {/* Nota puntual: el salto de 2008 (sobre todo en Salta, fuente hansen-gfw)
          coincide con la sancion de la Ley de Bosques (set. 2007) y la corrida
          de permisos de desmonte aprobados justo antes de que entrara en
          vigencia - no parece un error de los datos, es el reflejo satelital
          de ese evento puntual. El texto siempre explica el pico de 2008 en si
          (sin mencionar el rango/año elegido); la condicion de arriba
          (mostrarAviso2008) solo decide CUANDO mostrar el aviso: cuando
          "desde" o "hasta" caen en la ventana 2006-2010, no por cualquier
          anio intermedio del rango. */}
      {mostrarAviso2008 && (
        <div className="rounded-lg border border-amber-500/40 bg-terra-card px-3.5 py-3 mt-3">
          <p className="text-[12px] font-medium text-terra-text">Pico en 2008</p>
          <p className="text-[11px] text-terra-muted mt-1.5 leading-snug">
            El pico de deforestación de 2008 se concentra en Salta y coincide con la sanción de la Ley de Bosques
            (Ley 26.331, septiembre de 2007), que restringió nuevos desmontes una vez que cada provincia definiera
            su ordenamiento territorial. Hubo una corrida de permisos de desmonte aprobados justo antes de que la
            ley entrara en vigencia (las audiencias públicas de desmonte en Salta pasaron de 77.612 ha en 2006 a
            435.399 ha en 2007), y buena parte de esos desmontes ya autorizados se ejecutó recién en 2008. No es un
            error de los datos satelitales, sino el reflejo de ese evento puntual.
          </p>
        </div>
      )}

      <hr className="border-terra-border my-5" />

      <Noticias
        titulo={provincia === 'Todas' ? 'Noticias destacadas' : `Noticias de ${provincia}`}
        noticias={noticias}
        cargando={cargandoNoticias}
        paginar={provincia === 'Todas'}
      />
    </aside>
  );
}
