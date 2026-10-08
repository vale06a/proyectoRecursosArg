import { useEffect } from 'react';

// Cierra un modal con la tecla Escape -> hook compartido entre los 6
// modales de la app (GraficoModal, GraficoModalHidrocarburos, FuentesModal,
// FuentesModalHidrocarburos, LeyesModal, LeyesModalHidrocarburos), que antes
// tenian cada uno copiado el mismo useEffect de 8 lineas (ver 3 de la
// revision general). Mismo comportamiento: no escucha nada si el modal esta
// cerrado, y se desuscribe al desmontar/cerrar.
export default function useEscapeToClose(abierto, onCerrar) {
  useEffect(() => {
    if (!abierto) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abierto, onCerrar]);
}
