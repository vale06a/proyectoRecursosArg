import { useEffect, useState } from 'react';

// Vistas previas de noticias, reutilizadas por Sidebar.jsx (una lista, para
// la provincia/pais elegido) y SidebarComparacion.jsx (dos listas, una por
// cada provincia de la comparacion). Cada tarjeta es un link que abre la
// nota en una pestaña nueva del navegador (target="_blank") - no hay ruteo
// interno, es contenido externo.

// Cuantas noticias se ven de entrada y cuantas suma cada click en "Ver mas"
// -> pedido de Valentina, solo se pagina cuando la seleccion es "Todo el
// pais" (paginar=true, decidido por quien llama a este componente: ver
// provincia === 'Todas' en Sidebar.jsx/SidebarComparacion.jsx). Con una
// provincia puntual la lista ya es corta (1-2 noticias precargadas) y se
// sigue mostrando entera, sin boton, como siempre.
const NOTICIAS_POR_TANDA = 4;

function dominioDe(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function NoticiaCard({ noticia }) {
  return (
    <a
      href={noticia.url}
      target="_blank"
      rel="noreferrer"
      className="block rounded-lg border border-terra-border bg-terra-card px-3.5 py-3.5 hover:border-terra-accent transition-colors"
    >
      <p className="text-[12px] font-medium text-terra-text leading-snug line-clamp-2">
        {noticia.titulo || dominioDe(noticia.url)}
      </p>
      {noticia.descripcion && (
        <p className="text-[11px] text-terra-muted mt-0.5 leading-snug line-clamp-2">{noticia.descripcion}</p>
      )}
      <p className="text-[10px] text-terra-muted/70 mt-1">{noticia.sitio || dominioDe(noticia.url)}</p>
    </a>
  );
}

export default function Noticias({ titulo, noticias, cargando, paginar }) {
  const lista = noticias || [];

  // Arranca mostrando NOTICIAS_POR_TANDA y crece de a NOTICIAS_POR_TANDA por
  // click. Se reinicia a NOTICIAS_POR_TANDA cada vez que cambia la lista en
  // si (otra provincia elegida, o un nuevo mezclado de "Todas") -> sino, al
  // volver a "Todas" despues de mirar una provincia, quedaria "abierto" con
  // el conteo de la vez anterior sin ningun sentido para la seleccion nueva.
  const [visibles, setVisibles] = useState(NOTICIAS_POR_TANDA);
  useEffect(() => {
    setVisibles(NOTICIAS_POR_TANDA);
  }, [noticias]);

  const listaMostrada = paginar ? lista.slice(0, visibles) : lista;
  const quedanMas = paginar && visibles < lista.length;

  return (
    <div className="mt-2 mb-1 mx-1">
      <h3 className="text-sm font-semibold">{titulo}</h3>
      {cargando ? (
        <p className="text-[12px] text-terra-muted mt-2">Cargando noticias...</p>
      ) : lista.length === 0 ? (
        <p className="text-[12px] text-terra-muted mt-2">No hay noticias cargadas para esta selección todavía.</p>
      ) : (
        <>
          <div className="flex flex-col gap-3 mt-2">
            {listaMostrada.map((n, i) => (
              <NoticiaCard key={`${n.url}-${i}`} noticia={n} />
            ))}
          </div>
          {quedanMas && (
            <div className="flex justify-center mt-3">
              <button
                type="button"
                onClick={() => setVisibles((v) => v + NOTICIAS_POR_TANDA)}
                className="text-[12px] text-terra-accent border border-terra-border rounded-full px-4 py-1.5 hover:border-terra-accent transition-colors"
              >
                Ver más
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
