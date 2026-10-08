import { useEffect, useMemo, useState } from 'react';
import { getTotales } from '../api/client';
import GraficoSerie from './GraficoSerie';
import useEscapeToClose from '../hooks/useEscapeToClose';

// Modal "Ver Gráfico" de Deforestación: evolución año a año de las hectáreas
// deforestadas, nacional o por provincia -> pedido de Valentina (16/10), para
// ver la VARIACION en el tiempo en vez de solo el total acumulado de un
// rango, que es lo que ya muestra el sidebar.
//
// Usa el dataset "propio" (estimación satelital, /api/totales) y no el
// oficial de UMSEF: es el unico que tiene una serie completa, año a año, sin
// los huecos 2001-2006 ni los períodos agrupados de UMSEF (ver Sidebar.jsx) -
// para un grafico de tendencia esos huecos se notarian como quiebres falsos
// en la linea. El sidebar ya aclara en todos lados cuando un numero es
// "estimación satelital" en vez de oficial, mismo criterio aca.
export default function GraficoModal({ abierto, onCerrar, provinciaInicial }) {
  const [datos, setDatos] = useState(null); // { nacional, por_provincia }
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState(null);
  const [provincia, setProvincia] = useState('Todas');

  useEscapeToClose(abierto, onCerrar);

  // Al abrir, arranca mostrando la misma provincia que ya esta elegida en el
  // TopBar (si hay una) -> asi el grafico sigue el contexto que el usuario ya
  // armo, en vez de forzarlo a elegirla de nuevo.
  useEffect(() => {
    if (abierto) setProvincia(provinciaInicial && provinciaInicial !== 'Todas' ? provinciaInicial : 'Todas');
  }, [abierto, provinciaInicial]);

  // Carga perezosa: /api/totales se pide una sola vez, la primera vez que se
  // abre el grafico (no en cada apertura).
  useEffect(() => {
    if (!abierto || datos) return;
    const controller = new AbortController();
    setCargando(true);
    setError(null);
    getTotales(controller.signal)
      .then(setDatos)
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargando(false);
      });
    return () => controller.abort();
  }, [abierto, datos]);

  const provincias = useMemo(() => {
    if (!datos) return [];
    return [...new Set(datos.por_provincia.map((f) => f.provincia))].sort((a, b) => a.localeCompare(b, 'es'));
  }, [datos]);

  const serie = useMemo(() => {
    if (!datos) return [];
    if (provincia === 'Todas') {
      return datos.nacional.map((f) => ({ anio: f.anio, valor: f.hectareas }));
    }
    // Algunas provincias no tienen entrada en algun año puntual (p.ej. Santa
    // Cruz 2015-2017): el dataset "propio" omite el año en vez de guardar un
    // 0 explicito. Si se grafican solo los puntos presentes, el eje X (que
    // ubica cada punto por su posicion en el arreglo, no por el año en si)
    // queda mal alineado -> se arma la serie completa 2001-ultimo año,
    // completando esos huecos con 0 ha.
    const porAnio = new Map(
      datos.por_provincia.filter((f) => f.provincia === provincia).map((f) => [f.anio, f.hectareas]),
    );
    return datos.nacional.map((f) => ({ anio: f.anio, valor: porAnio.get(f.anio) ?? 0 }));
  }, [datos, provincia]);

  if (!abierto) return null;

  const rango = serie.length ? `${serie[0].anio}-${serie[serie.length - 1].anio}` : '';

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 px-4" onClick={onCerrar}>
      <div
        className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-xl border border-terra-border bg-terra-panel px-6 py-5 text-terra-text shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-base font-semibold">Gráfico: deforestación por año</h2>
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
          Hectáreas deforestadas por año{rango ? ` (${rango})` : ''}, según estimación satelital propia. Pasá el
          mouse sobre la línea para ver el valor de cada año.
        </p>

        <label className="flex flex-col rounded-xl border border-terra-border bg-terra-card px-3.5 py-2 text-left mt-3 w-fit min-w-[200px]">
          <span className="text-[10px] text-terra-muted uppercase tracking-wide">Provincia</span>
          <select
            value={provincia}
            onChange={(e) => setProvincia(e.target.value)}
            disabled={!datos}
            className="bg-transparent text-[13px] font-semibold outline-none mt-0.5"
          >
            <option value="Todas">Todas (nacional)</option>
            {provincias.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>

        <div className="mt-3.5">
          {cargando && <p className="text-[12px] text-terra-muted py-6 text-center">Cargando...</p>}
          {error && <p className="text-[12px] text-red-400 py-6 text-center">{error}</p>}
          {!cargando && !error && datos && (
            <GraficoSerie
              titulo={provincia === 'Todas' ? 'Deforestación nacional' : `Deforestación — ${provincia}`}
              unidad="ha"
              color="#10f2a5"
              datos={serie}
              mostrarEjeX
            />
          )}
        </div>
      </div>
    </div>
  );
}
