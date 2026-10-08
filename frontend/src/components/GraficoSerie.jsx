import { useMemo, useState } from 'react';

// Panel de una sola serie temporal (linea), pensado para usarse solo o en
// "small multiples" apilados (ver GraficoModal.jsx / GraficoModalHidrocarburos.jsx).
// Se evita a proposito un grafico de doble eje Y (ver nota en esos modales):
// cada panel tiene su PROPIA escala, asi que comparar peso de hidrocarburos
// con cantidad de sismos nunca "inventa" una correlacion por como se alinean
// dos ejes distintos -> cada serie se lee sola, alineada solo por el eje X
// (año) con las demas.
//
// Una sola serie -> no hace falta leyenda (el titulo ya dice que es, ver
// dataviz skill); si hay <2 puntos no se puede trazar una linea, se avisa en
// vez de mostrar un grafico vacio o roto.
export default function GraficoSerie({
  titulo,
  unidad, // ej: 'ha', 'm³/día', 'sismos candidatos a inducido'
  color,
  datos, // [{ anio: '2010', valor: number|null }], ya ordenado por anio
  mostrarEjeX = true,
  formatoValor, // opcional: (valor) => string
}) {
  const [hoverIdx, setHoverIdx] = useState(null);

  const ANCHO = 600;
  const ALTO_PLOT = 108;
  const PAD_IZQ = 46;
  const PAD_DER = 10;
  const PAD_ARRIBA = 10;
  const PAD_ABAJO_EJE = 20;
  const ALTO = ALTO_PLOT + PAD_ARRIBA + (mostrarEjeX ? PAD_ABAJO_EJE : 6);
  const anchoPlot = ANCHO - PAD_IZQ - PAD_DER;

  const n = datos.length;
  const valoresValidos = datos.map((d) => d.valor).filter((v) => v !== null && v !== undefined);
  const hayDatos = n >= 2 && valoresValidos.length >= 2;

  const { min, max, puntos, segmentos, yTicks, xTicks } = useMemo(() => {
    if (!hayDatos) return { min: 0, max: 0, puntos: [], segmentos: [], yTicks: [], xTicks: [] };

    const minCrudo = Math.min(0, ...valoresValidos);
    const maxCrudo = Math.max(...valoresValidos);
    const holgura = (maxCrudo - minCrudo) * 0.1 || Math.abs(maxCrudo) * 0.1 || 1;
    const min = minCrudo;
    const max = maxCrudo + holgura;

    const escalaX = (i) => PAD_IZQ + (n === 1 ? anchoPlot / 2 : (i / (n - 1)) * anchoPlot);
    const escalaY = (v) => PAD_ARRIBA + ALTO_PLOT - ((v - min) / (max - min || 1)) * ALTO_PLOT;

    const puntos = datos.map((d, i) => ({
      anio: d.anio,
      valor: d.valor,
      x: escalaX(i),
      y: d.valor === null || d.valor === undefined ? null : escalaY(d.valor),
    }));

    // Un subtrazo por cada corrida continua de puntos validos -> si hay un
    // año sin dato, la linea se corta ahi en vez de interpolar un valor que
    // no existe.
    const segmentos = [];
    let actual = [];
    for (const p of puntos) {
      if (p.y === null) {
        if (actual.length) segmentos.push(actual);
        actual = [];
      } else {
        actual.push(p);
      }
    }
    if (actual.length) segmentos.push(actual);

    const yTicks = [min, (min + max) / 2, max];

    // Etiquetas de año: como mucho ~7, siempre incluyendo el ultimo.
    const paso = Math.max(1, Math.ceil(n / 7));
    const xTicks = puntos.filter((_, i) => i % paso === 0 || i === n - 1);

    return { min, max, puntos, segmentos, yTicks, xTicks };
  }, [datos, hayDatos, n, anchoPlot]);

  const fmt = formatoValor || ((v) => Math.round(v).toLocaleString('es-AR'));

  const hoverPunto = hoverIdx !== null ? puntos[hoverIdx] : null;

  const manejarMovimiento = (e) => {
    if (!hayDatos) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xSvg = ((e.clientX - rect.left) / rect.width) * ANCHO;
    const idx = Math.round(((xSvg - PAD_IZQ) / anchoPlot) * (n - 1));
    setHoverIdx(Math.min(n - 1, Math.max(0, idx)));
  };

  return (
    <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[13px] font-medium text-terra-text">{titulo}</p>
        <p className="text-[11px] text-terra-muted shrink-0">{unidad}</p>
      </div>

      {!hayDatos ? (
        <p className="text-[12px] text-terra-muted mt-3 py-6 text-center">
          No hay suficientes datos para graficar esta serie.
        </p>
      ) : (
        <div className="relative mt-1.5">
          <svg
            viewBox={`0 0 ${ANCHO} ${ALTO}`}
            className="w-full"
            style={{ height: ALTO }}
            onMouseMove={manejarMovimiento}
            onMouseLeave={() => setHoverIdx(null)}
            role="img"
            aria-label={`${titulo}: evolución ${datos[0].anio}-${datos[n - 1].anio}`}
          >
            {/* gridlines horizontales, hairline, recesivas. Si dos ticks
                quedan con la misma etiqueta redondeada (series con valores
                muy chicos, ej. 0/1 sismos) se omite la etiqueta repetida
                para no mostrar "1" dos veces -> la linea igual se dibuja,
                solo se oculta el numero duplicado. */}
            {(() => {
              let etiquetaAnterior = null;
              return yTicks.map((t, i) => {
                const y = PAD_ARRIBA + ALTO_PLOT - ((t - min) / (max - min || 1)) * ALTO_PLOT;
                const etiqueta = fmt(t);
                const repetida = etiqueta === etiquetaAnterior;
                etiquetaAnterior = etiqueta;
                return (
                  <g key={i}>
                    <line x1={PAD_IZQ} x2={ANCHO - PAD_DER} y1={y} y2={y} stroke="#1e3d38" strokeWidth="1" />
                    {!repetida && (
                      <text x={PAD_IZQ - 6} y={y} textAnchor="end" dominantBaseline="middle" className="fill-terra-muted" fontSize="9">
                        {etiqueta}
                      </text>
                    )}
                  </g>
                );
              });
            })()}

            {/* eje X: años (solo si corresponde, para no repetir en small multiples) */}
            {mostrarEjeX &&
              xTicks.map((p, i) => (
                <text
                  key={i}
                  x={p.x}
                  y={PAD_ARRIBA + ALTO_PLOT + 14}
                  textAnchor="middle"
                  className="fill-terra-muted"
                  fontSize="9"
                >
                  {p.anio}
                </text>
              ))}

            {/* la linea, en subtrazos (se corta en los huecos) */}
            {segmentos.map((seg, i) => (
              <path
                key={i}
                d={seg.map((p, j) => `${j === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke={color}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ))}

            {/* crosshair + marcador al pasar el mouse */}
            {hoverPunto && (
              <g>
                <line
                  x1={hoverPunto.x}
                  x2={hoverPunto.x}
                  y1={PAD_ARRIBA}
                  y2={PAD_ARRIBA + ALTO_PLOT}
                  stroke="#1e3d38"
                  strokeWidth="1"
                />
                {hoverPunto.y !== null && (
                  <circle cx={hoverPunto.x} cy={hoverPunto.y} r="4" fill={color} stroke="#13251f" strokeWidth="2" />
                )}
              </g>
            )}

            {/* area de deteccion del mouse, mas grande que el trazo */}
            <rect
              x={PAD_IZQ}
              y={0}
              width={anchoPlot}
              height={ALTO}
              fill="transparent"
              style={{ cursor: 'crosshair' }}
            />
          </svg>

          {hoverPunto && (
            <div
              className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-md border border-terra-border bg-terra-panel px-2 py-1 text-[10px] shadow-lg whitespace-nowrap"
              style={{ left: `${Math.min(92, Math.max(8, (hoverPunto.x / ANCHO) * 100))}%` }}
            >
              <span className="text-terra-muted">{hoverPunto.anio}: </span>
              <span className="text-terra-text font-semibold">
                {hoverPunto.valor === null ? 'sin dato' : `${fmt(hoverPunto.valor)} ${unidad}`}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
