// En produccion, backend y frontend se sirven desde el MISMO origen (ver
// backend/src/index.js: Express sirve frontend/dist como estatico), asi que
// el default pasa a ser '' (relativo) en vez de localhost:3000 -> en dev
// local segui necesitando VITE_API_URL=http://localhost:3000 en
// frontend/.env (backend y frontend corren en puertos distintos ahi).
const BASE_URL = import.meta.env.VITE_API_URL || '';

// El segundo argumento (signal) es opcional: si se lo pasa un AbortController
// desde el componente, un pedido viejo que todavia esta en vuelo se cancela en
// vez de resolver mas tarde y pisar el resultado de un pedido mas nuevo (pasa
// seguido con el rango de anios: el pedido del rango completo, mas pesado,
// puede tardar mas que uno de un rango chico pedido despues).
async function getJSON(path, signal) {
  const res = await fetch(`${BASE_URL}${path}`, { signal });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Error ${res.status} en ${path}`);
  }
  return res.json();
}

export function getAnios(signal) {
  return getJSON('/api/anios', signal);
}

// Deforestacion de un anio puntual (para el modo Comparacion: dos mapas, uno
// por anio). El backend devuelve el .geojson crudo con properties
// {departamento, provincia, anio, hectareas, fuente} -> se le agregan
// desde/hasta = anio aca mismo, para que MapView (tooltip y calculo de
// gravedad ha/anio) funcione igual que con /deforestacion/rango, sin tener
// que duplicar esa logica por separado para un anio puntual.
export async function getDeforestacion(anio, signal) {
  const data = await getJSON(`/api/deforestacion/${anio}`, signal);
  return {
    ...data,
    features: data.features.map((f) => ({
      ...f,
      properties: { ...f.properties, desde: Number(anio), hasta: Number(anio) },
    })),
  };
}

// Deforestacion ACUMULADA entre desde y hasta (ambos inclusive) -> un solo GeoJSON
// con las hectareas sumadas por departamento en ese rango.
export function getDeforestacionRango(desde, hasta, signal) {
  return getJSON(`/api/deforestacion/rango?desde=${desde}&hasta=${hasta}`, signal);
}

export function getTotales(signal) {
  return getJSON('/api/totales', signal);
}

// Totales (nacional y por provincia) del rango desde-hasta (ambos inclusive),
// calculados en vivo por el backend -> mismo rango que se le pide al mapa en
// getDeforestacionRango. Devuelve { desde, hasta, nacional: {acumulado, anioHasta},
// por_provincia: [{ provincia, acumulado, anioHasta }] }.
export function getTotalesRango(desde, hasta, signal) {
  return getJSON(`/api/totales/rango?desde=${desde}&hasta=${hasta}`, signal);
}

// Totales OFICIALES (UMSEF) del mismo rango, para comparar contra los
// propios. Para los anios sin cifra oficial anual (antes de 2014) el
// backend devuelve el dataset propio en su lugar -> "anios_sin_oficial" /
// "anios_con_cobertura_parcial" indican que anios son cada cosa, para poder
// mostrar el aviso correspondiente.
export function getTotalesOficialesRango(desde, hasta, signal) {
  return getJSON(`/api/totales-oficiales/rango?desde=${desde}&hasta=${hasta}`, signal);
}

// Temperatura (media/maxima/minima) nacional y por provincia, precalculada por
// anio (npm run build:temperaturas). Se pide una sola vez al inicio, igual que
// getTotales, y despues se busca el anio/provincia que haga falta en el
// frontend -> no hace falta un endpoint por rango como el de deforestacion.
export function getTemperaturas(signal) {
  return getJSON('/api/temperaturas', signal);
}

// Noticias/fuentes periodisticas por provincia, precalculadas (npm run
// build:noticias). Se piden una sola vez al inicio, igual que getTotales, y
// despues se elige en el frontend que mostrar segun la provincia
// seleccionada (o 4 al azar si es "Todas").
export function getNoticias(signal) {
  return getJSON('/api/noticias', signal);
}

// --- Hidrocarburos: dataset y endpoints separados de los de arriba (a
// proposito, ver backend/scripts/build-hidrocarburos.js) -----------------

// Resumen liviano de todas las cuencas (activas y en cero), para el selector
// del TopBar y las capas del mapa. Se pide una sola vez al inicio.
export function getHidrocarburosCuencas(signal) {
  return getJSON('/api/hidrocarburos/cuencas', signal);
}

// Detalle de UNA cuenca en el rango anioA-anioB (ambos inclusive): produccion,
// reservas, agua inyectada, sismos y la proyeccion "perdura hasta". Se pide
// una vez por cada cuenca seleccionada (Promise.all en el componente).
export function getHidrocarburosRango(cuenca, anioA, anioB, signal) {
  return getJSON(`/api/hidrocarburos/rango?cuenca=${encodeURIComponent(cuenca)}&anioA=${anioA}&anioB=${anioB}`, signal);
}

// Pozos de fractura georreferenciados (Neuquina/Golfo San Jorge/Austral), para
// el mapa. Se pide una sola vez al inicio, igual que getTotales.
export function getHidrocarburosPozos(signal) {
  return getJSON('/api/hidrocarburos/pozos.geojson', signal);
}

// Catalogo de sismos (EMSC), para los puntos rojos del mapa.
export function getHidrocarburosSismos(signal) {
  return getJSON('/api/hidrocarburos/sismos.geojson', signal);
}

// Noticias/fuentes periodisticas por cuenca, precalculadas (npm run
// build:noticias-hidrocarburos). Mismo patron que getNoticias (deforestacion):
// se piden una sola vez (en la carga perezosa del modulo, junto con cuencas/
// pozos/sismos) y despues se elige en el frontend segun la cuenca
// seleccionada (o mezcladas, si es "TODAS" -ver elegirNoticiasHidro en
// App.jsx-).
export function getHidrocarburosNoticias(signal) {
  return getJSON('/api/hidrocarburos/noticias', signal);
}
