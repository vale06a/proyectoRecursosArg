import { useEffect, useMemo, useState } from 'react';
import { getHidrocarburosRango } from '../api/client';
import GraficoSerie from './GraficoSerie';
import useEscapeToClose from '../hooks/useEscapeToClose';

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

// Modal "Ver Gráfico" de Hidrocarburos: producción (petróleo y gas) vs.
// sismos candidatos a inducido, año a año, para UNA cuenca con fractura ->
// pedido de Valentina (16/10). A proposito 3 paneles separados ("small
// multiples") en vez de un solo grafico con 2 o 3 ejes Y: produccion de
// petroleo (m3/dia), de gas (miles de m3/dia) y cantidad de sismos son 3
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
export default function GraficoModalHidrocarburos({ abierto, onCerrar, cuencasConFractura, cuencaInicial, aniosHidro }) {
  const [cuenca, setCuenca] = useState(null);
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);

  useEscapeToClose(abierto, onCerrar);

  // Al abrir: si ya habia una cuenca con fractura elegida en el TopBar, arranca
  // con esa; si no (p.ej. estaba en "Todas" o en una cuenca sin fractura, que
  // no tiene sismos que graficar), cae en Neuquina -> es la que mas pozos,
  // produccion y sismos tiene de las tres (Golfo San Jorge y Austral tienen
  // series de sismos mucho mas esparsas), asi el grafico muestra algo
  // representativo apenas se abre en vez de depender de cual quede primera
  // en la lista.
  useEffect(() => {
    if (!abierto || !cuencasConFractura?.length) return;
    const valida = cuencasConFractura.some((c) => c.clave === cuencaInicial);
    const porDefecto = cuencasConFractura.some((c) => c.clave === 'NEUQUINA') ? 'NEUQUINA' : cuencasConFractura[0].clave;
    setCuenca(valida ? cuencaInicial : porDefecto);
  }, [abierto, cuencaInicial, cuencasConFractura]);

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
    getHidrocarburosRango(cuenca, primerAnio, ultimoAnio, controller.signal)
      .then(setDatos)
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargando(false);
      });
    return () => controller.abort();
  }, [abierto, cuenca, primerAnio, ultimoAnio]);

  const { serieAnios, seriePetroleo, serieGas, serieSismos } = useMemo(() => {
    if (!datos || !primerAnio || !ultimoAnio) {
      return { serieAnios: [], seriePetroleo: [], serieGas: [], serieSismos: [] };
    }
    const serieAnios = [];
    for (let a = Number(primerAnio); a <= Number(ultimoAnio); a++) serieAnios.push(String(a));

    const porAnioProd = new Map(datos.producidoPorAnio.map((f) => [f.anio, f]));
    const porAnioSismos = new Map((datos.sismos?.porAnio || []).map((f) => [f.anio, f]));

    const seriePetroleo = serieAnios.map((anio) => ({
      anio,
      valor: porAnioProd.get(anio)?.petroleoPromedioDiaM3 ?? null,
    }));
    const serieGas = serieAnios.map((anio) => ({
      anio,
      valor: porAnioProd.get(anio)?.gasPromedioDiaMilesM3 ?? null,
    }));
    // Los años sin entrada en sismosPorAnio son años sin NINGUN sismo
    // registrado en la cuenca (el dataset fuente solo lista años con al
    // menos uno) -> ausencia = 0, no "sin dato" (a diferencia de produccion).
    const serieSismos = serieAnios.map((anio) => ({
      anio,
      valor: porAnioSismos.get(anio)?.sismosCandidatoInducido ?? 0,
    }));

    return { serieAnios, seriePetroleo, serieGas, serieSismos };
  }, [datos, primerAnio, ultimoAnio]);

  if (!abierto) return null;

  const nombreCuenca = cuencasConFractura?.find((c) => c.clave === cuenca)?.cuenca || '';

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
          Producción de petróleo y gas, y cantidad de sismos candidatos a inducido, año a año en una misma cuenca
          ({primerAnio && ultimoAnio ? `${primerAnio}-${ultimoAnio}` : ''}). Son 3 paneles separados a propósito,
          cada uno con su propia escala: mezclarlos en un solo eje inventaría una correlación que los datos no
          necesariamente muestran. Pasá el mouse sobre cada línea para ver el valor del año.
        </p>

        <label className="flex flex-col rounded-xl border border-terra-border bg-terra-card px-3.5 py-2 text-left mt-3 w-fit min-w-[220px]">
          <span className="text-[10px] text-terra-muted uppercase tracking-wide">Cuenca</span>
          <select
            value={cuenca || ''}
            onChange={(e) => setCuenca(e.target.value)}
            disabled={!cuencasConFractura?.length}
            className="bg-transparent text-[13px] font-semibold outline-none mt-0.5"
          >
            {cuencasConFractura?.map((c) => (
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
              <GraficoSerie
                titulo={`Sismos candidatos a inducido — ${nombreCuenca}`}
                unidad="sismos"
                color={COLOR_SISMOS}
                datos={serieSismos}
                mostrarEjeX
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
