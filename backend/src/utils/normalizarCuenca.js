// Las distintas fuentes de C:\fracking escriben el nombre de cuenca distinto
// (MAYUSCULAS con espacio en produccion/reservas/fractura, minuscula_con_guion_bajo
// en sismos_por_cuenca_anio_corregido.csv) -> se normaliza a una clave sin tilde en
// mayusculas para cruzar las tablas, y se muestra con el nombre canonico (Title Case).
// Mismo patron que src/utils/normalizarProvincia.js.
//
// IMPORTANTE sobre "provincias" y "ubicacion" de este archivo: no hay ningun
// shapefile/geojson de LIMITES de cuenca en C:\fracking, asi que "ubicacion" es
// un centro aproximado, no el poligono real de la cuenca. Para las 3 cuencas con
// pozos georreferenciados (Neuquina/Golfo San Jorge/Austral) el centro se calcula
// en build-hidrocarburos.js promediando esos puntos reales -> confianza "oficial".
// Para el resto no hay NINGUN dato geografico en ninguna fuente de la carpeta (ni
// siquiera un archivo relacionado que lo mencione): las coordenadas de abajo son
// una estimacion general (conocimiento geografico, no un dataset) SOLO para poder
// dibujar algo en el mapa mientras no se consiga una fuente real - confianza "baja"
// salvo que se indique "media". Las provincias SI marcadas como fuente "oficial"
// salen de reservas_por_yacimiento.csv (que trae cuenca+provincia por yacimiento,
// una sola vez, solo para armar esta tabla de referencia - no se usa en ninguna
// consulta en vivo, tal como pidio Valentina de trabajar a nivel cuenca).
const CANONICO = {
  NEUQUINA: 'Neuquina',
  'GOLFO SAN JORGE': 'Golfo San Jorge',
  AUSTRAL: 'Austral',
  CUYANA: 'Cuyana',
  NOROESTE: 'Noroeste',
  NORESTE: 'Noreste',
  'ARGENTINA NORTE': 'Argentina Norte',
  'CANADON ASFALTO': 'Cañadón Asfalto',
  'DEL COLORADO': 'Del Colorado',
  'FUERA DE CUENCA': 'Fuera de cuenca',
  'GENERAL LEVALLE': 'General Levalle',
  'LAS SALINAS': 'Las Salinas',
  'LOS BOLSONES': 'Los Bolsones',
  MALVINAS: 'Malvinas',
  'MALVINAS OESTE': 'Malvinas Oeste',
  MERCEDES: 'Mercedes',
  NIRIHUAU: 'Ñirihuau',
};

function normalizarClave(nombre) {
  return (nombre || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/_/g, ' ')
    .trim();
}

function cuencaCanonica(nombreOriginal) {
  const clave = normalizarClave(nombreOriginal);
  return CANONICO[clave] || nombreOriginal || 'Sin cuenca';
}

// Referencia estatica: provincias que toca cada cuenca + ubicacion para el mapa.
// "FUERA DE CUENCA" no es una cuenca real (categoria residual de la fuente
// oficial) -> se excluye directamente del mapa y del selector.
const REFERENCIA = {
  NEUQUINA: {
    provincias: ['Neuquén', 'Río Negro', 'La Pampa', 'Mendoza'],
    fuenteProvincias: 'oficial', // reservas_por_yacimiento.csv
  },
  'GOLFO SAN JORGE': {
    provincias: ['Chubut', 'Santa Cruz'],
    fuenteProvincias: 'oficial',
  },
  AUSTRAL: {
    provincias: ['Santa Cruz', 'Tierra del Fuego'],
    fuenteProvincias: 'oficial',
  },
  CUYANA: {
    provincias: ['Mendoza'],
    fuenteProvincias: 'oficial',
    ubicacionAprox: { lat: -33.4, lon: -68.6 },
    confianzaUbicacion: 'media',
  },
  NOROESTE: {
    provincias: ['Salta', 'Jujuy', 'Formosa'],
    fuenteProvincias: 'oficial',
    ubicacionAprox: { lat: -24.3, lon: -64.3 },
    confianzaUbicacion: 'media',
  },
  NORESTE: {
    provincias: ['Jujuy'],
    fuenteProvincias: 'oficial',
    ubicacionAprox: { lat: -27.0, lon: -58.5 },
    confianzaUbicacion: 'baja',
  },
  'ARGENTINA NORTE': {
    provincias: ['Estado Nacional'],
    fuenteProvincias: 'oficial',
    ubicacionAprox: { lat: -26.5, lon: -61.0 },
    confianzaUbicacion: 'baja',
  },
  'CANADON ASFALTO': {
    provincias: ['Chubut'],
    fuenteProvincias: 'aproximada',
    ubicacionAprox: { lat: -43.8, lon: -68.9 },
    confianzaUbicacion: 'media',
  },
  'DEL COLORADO': {
    provincias: ['La Pampa', 'Río Negro', 'Buenos Aires'],
    fuenteProvincias: 'aproximada',
    ubicacionAprox: { lat: -38.8, lon: -64.5 },
    confianzaUbicacion: 'baja',
  },
  'FUERA DE CUENCA': {
    provincias: [],
    fuenteProvincias: 'no_aplica',
    excluirDelMapa: true,
  },
  'GENERAL LEVALLE': {
    provincias: ['Córdoba'],
    fuenteProvincias: 'aproximada',
    ubicacionAprox: { lat: -34.5, lon: -63.9 },
    confianzaUbicacion: 'baja',
  },
  'LAS SALINAS': {
    provincias: ['San Luis', 'La Pampa'],
    fuenteProvincias: 'aproximada',
    ubicacionAprox: { lat: -36.5, lon: -65.5 },
    confianzaUbicacion: 'baja',
  },
  'LOS BOLSONES': {
    provincias: ['San Luis', 'Mendoza'],
    fuenteProvincias: 'aproximada',
    ubicacionAprox: { lat: -34.3, lon: -66.8 },
    confianzaUbicacion: 'baja',
  },
  MALVINAS: {
    provincias: ['Tierra del Fuego'],
    fuenteProvincias: 'aproximada',
    ubicacionAprox: { lat: -51.0, lon: -59.5 },
    confianzaUbicacion: 'baja',
  },
  'MALVINAS OESTE': {
    provincias: ['Tierra del Fuego'],
    fuenteProvincias: 'aproximada',
    ubicacionAprox: { lat: -52.5, lon: -66.0 },
    confianzaUbicacion: 'baja',
  },
  MERCEDES: {
    provincias: ['Corrientes'],
    fuenteProvincias: 'aproximada',
    ubicacionAprox: { lat: -29.3, lon: -58.0 },
    confianzaUbicacion: 'baja',
  },
  NIRIHUAU: {
    provincias: ['Río Negro', 'Chubut'],
    fuenteProvincias: 'oficial',
    ubicacionAprox: { lat: -41.5, lon: -71.3 },
    confianzaUbicacion: 'media',
  },
};

module.exports = { CANONICO, normalizarClave, cuencaCanonica, REFERENCIA };
