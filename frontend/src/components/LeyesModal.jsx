import { useEffect } from 'react';

// Leyes nacionales sobre proteccion de bosques nativos (leyes_bosques_nativos_argentina.csv),
// en orden cronologico. Contenido estatico (5 leyes, no cambia seguido) -> se
// hardcodea aca mismo, mismo criterio que las referencias APA de FuentesModal.jsx,
// en vez de agregar un endpoint nuevo al backend para esto.
const LEYES = [
  {
    numero: 'Ley 13.273',
    nombre: 'Defensa, Mejoramiento y Ampliación de los Bosques (Riqueza Forestal)',
    anio: 1948,
    resumen:
      'Primera ley forestal nacional. Declara de interés público la defensa, el mejoramiento y la ampliación de los bosques, clasifica los bosques (protectores, permanentes, experimentales, de producción) y las tierras forestales, y establece restricciones al uso de bosques públicos y privados. Las provincias podían adherirse voluntariamente al régimen. Fue la norma marco de la política forestal argentina hasta la sanción de la Ley 26.331.',
  },
  {
    numero: 'Ley 26.331',
    nombre: 'Ley de Presupuestos Mínimos de Protección Ambiental de los Bosques Nativos (Ley de Bosques)',
    anio: 2007,
    resumen:
      'Establece los presupuestos mínimos de protección ambiental para el enriquecimiento, la restauración, conservación, aprovechamiento y manejo sostenible de los bosques nativos. Obliga a cada provincia a realizar un Ordenamiento Territorial de Bosques Nativos (OTBN), clasificando el territorio en tres categorías de conservación (rojo, amarillo, verde) según su valor ambiental. Prohíbe autorizar desmontes en jurisdicciones que no cuenten con su OTBN aprobado y crea el Fondo Nacional para el Enriquecimiento y la Conservación de los Bosques Nativos, que compensa económicamente a quienes conservan bosque.',
  },
  {
    numero: 'Ley 26.815',
    nombre: 'Sistema Federal de Manejo del Fuego (Ley de Manejo del Fuego)',
    anio: 2013,
    resumen:
      'Establece los presupuestos mínimos de protección ambiental en materia de incendios forestales y rurales. Crea el Sistema Federal de Manejo del Fuego, integrado por el Servicio Nacional de Manejo del Fuego, las provincias, la Ciudad Autónoma de Buenos Aires y la Administración de Parques Nacionales, para coordinar la prevención, presupresión y combate de incendios que afectan bosques nativos e implantados, áreas protegidas y otros ambientes.',
  },
  {
    numero: 'Ley 27.604',
    nombre: 'Modificación a la Ley de Manejo del Fuego (art. 22 bis, Ley 26.815)',
    anio: 2021,
    resumen:
      'Modifica el artículo 22 bis de la Ley 26.815. Prohíbe, por 60 años en bosques nativos/implantados, áreas naturales protegidas y humedales (y por plazos menores en otros ambientes), la venta, subdivisión, loteo o cambio de uso de tierras que hayan sufrido un incendio, para evitar que el fuego se use como herramienta de especulación inmobiliaria o agropecuaria. Su derogación fue anunciada por el Poder Ejecutivo en diciembre de 2025 y debatida en el Senado, pero al día de hoy sigue vigente: aún no fue derogada por una nueva ley del Congreso.',
  },
];

// Modal de "Leyes": linea de tiempo de la legislacion nacional de proteccion
// de bosques nativos, misma estructura visual que FuentesModal.jsx (overlay +
// panel centrado, cierra con click afuera o Escape).
export default function LeyesModal({ abierto, onCerrar }) {
  useEffect(() => {
    if (!abierto) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 px-4" onClick={onCerrar}>
      <div
        className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-xl border border-terra-border bg-terra-panel px-6 py-5 text-terra-text shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-base font-semibold">Leyes de protección de bosques nativos</h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="shrink-0 flex h-7 w-7 items-center justify-center rounded-full border border-terra-border text-terra-muted hover:border-terra-accent hover:text-terra-accent transition-colors"
          >
            ✕
          </button>
        </div>

        <p className="text-[12px] text-terra-muted mt-2 leading-snug">
          Principales normas nacionales sancionadas en Argentina para proteger los bosques nativos, en orden
          cronológico.
        </p>

        <div className="flex flex-col gap-3 mt-4">
          {LEYES.map((ley) => (
            <div key={ley.numero} className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[13px] font-semibold text-terra-accent">{ley.numero}</p>
                <p className="text-[11px] text-terra-muted shrink-0">{ley.anio}</p>
              </div>
              <p className="text-[12px] font-medium text-terra-text mt-0.5 leading-snug">{ley.nombre}</p>
              <p className="text-[11px] text-terra-muted mt-1.5 leading-snug">{ley.resumen}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
