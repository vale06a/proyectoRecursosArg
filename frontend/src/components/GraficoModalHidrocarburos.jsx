import { useEffect, useMemo, useState } from 'react';
import { getHidrocarburosRango } from '../api/client';
import GraficoSerie from './GraficoSerie';
import useEscapeToClose from '../hooks/useEscapeToClose';
import agregarTotalNacional from '../utils/agregarTotalNacional';

// Colores de las 3 series: elegidos y validados con el validador de paletas
// de la skill de dataviz (6 chequeos: banda de luminosidad, piso de croma,
// separacion CVD adyacente, piso a vision normal, contraste contra la
// superficie terra-card #13251f) en este orden -> gas/petroleo/sismos, que es
// el que deja TODOS los pares adyacentes en PASS (sin ningun WARN) contra ese
// fondo. El rojo de sismos es a proposito el mismo ROJO_SISMO que ya usa
// MapaHidrocarburos.jsx, para no inventar un segundo color para "lo mismo".
const COLOR_GAS = '#199e70';
const COLOR_PETROLEO = '#3987e5';
const COLOR_SISMOS = '#ef4444';

// Modal "Ver Gráfico" de Hidrocarburos: produccion (petroleo y gas) año a
// año, para cualquier cuenca activa o para "Todas" combinadas (pedido de
// Valentina 16/10, ampliado 9/10/2026 para que deje de limitarse a las 3
// cuencas con fractura -> Austral, Golfo San Jorge y Neuquina -, y de nuevo
// 9/10/2026 para sumar la opcion "Todas", que pide el detalle de cada
// cuenca activa por separado y las combina con agregarTotalNacional, mismo
// criterio que ya usan App.jsx/HidrocarburosSidebar.jsx para la ficha de
// "Total nacional"). El panel de
// sismos candidatos a inducido sigue existiendo, pero SOLO para cuencas con
// fractura (datos.tieneFractura) -> Cuyana y Noroeste no tienen fractura, asi
// que el backend devuelve sismos: null para ellas (ver hidrocarburos.js) y
// este modal muestra "No aplica" en ese panel en vez de una linea plana en
// cero, que hubiera sido enganosa (mismo criterio "no aplica != sin datos"
// que ya usa HidrocarburosSidebar.jsx). A proposito paneles separados
// ("small multiples") en vez de un solo grafico con 2 o 3 ejes Y: produccion
// de petroleo (m3/dia), de gas (miles de m3/dia) y cantidad de sismos son
// magnitudes de naturaleza distinta, y un grafico de ejes multiples alinea
// esas escalas de forma arbitraria -> puede sugerir una correlacion que no
// esta en los datos (ver seccion "Dual-axis charts" de la skill de dataviz).
// Apilados y alineados por el mismo eje X (año) se puede comparar CUANDO pasa
// cada cosa sin mentir sobre CUANTO se relacionan.
//
// Esto muestra correlacion temporal en una misma cuenca, nunca causalidad:
// el catalogo de sismos ya viene filtrado a "candidatos a inducido" (mismo
// criterio que el mapa y el sidebar), pero seguir siendo candidatos, no un
// veredicto cientifico cerrado.
export default function GraficoModalHidrocarburos({ abierto, onCerrar, cuencasDisponibles, cuencaInicial, aniosHidro }) {
  const [cuenca, setCuenca] = useState(null);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);

  useEscapeToClose(abierto, onCerrar);

  // Al abrir: si ya habia una cuenca elegida en el TopBar (de las disponibles
  // para este grafico), arranca con esa; si no (p.ej. estaba en "Todas"), cae
  // en Neuquina -> es la que mas pozos, produccion y sismos tiene de todas
  // las activas, asi el grafico muestra algo representativo apenas se abre
  // en vez de depender de cual quede primera en la lista.
  useEffect(() => {
    if (!abierto || !cuencasDisponibles?.length) return;
    const valida = cuencaInicial === 'TODAS' || cuencasDisponibles.some((c) => c.clave === cuencaInicial);
    const porDefecto = cuencasDisponibles.some((c) => c.clave === 'NEUQUINA') ? 'NEUQUINA' : cuencasDisponibles[0].clave;
    setCuenca(valida ? cuencaInicial : porDefecto);
  }, [abierto, cuencaInicial, cuencasDisponibles]);

  // Mismo rango predeterminado que ya usa el resto del modulo Hidrocarburos
  // (ver App.jsx): 2009-2025, porque 2026 todavia esta en curso y no tiene el
  // año completo cargado.
  const [primerAnio, ultimoAnio] = useMemo(() => {
    if (!aniosHidro?.length) return [null, null];
    const desde = aniosHidro.includes('2009') ? '2009' : aniosHidro[0];
    const hasta = aniosHidro.includes('2025') ? '2025' : aniosHidro[aniosHidro.length - 1];
    return [desde, hasta];
  }, [aniosHidro]);

  useEffect(() => {
    if (!abierto || !cuenca || !primerAnio || !ultimoAnio) return;
    const controller = new AbortController();
    setCargando(true);
    setError(null);
    // 'TODAS': mismo criterio que App.jsx/HidrocarburosSidebar.jsx cuando el
    // TopBar esta en "Todas" -> se pide el detalle de cada cuenca ACTIVA por
    // separado y se combinan con agregarTotalNacional en un solo objeto con
    // la misma forma que devuelve /hidrocarburos/rango para una cuenca
    // puntual, asi el resto de este componente (series, panel de Sismos, etc.)
    // no necesita saber la diferencia.
    const pedido =
      cuenca === 'TODAS'
        ? Promise.all(
            (cuencasDisponibles || []).map((c) =>
              getHidrocarburosRango(c.clave, primerAnio, ultimoAnio, controller.signal),
            ),
          ).then(agregarTotalNacional)
        : getHidrocarburosRango(cuenca, primerAnio, ultimoAnio, controller.signal);
    pedido
      .then(setDatos)
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargando(false);
      });
    return () => controller.abort();
  }, [abierto, cuenca, primerAnio, ultimoAnio, cuencasDisponibles]);

  const { serieAnios, seriePetroleo, serieGas, serieSismos } = useMemo(() => {
    if (!datos || !primerAnio || !ultimoAnio) {
      return { serieAnios: [], seriePetroleo: [], serieGas: [], serieSismos: [] };
    }
    const serieAnios = [];
    for (let a = Number(primerAnio); a <= Number(ultimoAnio); a++) serieAnios.push(String(a));

    const porAnioProd = new Map(datos.producidoPorAnio.map((f) => [f.anio, f]));

    const seriePetroleo = serieAnios.map((anio) => ({
      anio,
      valor: porAnioProd.get(anio)?.petroleoPromedioDiaM3 ?? null,
    }));
    const serieGas = serieAnios.map((anio) => ({
      anio,
      valor: porAnioProd.get(anio)?.gasPromedioDiaMilesM3 ?? null,
    }));

    // Cuyana y Noroeste no son cuencas de fractura -> el backend manda
    // sismos: null para ellas ("no aplica", no "sin datos") y aca no se
    // arma ninguna serie; el panel de Sismos muestra un aviso en vez de un
    // grafico (ver mas abajo). Para las que SI tienen fractura, los años sin
    // entrada en sismosPorAnio son años sin NINGUN sismo registrado (el
    // dataset fuente solo lista años con al menos uno) -> ausencia = 0, no
    // "sin dato".
    const serieSismos = datos.tieneFractura
      ? (() => {
          const porAnioSismos = new Map((datos.sismos?.porAnio || []).map((f) => [f.anio, f]));
          return serieAnios.map((anio) => ({
            anio,
            valor: porAnioSismos.get(anio)?.sismosCandidatoInducido ?? 0,
          }));
        })()
      : [];

    return { serieAnios, seriePetroleo, serieGas, serieSismos };
  }, [datos, primerAnio, ultimoAnio]);

  if (!abierto) return null;

  const nombreCuenca =
    cuenca === 'TODAS'
      ? `Total nacional (${cuencasDisponibles?.length || 0} cuencas)`
      : cuencasDisponibles?.find((c) => c.clave === cuenca)?.cuenca || '';

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 px-4" onClick={onCerrar}>
      <div
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-xl border border-terra-border bg-terra-panel px-6 py-5 text-terra-text shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-base font-semibold">Gráfico: producción vs. sismos</h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="shrink-0 flex h-7 w-7 items-center justify-center rounded-full border border-terra-border text-terra-muted hover:border-terra-accent hover:text-terra-accent transition-colors"
          >
            ✕
          </button>
        </div>

        <p className="text-[13px] text-terra-muted mt-2 leading-snug">
          Producción de petróleo y gas{datos && !datos.tieneFractura ? '' : ', y cantidad de sismos candidatos a inducido'}, año a
          año en esta cuenca ({primerAnio && ultimoAnio ? `${primerAnio}-${ultimoAnio}` : ''}). Paneles separados a
          propósito, cada uno con su propia escala: mezclarlos en un solo eje inventaría una correlación que los
          datos no necesariamente muestran. Pasá el mouse sobre cada línea para ver el valor del año.
          {datos && !datos.tieneFractura && ' Esta cuenca no tiene fractura hidráulica, así que no se trackea sismicidad asociada en ella.'}
        </p>

        <label className="flex flex-col rounded-xl border border-terra-border bg-terra-card px-3.5 py-2 text-left mt-3 w-fit min-w-[220px]">
          <span className="text-[10px] text-terra-muted uppercase tracking-wide">Cuenca</span>
          <select
            value={cuenca || ''}
            onChange={(e) => setCuenca(e.target.value)}
            disabled={!cuencasDisponibles?.length}
            className="bg-transparent text-[13px] font-semibold outline-none mt-0.5"
          >
            <option value="TODAS">Todas</option>
            {cuencasDisponibles?.map((c) => (
              <option key={c.clave} value={c.clave}>
                {c.cuenca}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-col gap-3 mt-3.5">
          {cargando && <p className="text-[12px] text-terra-muted py-6 text-center">Cargando...</p>}
          {error && <p className="text-[12px] text-red-400 py-6 text-center">{error}</p>}
          {!cargando && !error && datos && (
            <>
              <GraficoSerie
                titulo={`Petróleo — ${nombreCuenca}`}
                unidad="m³/día"
                color={COLOR_PETROLEO}
                datos={seriePetroleo}
                mostrarEjeX
              />
              <GraficoSerie
                titulo={`Gas — ${nombreCuenca}`}
                unidad="miles de m³/día"
                color={COLOR_GAS}
                datos={serieGas}
                mostrarEjeX
              />
              {datos.tieneFractura ? (
                <GraficoSerie
                  titulo={`Sismos candidatos a inducido — ${nombreCuenca}`}
                  unidad="sismos"
                  color={COLOR_SISMOS}
                  datos={serieSismos}
                  mostrarEjeX
                />
              ) : (
                /* Cuyana y Noroeste no son cuencas de fractura -> "no aplica",
                   nunca una linea plana en 0 (ver comentario del armado de
                   serieSismos mas arriba, y el mismo criterio en
                   HidrocarburosSidebar.jsx para las cajas de Sismos/Agua). */
                <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-[13px] font-medium text-terra-text">Sismos candidatos a inducido — {nombreCuenca}</p>
                    <p className="text-[11px] text-terra-muted shrink-0">sismos</p>
                  </div>
                  <p className="text-[12px] text-terra-muted mt-3 py-6 text-center">
                    No aplica: {nombreCuenca} no es una cuenca de fractura, no se trackea sismicidad asociada.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
