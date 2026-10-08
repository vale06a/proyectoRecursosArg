// Sidebar del modo Comparacion: dos anios puntuales (no un rango acumulado)
// y el porcentaje de diferencia de deforestacion entre ellos, para la
// provincia elegida (o todo el pais) - una sola provincia compartida entre
// ambos lados, lo unico que varia es el año. Usa los mismos totales.json que
// ya carga App al inicio -> no hace falta pedirle nada nuevo al backend para
// las hectareas/temperatura.
import { compararArea } from '../utils/compararArea';
import Noticias from './Noticias';

function formatear(n) {
  return n == null ? '—' : `${Math.round(n).toLocaleString('es-AR')} ha`;
}

export default function SidebarComparacion({
  provincia,
  anioA,
  anioB,
  hectareasA,
  hectareasB,
  cargando,
  temperaturaA,
  temperaturaB,
  temperaturaVariacion,
  cargandoTemperatura,
  noticias,
  cargandoNoticias,
}) {
  // Comparacion metaforica (canchas de futbol, la cancha de Boca, el
  // Monumental, etc.) de las hectareas deforestadas de cada año puntual -
  // mismo criterio que en el sidebar normal (Sidebar.jsx), ver
  // utils/compararArea.js.
  const comparacionA = compararArea(hectareasA);
  const comparacionB = compararArea(hectareasB);

  const mismoAnio = anioA === anioB;
  const sinBase = !mismoAnio && (hectareasA == null || hectareasA === 0);
  const variacionPct = !mismoAnio && !sinBase ? ((hectareasB - hectareasA) / hectareasA) * 100 : null;
  const comparacionDiferencia =
    !mismoAnio && !sinBase ? compararArea(Math.abs(hectareasB - hectareasA)) : null;
  const aumento = variacionPct != null && variacionPct > 0;
  const disminucion = variacionPct != null && variacionPct < 0;

  // Mismo aviso que en el sidebar normal (Sidebar.jsx): se muestra solo si
  // Año A o Año B caen en la ventana 2006-2010 (periodo de la sancion de la
  // Ley de Bosques y la corrida de desmontes previa), no por cualquier otro
  // año.
  const ANIOS_VENTANA_2008 = [2006, 2007, 2008, 2009, 2010];
  const involucra2008 = ANIOS_VENTANA_2008.includes(Number(anioA)) || ANIOS_VENTANA_2008.includes(Number(anioB));

  return (
    <aside className="w-96 shrink-0 h-full overflow-y-auto bg-terra-panel border-r border-terra-border px-5 py-5 text-terra-text">
      <h2 className="text-[13px] font-semibold tracking-wide">Comparación de</h2>
      <p className="text-[13px] font-semibold text-terra-accent mt-1">
        {provincia === 'Todas' ? 'Todo el país' : provincia}
      </p>

      <div className="grid grid-cols-2 gap-3 mt-4">
        <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
          <p className="text-[13px] text-terra-muted">Año {anioA}</p>
          <p className="text-xl font-semibold mt-2">{cargando ? '—' : formatear(hectareasA)}</p>
          <p className="text-[11px] text-terra-muted mt-1">Deforestado ese año</p>
          {!cargando && comparacionA && (
            <p className="text-[11px] text-terra-muted/80 mt-0.5 italic">{comparacionA}</p>
          )}
        </div>
        <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
          <p className="text-[13px] text-terra-muted">Año {anioB}</p>
          <p className="text-xl font-semibold mt-2">{cargando ? '—' : formatear(hectareasB)}</p>
          <p className="text-[11px] text-terra-muted mt-1">Deforestado ese año</p>
          {!cargando && comparacionB && (
            <p className="text-[11px] text-terra-muted/80 mt-0.5 italic">{comparacionB}</p>
          )}
        </div>
      </div>
      {/* Pedido de Valentina: aclarar la fuente de estos numeros. A
          diferencia del sidebar normal (Sidebar.jsx), que muestra "Oficial
          (UMSEF)" y "Estimación satelital" como dos cajas separadas, el modo
          Comparación usa un solo dato por año puntual -> el mismo "totales"
          (estimación satelital propia, Hansen/GFW) que ya carga App al
          inicio (ver comentario de arriba de todo), nunca el oficial de
          UMSEF. Una sola aclaracion comun para las 2 cajas (en vez de
          repetirla en cada una) porque es la MISMA fuente para ambos años. */}
      <p className="text-[10px] text-terra-muted/70 mt-1.5">
        Según estimación satelital, no el dato oficial de UMSEF.
      </p>

      <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3 mt-3">
        <p className="text-[13px] text-terra-muted">Variación estimada de deforestación {anioA} → {anioB}</p>
        {cargando ? (
          <p className="text-xl font-semibold mt-2">—</p>
        ) : mismoAnio ? (
          <p className="text-[12px] text-terra-muted mt-2">Elegí dos años distintos para comparar.</p>
        ) : sinBase ? (
          <p className="text-[12px] text-terra-muted mt-2">
            {anioA} no tiene deforestación registrada en esta selección, así que no se puede calcular un porcentaje de
            variación (la base es 0).
          </p>
        ) : (
          <>
            <p
              className={`text-xl font-semibold mt-2 ${
                aumento ? 'text-red-400' : disminucion ? 'text-green-400' : ''
              }`}
            >
              {aumento ? '▲ +' : disminucion ? '▼ ' : ''}
              {variacionPct.toFixed(1)}%
            </p>
            <p className="text-[11px] text-terra-muted mt-1">
              {formatear(Math.abs(hectareasB - hectareasA))} {aumento ? 'más' : disminucion ? 'menos' : 'de diferencia'} que
              en {anioA}
            </p>
            {comparacionDiferencia && (
              <p className="text-[11px] text-terra-muted/80 mt-0.5 italic">{comparacionDiferencia}</p>
            )}
          </>
        )}
      </div>

      {/* Temperatura (grilla propia de Valentina, promedio/min/max por provincia
          y anio) de cada anio puntual, mas la variacion entre ambos = temperatura
          en anioB menos temperatura en anioA -> mismo criterio que la diferencia
          de hectareas de arriba. */}
      <div className="grid grid-cols-2 gap-3 mt-3">
        <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
          <p className="text-[13px] text-terra-muted">Temp. {anioA}</p>
          {cargandoTemperatura || !temperaturaA ? (
            <p className="text-lg font-semibold mt-2">—</p>
          ) : (
            <>
              <p className="text-lg font-semibold mt-2">{temperaturaA.media.toFixed(1)}°</p>
              <p className="text-[11px] text-terra-muted mt-1">
                mín {temperaturaA.minima.toFixed(1)}° / máx {temperaturaA.maxima.toFixed(1)}°
              </p>
            </>
          )}
        </div>
        <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
          <p className="text-[13px] text-terra-muted">Temp. {anioB}</p>
          {cargandoTemperatura || !temperaturaB ? (
            <p className="text-lg font-semibold mt-2">—</p>
          ) : (
            <>
              <p className="text-lg font-semibold mt-2">{temperaturaB.media.toFixed(1)}°</p>
              <p className="text-[11px] text-terra-muted mt-1">
                mín {temperaturaB.minima.toFixed(1)}° / máx {temperaturaB.maxima.toFixed(1)}°
              </p>
            </>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3 mt-3">
        <p className="text-[13px] text-terra-muted">
          Variación de temperatura {anioA} → {anioB}
        </p>
        {cargandoTemperatura ? (
          <p className="text-xl font-semibold mt-2">—</p>
        ) : mismoAnio ? (
          <p className="text-[12px] text-terra-muted mt-2">Elegí dos años distintos para comparar.</p>
        ) : temperaturaVariacion == null ? (
          <p className="text-[12px] text-terra-muted mt-2">No hay datos de temperatura para esta selección.</p>
        ) : (
          <p
            className={`text-xl font-semibold mt-2 ${
              temperaturaVariacion > 0 ? 'text-red-400' : temperaturaVariacion < 0 ? 'text-green-400' : ''
            }`}
          >
            {temperaturaVariacion > 0 ? '▲ +' : temperaturaVariacion < 0 ? '▼ ' : ''}
            {temperaturaVariacion.toFixed(1)}°
          </p>
        )}
      </div>

      {/* Nota puntual: mismo aviso que Sidebar.jsx, aca aplica si 2008 es Año
          A o Año B (no hay "acumulado" en este modo, cada año es puntual).
          Reubicada debajo de Temperatura a pedido de Valentina (8/10/2026). */}
      {involucra2008 && (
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
