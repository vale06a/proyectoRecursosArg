// Las 4 fuentes escriben el nombre de provincia distinto (mayusculas sin tilde en
// monitoreodesmonte.com.ar, Title Case con tilde en Hansen/GFW). Salta y Jujuy
// aparecen en dos fuentes (Chaco Seco + NOA), asi que sin normalizar quedan
// partidas en dos filas distintas por provincia. Se normaliza a una clave sin
// tilde en mayusculas para agrupar, y se muestra con el nombre canonico.
// Compartido entre scripts/build-totales.js y las rutas de /api/totales/rango,
// para que ambos agrupen exactamente igual.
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

function normalizarClave(nombre) {
  return (nombre || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/^PROVINCIA\s+DEL?\s+/, '')
    .trim();
}

// Nombre canonico para mostrar/agrupar. Si no esta mapeada, devuelve el nombre
// original tal cual (mismo comportamiento que ya tenia build-totales.js).
function provinciaCanonica(nombreOriginal) {
  const clave = normalizarClave(nombreOriginal);
  return CANONICO[clave] || nombreOriginal || 'Sin provincia';
}

module.exports = { CANONICO, normalizarClave, provinciaCanonica };
