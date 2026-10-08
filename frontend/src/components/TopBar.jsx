import { useState } from 'react';

// Recurso (Petroleo/Gas) del modulo Hidrocarburos: vive en el TopBar (no en
// HidrocarburosSidebar) porque es un filtro de lectura de toda la vista,
// mismo nivel que Cuenca/Rango -> ver App.jsx, que lo pasa tanto al TopBar
// como al Sidebar.
const RECURSOS = [
  { clave: 'petroleo', etiqueta: 'Petróleo' },
  { clave: 'gas', etiqueta: 'Gas' },
];

// Flechita de desplegable (chevron), la misma para Recurso -> gira 180° al
// abrirse, para que quede claro que es una lista desplegable y no un boton
// comun.
function FlechaDesplegable({ abierta }) {
  return (
    <svg
      viewBox="0 0 10 6"
      aria-hidden="true"
      className={`h-[6px] w-[10px] shrink-0 transition-transform ${abierta ? 'rotate-180' : ''}`}
    >
      <path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function TopBar({
  provincias,
  provincia,
  onProvinciaChange,
  anios,
  desde,
  hasta,
  onDesdeChange,
  onHastaChange,
  modoComparacion,
  onToggleComparacion,
  anioA,
  anioB,
  onAnioAChange,
  onAnioBChange,
  onFuentesClick,
  onLeyesClick,
  onGraficoClick,
  modulo,
  onModuloChange,
  cuencasHidro,
  cuencaSeleccionada,
  onCuencaChange,
  aniosHidro,
  hidroAnioA,
  hidroAnioB,
  onHidroAnioAChange,
  onHidroAnioBChange,
  recurso,
  onRecursoChange,
}) {
  const esDeforestacion = modulo === 'deforestacion';
  const [cuencaAbierta, setCuencaAbierta] = useState(false);
  const [recursoAbierto, setRecursoAbierto] = useState(false);
  const etiquetaRecurso = RECURSOS.find((r) => r.clave === recurso)?.etiqueta ?? 'Petróleo';
  // Cuenca: o "Todas" o una sola a la vez, nunca una combinacion arbitraria
  // -> "TODAS" es un valor centinela, no una clave de cuenca real. Solo las
  // cuencas con actividad real (produccion o reservas) entran al selector -
  // las que estan en cero se siguen mostrando en el mapa (pedido de
  // Valentina) pero no se pueden elegir aca, no tiene sentido filtrar por algo
  // sin datos.
  const etiquetaCuenca =
    cuencaSeleccionada === 'TODAS' ? 'Todas' : cuencasHidro.find((c) => c.clave === cuencaSeleccionada)?.cuenca ?? 'Todas';

  return (
    // relative z-30: asegura que el header (y los desplegables de Cuenca/
    // Recurso que cuelgan de el) pinte siempre por encima del mapa, que a su
    // vez quedo contenido en su propio contexto de apilamiento con z-0 (ver
    // MapaHidrocarburos.jsx/MapView.jsx) -> antes, sin z-index explicito en
    // ninguno de los dos lados, los controles internos de Leaflet (que usan
    // z-index:1000) podian terminar tapando estos desplegables al hacer zoom.
    <header className="relative z-30 h-[72px] shrink-0 flex items-center justify-between px-6 bg-terra-panel border-b border-terra-border text-terra-text">
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-full bg-terra-accent/15 border border-terra-accent flex items-center justify-center overflow-hidden">
            {/* Bandera Argentina como imagen (public/bandera-argentina.svg)
                en vez de dibujarla inline -> pedido de Valentina, para tener
                el Sol de Mayo completo (32 rayos alternados + rostro) en vez
                de la version simplificada que habia antes. El emoji 🇦🇷
                se habia descartado antes por no tener glifo en Windows (cae
                al fallback de texto "AR"). */}
            <img src="/bandera-argentina.svg" alt="Argentina" className="h-full w-full object-cover" />
          </div>
          <div>
            <p className="text-sm font-bold tracking-wide leading-none">RECURSOS ARG.</p>
            <p className="text-[11px] text-terra-muted mt-1">
              {esDeforestacion ? 'Mapa interactivo 2001-2024' : 'Producción, reservas y sismicidad'}
            </p>
          </div>
        </div>

        {/* Selector de modulo: Deforestacion / Hidrocarburos, mutuamente
            excluyentes (nunca los dos a la vez) -> se prueba como pildora
            segmentada de dos opciones, con la opcion activa resaltada en
            terra-accent solido y texto oscuro (mismo patron de contraste que
            el resto de la app, que usa terra-accent como color solido sobre
            fondo oscuro para marcar "seleccionado"). */}
        <div className="flex items-center rounded-full border border-terra-border bg-terra-card p-1">
          <button
            type="button"
            onClick={() => onModuloChange('deforestacion')}
            aria-pressed={esDeforestacion}
            className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
              esDeforestacion ? 'bg-terra-accent text-terra-bg' : 'text-terra-muted hover:text-terra-text'
            }`}
          >
            Deforestación
          </button>
          <button
            type="button"
            onClick={() => onModuloChange('hidrocarburos')}
            aria-pressed={!esDeforestacion}
            className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${
              !esDeforestacion ? 'bg-terra-accent text-terra-bg' : 'text-terra-muted hover:text-terra-text'
            }`}
          >
            Hidrocarburos
          </button>
        </div>
      </div>

      {esDeforestacion && (
      <div className="flex items-center gap-3">
        <label className="flex flex-col rounded-xl border border-terra-border bg-terra-card px-3.5 py-2 text-left">
          <span className="text-[10px] text-terra-muted uppercase tracking-wide">Provincia</span>
          <select
            value={provincia}
            onChange={(e) => onProvinciaChange(e.target.value)}
            className="bg-transparent text-[13px] font-semibold outline-none mt-0.5"
          >
            <option value="Todas">Todas</option>
            {provincias.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>

        {modoComparacion ? (
          <div className="flex flex-col rounded-xl border border-terra-accent bg-terra-card px-3.5 py-2">
            <span className="text-[10px] text-terra-muted uppercase tracking-wide">Comparar años</span>
            <div className="flex items-center gap-3 mt-0.5">
              <label className="flex flex-col">
                <span className="text-[9px] text-terra-muted">Año A</span>
                <select
                  value={anioA}
                  onChange={(e) => onAnioAChange(e.target.value)}
                  className="bg-transparent text-[13px] font-semibold outline-none"
                >
                  {anios.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col">
                <span className="text-[9px] text-terra-muted">Año B</span>
                <select
                  value={anioB}
                  onChange={(e) => onAnioBChange(e.target.value)}
                  className="bg-transparent text-[13px] font-semibold outline-none"
                >
                  {anios.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
        ) : (
          <div className="flex flex-col rounded-xl border border-terra-border bg-terra-card px-3.5 py-2">
            <span className="text-[10px] text-terra-muted uppercase tracking-wide">Rango</span>
            <div className="flex items-center gap-3 mt-0.5">
              <label className="flex flex-col">
                <span className="text-[9px] text-terra-muted">Desde</span>
                <select
                  value={desde}
                  onChange={(e) => onDesdeChange(e.target.value)}
                  className="bg-transparent text-[13px] font-semibold outline-none"
                >
                  {/* nunca puede ser mayor que "hasta" -> se filtran las opciones en vez
                      de solo corregirlo despues, asi la combinacion invalida ni se puede
                      elegir en el dropdown */}
                  {anios
                    .filter((a) => !hasta || Number(a) <= Number(hasta))
                    .map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                </select>
              </label>
              <label className="flex flex-col">
                <span className="text-[9px] text-terra-muted">Hasta</span>
                <select
                  value={hasta}
                  onChange={(e) => onHastaChange(e.target.value)}
                  className="bg-transparent text-[13px] font-semibold outline-none"
                >
                  {/* nunca puede ser menor que "desde", a lo sumo igual */}
                  {anios
                    .filter((a) => !desde || Number(a) >= Number(desde))
                    .map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                </select>
              </label>
            </div>
          </div>
        )}
      </div>
      )}

      {!esDeforestacion && (
      <div className="flex items-center gap-3">
        {/* Cuenca: lista desplegable de una sola opcion -> o "Todas" o una
            cuenca puntual, nunca una combinacion (pedido de Valentina).
            Mismo patron que Recurso: boton con flechita + lista de botones,
            resaltando en verde solo la opcion elegida (antes esto usaba
            checkboxes multi-seleccion, que terminaban mostrando toda la
            lista marcada en verde). */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setCuencaAbierta((v) => !v)}
            className="flex min-w-[170px] flex-col rounded-xl border border-terra-border bg-terra-card px-3.5 py-2 text-left"
          >
            <span className="text-[10px] text-terra-muted uppercase tracking-wide">Cuenca</span>
            <span className="flex items-center gap-1.5 text-[13px] font-semibold mt-0.5">
              {etiquetaCuenca}
              <FlechaDesplegable abierta={cuencaAbierta} />
            </span>
          </button>
          {cuencaAbierta && (
            <>
              {/* backdrop invisible para cerrar el desplegable al clickear afuera,
                  mismo criterio que los modales (Fuentes/Leyes) */}
              <div className="fixed inset-0 z-10" onClick={() => setCuencaAbierta(false)} />
              <div className="absolute z-20 mt-1 max-h-72 w-64 overflow-y-auto rounded-xl border border-terra-border bg-terra-card p-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    onCuencaChange('TODAS');
                    setCuencaAbierta(false);
                  }}
                  className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-terra-panel ${
                    cuencaSeleccionada === 'TODAS' ? 'text-terra-accent font-semibold' : 'text-terra-text'
                  }`}
                >
                  Todas
                </button>
                <hr className="border-terra-border my-1" />
                {cuencasHidro.map((c) => (
                  <button
                    key={c.clave}
                    type="button"
                    onClick={() => {
                      onCuencaChange(c.clave);
                      setCuencaAbierta(false);
                    }}
                    className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-terra-panel ${
                      c.clave === cuencaSeleccionada ? 'text-terra-accent font-semibold' : 'text-terra-text'
                    }`}
                  >
                    {c.cuenca}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Recurso: Petroleo/Gas, lista desplegable de una sola opcion (no
            checkboxes como Cuenca) -> boton con flechita tipica de
            desplegable, mismo patron de backdrop invisible para cerrar. */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setRecursoAbierto((v) => !v)}
            className="flex min-w-[130px] flex-col rounded-xl border border-terra-border bg-terra-card px-3.5 py-2 text-left"
          >
            <span className="text-[10px] text-terra-muted uppercase tracking-wide">Recurso</span>
            <span className="flex items-center gap-1.5 text-[13px] font-semibold mt-0.5">
              {etiquetaRecurso}
              <FlechaDesplegable abierta={recursoAbierto} />
            </span>
          </button>
          {recursoAbierto && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setRecursoAbierto(false)} />
              <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-terra-border bg-terra-card p-1 shadow-xl">
                {RECURSOS.map((r) => (
                  <button
                    key={r.clave}
                    type="button"
                    onClick={() => {
                      onRecursoChange(r.clave);
                      setRecursoAbierto(false);
                    }}
                    className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-[13px] hover:bg-terra-panel ${
                      r.clave === recurso ? 'text-terra-accent font-semibold' : 'text-terra-text'
                    }`}
                  >
                    {r.etiqueta}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="flex flex-col rounded-xl border border-terra-border bg-terra-card px-3.5 py-2">
          <span className="text-[10px] text-terra-muted uppercase tracking-wide">Rango</span>
          <div className="flex items-center gap-3 mt-0.5">
            <label className="flex flex-col">
              <span className="text-[9px] text-terra-muted">Año A</span>
              <select
                value={hidroAnioA}
                onChange={(e) => onHidroAnioAChange(e.target.value)}
                className="bg-transparent text-[13px] font-semibold outline-none"
              >
                {aniosHidro
                  .filter((a) => !hidroAnioB || Number(a) <= Number(hidroAnioB))
                  .map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
              </select>
            </label>
            <label className="flex flex-col">
              <span className="text-[9px] text-terra-muted">Año B</span>
              <select
                value={hidroAnioB}
                onChange={(e) => onHidroAnioBChange(e.target.value)}
                className="bg-transparent text-[13px] font-semibold outline-none"
              >
                {aniosHidro
                  .filter((a) => !hidroAnioA || Number(a) >= Number(hidroAnioA))
                  .map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        </div>
      </div>
      )}

      <div className="flex items-center gap-2">
        {/* Comparación y Ver Gráfico llevan acento verde terra-accent
            SIEMPRE (no solo al pasar el mouse o activarlos), a diferencia de
            Fuentes/Leyes que quedan neutros -> pedido de Valentina (17/10),
            para separar visualmente "acciones/herramientas que cambian lo
            que se ve" (Comparación cambia el modo de toda la app, Ver
            Gráfico abre una vista de datos interactiva) de "enlaces de
            referencia estáticos" (Fuentes/Leyes). Comparación ademas tiene
            su propio círculo tipo radio button: vacío cuando esta apagada,
            relleno de verde solido cuando esta prendida, para marcar ese
            segundo estado (on/off) sin salir de la misma paleta. Solo tiene
            sentido en el modulo Deforestacion (Hidrocarburos todavia no
            tiene su propio modo de comparacion). */}
        {esDeforestacion && (
        <button
          type="button"
          onClick={onToggleComparacion}
          aria-pressed={modoComparacion}
          className={`flex items-center gap-2 rounded-full border px-3.5 py-2 text-[14px] font-semibold transition-colors ${
            modoComparacion
              ? 'border-terra-accent bg-terra-accent/25 text-terra-accent'
              : 'border-terra-accent/40 bg-terra-accent/10 text-terra-accent hover:border-terra-accent'
          }`}
        >
          Comparación
          <span
            aria-hidden="true"
            className={`h-3 w-3 shrink-0 rounded-full border transition-colors ${
              modoComparacion ? 'border-terra-accent bg-terra-accent' : 'border-terra-accent/50 bg-transparent'
            }`}
          />
        </button>
        )}
        <button
          type="button"
          onClick={onGraficoClick}
          className="rounded-full border border-terra-accent/40 bg-terra-accent/10 px-3.5 py-2 text-[14px] font-semibold text-terra-accent hover:border-terra-accent hover:bg-terra-accent/15 transition-colors"
        >
          Ver Gráfico
        </button>
        <button
          type="button"
          onClick={onFuentesClick}
          className="rounded-full border border-terra-border bg-terra-card px-3.5 py-2 text-[14px] font-semibold text-terra-text hover:border-terra-accent transition-colors"
        >
          Fuentes
        </button>
        <button
          type="button"
          onClick={onLeyesClick}
          className="rounded-full border border-terra-border bg-terra-card px-3.5 py-2 text-[14px] font-semibold text-terra-text hover:border-terra-accent transition-colors"
        >
          Leyes
        </button>
      </div>
    </header>
  );
}
