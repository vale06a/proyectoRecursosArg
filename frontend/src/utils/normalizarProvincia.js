// Misma normalizacion que backend/scripts/build-totales.js: las fuentes escriben
// el nombre de provincia distinto (mayusculas sin tilde vs Title Case con tilde).
// Se usa para poder filtrar el GeoJSON del mapa por la provincia elegida en el
// dropdown (que usa los nombres canonicos que ya vienen normalizados en totales.json).
const CANONICO = {
  CATAMARCA: 'Catamarca',
  CHACO: 'Chaco',
  CORDOBA: 'Córdoba',
  FORMOSA: 'Formosa',
  JUJUY: 'Jujuy',
  'LA RIOJA': 'La Rioja',
  SALTA: 'Salta',
  'SAN LUIS': 'San Luis',
  'SAN JUAN': 'San Juan',
  'SANTA FE': 'Santa Fe',
  'SANTIAGO DEL ESTERO': 'Santiago del Estero',
  TUCUMAN: 'Tucumán',
  MISIONES: 'Misiones',
  CHUBUT: 'Chubut',
  'RIO NEGRO': 'Río Negro',
  'BUENOS AIRES': 'Buenos Aires',
  CORRIENTES: 'Corrientes',
  'ENTRE RIOS': 'Entre Ríos',
  'LA PAMPA': 'La Pampa',
  MENDOZA: 'Mendoza',
  NEUQUEN: 'Neuquén',
  'SANTA CRUZ': 'Santa Cruz',
  'CIUDAD AUTONOMA DE BUENOS AIRES': 'Ciudad Autónoma de Buenos Aires',
  'TIERRA DEL FUEGO': 'Tierra del Fuego, Antártida e Islas del Atlántico Sur',
  'TIERRA DEL FUEGO, ANTARTIDA E ISLAS DEL ATLANTICO SUR': 'Tierra del Fuego, Antártida e Islas del Atlántico Sur',
};

export function normalizarProvincia(nombre) {
  if (!nombre) return 'Sin provincia';
  const clave = nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/^PROVINCIA\s+DEL?\s+/, '')
    .trim();
  return CANONICO[clave] || nombre;
}
