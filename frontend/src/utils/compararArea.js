// Convierte una superficie en hectareas a una comparacion con un area de
// referencia conocida, para que un numero grande (miles/millones de ha) sea
// mas facil de imaginar. Elige automaticamente la referencia mas grande que
// "entra" al menos una vez en el total -asi un valor chico se compara con
// algo chico (cancha de futbol, la Bombonera) y uno grande con algo grande
// (Ciudad de Buenos Aires, Parque Nacional Iguazu)-, en vez de usar siempre
// la misma comparacion fija para toda la app.
//
// OJO: las superficies de referencia son aproximadas (fuentes generales, no
// una cifra puntual verificada una por una) - conviene confirmarlas contra
// una fuente oficial antes de dejarlas en la version final de la presentacion.
//
// Se sacaron las referencias de "el Parque Tres de Febrero (Bosques de
// Palermo)" (400 ha) y "el barrio de Palermo" (1700 ha): Valentina pidio
// dejar de usar el barrio/parque como unidad de comparacion porque su
// tamaño no se visualiza tan facil como el de una cancha/estadio -> ahora
// cualquier total entre 8 ha y 20.300 ha (el rango que antes cubrian esas
// dos) se expresa en "veces el Monumental" (8 ha), que es mas dimensionable.
const REFERENCIAS = [
  {
    id: 'cancha',
    hectareas: 0.7,
    singular: 'una cancha de fútbol',
    mitad: 'media cancha de fútbol',
    plural: (texto) => `${texto} canchas de fútbol`,
  },
  // "la cancha de Boca" (Bombonera) y "el Monumental": superficie aproximada
  // del predio/estadio completo (no solo el campo de juego), estimada a
  // partir de su tamaño de manzana/predio conocido - sin una cifra oficial
  // puntual, asi que conviene confirmarlas igual que el resto de las
  // referencias de abajo.
  {
    id: 'bombonera',
    hectareas: 2,
    singular: 'una cancha de Boca',
    mitad: 'media cancha de Boca',
    plural: (texto) => `${texto} veces una cancha de Boca`,
  },
  {
    id: 'monumental',
    hectareas: 8,
    singular: 'el Estadio Monumental',
    mitad: 'medio Estadio Monumental',
    plural: (texto) => `${texto} veces el Estadio Monumental`,
  },
  { id: 'caba', hectareas: 20300, nombre: 'la Ciudad de Buenos Aires' },
  { id: 'iguazu', hectareas: 67000, nombre: 'el Parque Nacional Iguazú' },
];

function formatearCantidad(cantidad) {
  const redondeada = cantidad >= 10 ? Math.round(cantidad) : Math.round(cantidad * 10) / 10;
  return { valor: redondeada, texto: redondeada.toLocaleString('es-AR') };
}

// Devuelve un texto tipo "≈ 1.234 canchas de fútbol", "≈ medio Monumental" o
// "≈ 3 veces la Ciudad de Buenos Aires", o null si no hay un numero valido
// para comparar.
export function compararArea(hectareas) {
  if (hectareas == null || !Number.isFinite(hectareas) || hectareas <= 0) return null;

  // La referencia mas grande que sea <= el total (para que de al menos 1x);
  // si el total es mas chico que la mas chica de todas (la cancha de futbol),
  // se usa esa igual y el resultado da menor a 1 (ej. "0,3 canchas de futbol").
  let referencia = REFERENCIAS[0];
  for (const ref of REFERENCIAS) {
    if (ref.hectareas <= hectareas) referencia = ref;
    else break;
  }

  const { valor, texto } = formatearCantidad(hectareas / referencia.hectareas);

  // Referencias con frases propias (cancha, Bombonera, Monumental): "media"/
  // "un(a)" en vez de "0,5 veces"/"1 vez", que suena mas natural en estos casos.
  if (referencia.singular) {
    if (valor === 1) return `≈ ${referencia.singular}`;
    if (valor === 0.5) return `≈ ${referencia.mitad}`;
    return `≈ ${referencia.plural(texto)}`;
  }

  return valor === 1 ? `≈ ${referencia.nombre}` : `≈ ${texto} veces ${referencia.nombre}`;
}
