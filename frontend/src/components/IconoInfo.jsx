// Icono "i" con tooltip al pasar el cursor por encima (o al llegar por
// teclado con Tab: el tooltip tambien aparece con foco, no hace falta
// click en ningun caso) -> componente compartido entre Sidebar.jsx y
// HidrocarburosSidebar.jsx, que antes definian cada uno su propia version:
// HidrocarburosSidebar.jsx ya tenia esta implementacion (solo CSS, con
// group-hover, sin estado de React) y Sidebar.jsx tenia una mas larga con
// useState + onMouseEnter/onMouseLeave/onFocus/onBlur repetida en cada uso
// (ver 3 de la revision general). Se unifico en esta, que es la mas simple,
// agregandole soporte de teclado (group-focus-within, que Sidebar.jsx si
// tenia y esta no) para no perder esa accesibilidad al unificar.
export default function IconoInfo({ texto, label, align = 'right' }) {
  return (
    <span className="group relative inline-flex shrink-0">
      <span
        aria-label={label}
        tabIndex={0}
        className="flex h-4 w-4 cursor-help select-none items-center justify-center rounded-full border border-terra-muted text-[10px] leading-none text-terra-muted outline-none transition-colors hover:border-terra-accent hover:text-terra-accent focus:border-terra-accent focus:text-terra-accent"
      >
        i
      </span>
      <span
        className={`pointer-events-none absolute top-full z-20 mt-1.5 hidden w-72 rounded-md border border-terra-border bg-terra-panel px-3 py-2 text-[10px] leading-snug text-terra-text shadow-lg group-hover:block group-focus-within:block ${
          align === 'left' ? 'left-0' : 'right-0'
        }`}
      >
        {texto}
      </span>
    </span>
  );
}
