import { useEffect } from 'react';

// Modal de "Leyes" del modulo Hidrocarburos: por ahora vacio (a completar con
// la normativa de fractura hidraulica/hidrocarburos no convencionales).
// Componente aparte de LeyesModal.jsx de Deforestacion, mismo criterio que
// FuentesModalHidrocarburos.jsx.
export default function LeyesModalHidrocarburos({ abierto, onCerrar }) {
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
          <h2 className="text-base font-semibold">Leyes y normativa de hidrocarburos</h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="shrink-0 flex h-7 w-7 items-center justify-center rounded-full border border-terra-border text-terra-muted hover:border-terra-accent hover:text-terra-accent transition-colors"
          >
            ✕
          </button>
        </div>

        <p className="text-[12px] text-terra-muted mt-4 leading-snug">
          Próximamente: normativa nacional sobre hidrocarburos y fractura hidráulica.
        </p>
      </div>
    </div>
  );
}
