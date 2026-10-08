// Genera backend/data/departamentos_confirmados_cero.json.
//
// Contexto: completarConCeros() en routes/deforestacion.js ya rellena en 0 ha
// (en vez de "sin dato") cualquier departamento que aparezca con una fila en
// AL MENOS un anio de salida_por_anio (2001-2024) -> pero hay departamentos
// que Valentina mapeo en QGIS y que NUNCA tuvieron una fila en NINGUN anio de
// esa serie (el dato real es "0 ha siempre", pero como nunca se emitio ni
// una fila, esa regla no los detecta solos). Este script arma la lista
// "confirmada a mano" de esos casos: compara el universo real de
// salida_por_anio contra el total de departamentos.geojson (capa del IGN) y
// deja como 0 ha SOLO los que Valentina confirmo explicitamente.
//
// Pedido de Valentina (8/10/2026): aplicar a todas las provincias de la
// lista detectada EXCEPTO Formosa (la quiere revisar aparte, no incluida
// todavia) y CABA (ya documentado en el proyecto que nunca se mapeo: esos
// 15 "Comuna N" quedan como "sin dato" de verdad, no en 0).
//
// Si mas adelante confirma Formosa (u otra provincia nueva), agregar su
// entrada ariba en CONFIRMADOS y volver a correr "npm run build:departamentos-confirmados".
const fs = require('fs');
const path = require('path');

const DEPARTAMENTOS_IGN = path.join(__dirname, '..', '..', 'frontend', 'public', 'departamentos.geojson');
const SALIDA_DIR = path.join(__dirname, '..', 'data', 'salida_por_anio');
const SALIDA_ARCHIVO = path.join(__dirname, '..', 'data', 'departamentos_confirmados_cero.json');

const CODIGOS_PROVINCIA = {
  '02': 'CABA',
  '06': 'Buenos Aires',
  '10': 'Catamarca',
  '14': 'Córdoba',
  '18': 'Corrientes',
  '22': 'Chaco',
  '26': 'Chubut',
  '30': 'Entre Ríos',
  '34': 'Formosa',
  '38': 'Jujuy',
  '42': 'La Pampa',
  '46': 'La Rioja',
  '50': 'Mendoza',
  '54': 'Misiones',
  '58': 'Neuquén',
  '62': 'Río Negro',
  '66': 'Salta',
  '70': 'San Juan',
  '74': 'San Luis',
  '78': 'Santa Cruz',
  '82': 'Santa Fe',
  '86': 'Santiago del Estero',
  '90': 'Tucumán',
  '94': 'Tierra del Fuego, Antártida e Islas del Atlántico Sur',
};

// provincia (como aparece en salida_por_anio) -> nombres de departamento
// (como aparecen en departamentos.geojson, properties.nam) confirmados por
// Valentina. NO incluye Formosa ni CABA (ver comentario de arriba).
const CONFIRMADOS = {
  Catamarca: ['Santa María'],
  // '25 de Mayo', 'Libertad', 'Presidencia de la Plaza' y 'Tapenagá' salieron
  // de esta lista (8/10/2026): ahora tienen dato REAL oficial para 2024 (ver
  // backend/data/salida_por_anio/deforestacion_2024.geojson, fuente
  // 'umsef-otbn-2024', tabla de perdida de tierras forestales por categoria
  // OTBN que paso Valentina) en vez de un 0 generico para todos los anios ->
  // para el resto de los anios (2001-2023) quedan de nuevo como "sin dato",
  // a pedido de ella, no en 0.
  Chaco: ['1° de Mayo', 'Bermejo', 'General Donovan', 'San Fernando', 'Sargento Cabral'],
  Córdoba: ['General San Martín', 'San Justo'],
  'Entre Ríos': ['Diamante'],
  // 'Humahuaca' salio de esta lista (8/10/2026): tiene dato REAL oficial para
  // 2024 (1 ha, fuente 'umsef-otbn-2024', Tabla 25 de Jujuy que paso
  // Valentina) en vez de un 0 generico para todos los anios -> para el resto
  // de los anios (2001-2023) queda de nuevo como "sin dato". Belgrano (Dr.
  // Manuel Belgrano), San Pedro y Santa Barbara de esa misma tabla NO se
  // tocaron: ya tenian dato real hansen-gfw > 0 en 2024, no estaban "en
  // cero".
  Jujuy: ['Cochinoca', 'Rinconada', 'Santa Catalina', 'Susques', 'Yavi'],
  'La Pampa': ['Chical Co'],
  'La Rioja': ['Arauco', 'General Lamadrid'],
  Mendoza: ['Capital', 'Godoy Cruz', 'San Martín'],
  Neuquén: ['Aluminé', 'Catán Lil', 'Chos Malal', 'Huiliches', 'Loncopué', 'Los Lagos', 'Lácar', 'Minas', 'Ñorquín'],
  Salta: ['Cachi', 'La Poma', 'Los Andes', 'Molinos'],
  'San Juan': ['Albardón', 'Capital', 'Chimbas', 'Rivadavia'],
  'Santa Fe': ['Belgrano', 'San Martín'],
  'Tierra del Fuego, Antártida e Islas del Atlántico Sur': ['Islas del Atlántico Sur'],
  Tucumán: ['Capital'],
};

function archivosDisponibles() {
  return fs.readdirSync(SALIDA_DIR).filter((f) => /^deforestacion_\d{4}\.geojson$/.test(f));
}

// Universo real: todo lo que ya aparece en al menos un anio de salida_por_anio
// (a esos NO hace falta agregarlos aca, ya los cubre completarConCeros solo).
const universo = new Set();
for (const archivo of archivosDisponibles()) {
  const geojson = JSON.parse(fs.readFileSync(path.join(SALIDA_DIR, archivo), 'utf8'));
  for (const feature of geojson.features) {
    const p = feature.properties || {};
    universo.add(`${p.provincia}|${p.departamento}`);
  }
}

const ign = JSON.parse(fs.readFileSync(DEPARTAMENTOS_IGN, 'utf8'));
const geometriaPorClave = new Map(); // "provincia|nombre" -> geometry
for (const feature of ign.features) {
  const codigo = String(feature.properties.in1 || '').slice(0, 2);
  const provincia = CODIGOS_PROVINCIA[codigo];
  if (!provincia) continue;
  geometriaPorClave.set(`${provincia}|${feature.properties.nam}`, feature.geometry);
}

const confirmados = [];
const sinGeometria = [];
for (const [provincia, departamentos] of Object.entries(CONFIRMADOS)) {
  for (const departamento of departamentos) {
    const claveUniverso = `${provincia}|${departamento}`;
    if (universo.has(claveUniverso)) {
      // ya tiene datos reales en algun anio, completarConCeros ya lo resuelve solo
      continue;
    }
    const geometry = geometriaPorClave.get(claveUniverso);
    if (!geometry) {
      sinGeometria.push(claveUniverso);
      continue;
    }
    confirmados.push({ provincia, departamento, geometry });
  }
}

if (sinGeometria.length > 0) {
  console.warn('AVISO: no se encontro geometria en el IGN para:', sinGeometria);
}

fs.writeFileSync(SALIDA_ARCHIVO, JSON.stringify(confirmados), 'utf8');
console.log(`OK: ${confirmados.length} departamentos confirmados en 0 ha escritos en ${SALIDA_ARCHIVO}`);
