// Genera data/temperaturas.json a partir de data/fuentes/temperatura_por_provincia_anio.csv
// Correr con: npm run build:temperaturas (o node scripts/build-temperaturas.js)
const fs = require('fs');
const path = require('path');
const { CANONICO, normalizarClave } = require('../src/utils/normalizarProvincia');

const CSV = path.join(__dirname, '..', 'data', 'fuentes', 'temperatura_por_provincia_anio.csv');
const SALIDA = path.join(__dirname, '..', 'data', 'temperaturas.json');

function redondear(n) {
  return Math.round(n * 100) / 100;
}

// Parser CSV simple: soporta campos entre comillas con comas adentro (p. ej. Tierra del Fuego).
function parsearCSV(texto) {
  const filas = [];
  let fila = [];
  let campo = '';
  let dentroComillas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (dentroComillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          campo += '"';
          i++;
        } else {
          dentroComillas = false;
        }
      } else {
        campo += c;
      }
    } else if (c === '"') {
      dentroComillas = true;
    } else if (c === ',') {
      fila.push(campo);
      campo = '';
    } else if (c === '\n') {
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = '';
    } else if (c === '\r') {
      // ignorar
    } else {
      campo += c;
    }
  }
  if (campo !== '' || fila.length > 0) {
    fila.push(campo);
    filas.push(fila);
  }
  return filas;
}

function main() {
  if (!fs.existsSync(CSV)) {
    throw new Error(`No se encontro el archivo fuente: ${CSV}`);
  }

  const texto = fs.readFileSync(CSV, 'utf8');
  const filas = parsearCSV(texto).filter((f) => f.length > 1 && f[0] !== '');
  const encabezado = filas[0].map((h) => h.trim());
  const filasDatos = filas.slice(1);

  const idx = {
    provincia: encabezado.indexOf('provincia'),
    anio: encabezado.indexOf('anio'),
    media: encabezado.indexOf('temperatura_media_c'),
    maxima: encabezado.indexOf('temperatura_maxima_c'),
    minima: encabezado.indexOf('temperatura_minima_c'),
    puntos: encabezado.indexOf('puntos_muestreados'),
  };
  for (const [clave, valor] of Object.entries(idx)) {
    if (valor === -1) throw new Error(`Columna esperada no encontrada en el CSV: ${clave}`);
  }

  const porProvincia = [];
  const clavesNoMapeadas = new Set();
  // anio -> { sumaPonderada, sumaPuntos, maxima, minima }
  const nacionalPorAnio = new Map();

  for (const f of filasDatos) {
    const provinciaOriginal = (f[idx.provincia] || '').trim();
    const anio = (f[idx.anio] || '').trim();
    if (!provinciaOriginal || !anio) continue;

    const media = Number(f[idx.media]);
    const maxima = Number(f[idx.maxima]);
    const minima = Number(f[idx.minima]);
    const puntos = Number(f[idx.puntos]) || 0;

    const clave = normalizarClave(provinciaOriginal);
    if (!CANONICO[clave]) clavesNoMapeadas.add(`${clave} (original: "${provinciaOriginal}")`);
    const provincia = CANONICO[clave] || provinciaOriginal;

    porProvincia.push({
      anio,
      provincia,
      media: redondear(media),
      maxima: redondear(maxima),
      minima: redondear(minima),
      puntos,
    });

    const actual = nacionalPorAnio.get(anio) || {
      sumaPonderada: 0,
      sumaPuntos: 0,
      maxima: -Infinity,
      minima: Infinity,
    };
    actual.sumaPonderada += media * (puntos || 1);
    actual.sumaPuntos += puntos || 1;
    actual.maxima = Math.max(actual.maxima, maxima);
    actual.minima = Math.min(actual.minima, minima);
    nacionalPorAnio.set(anio, actual);
  }

  const nacional = [...nacionalPorAnio.entries()]
    .map(([anio, v]) => ({
      anio,
      media: redondear(v.sumaPonderada / v.sumaPuntos),
      maxima: redondear(v.maxima),
      minima: redondear(v.minima),
    }))
    .sort((a, b) => a.anio.localeCompare(b.anio));

  porProvincia.sort((a, b) => a.anio.localeCompare(b.anio) || a.provincia.localeCompare(b.provincia));

  const salida = {
    generado: new Date().toISOString(),
    nacional,
    por_provincia: porProvincia,
  };

  fs.writeFileSync(SALIDA, JSON.stringify(salida, null, 2));
  console.log(`Escrito ${SALIDA}`);
  console.log(`Anios: ${nacional.length} | Filas provincia-anio: ${porProvincia.length}`);
  if (clavesNoMapeadas.size > 0) {
    console.log('\nATENCION - provincias sin nombre canonico definido (revisar CANONICO en normalizarProvincia.js):');
    for (const c of clavesNoMapeadas) console.log(' -', c);
  }
}

main();
