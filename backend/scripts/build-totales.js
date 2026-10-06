// Recalcula data/totales.json a partir de los GeoJSON por anio en data/salida_por_anio/.
// Correr con: npm run build:totales (o node scripts/build-totales.js)
const fs = require('fs');
const path = require('path');
const { CANONICO, normalizarClave } = require('../src/utils/normalizarProvincia');

const GEOJSON_DIR = path.join(__dirname, '..', 'data', 'salida_por_anio');
const SALIDA = path.join(__dirname, '..', 'data', 'totales.json');
const PATRON_ARCHIVO = /^deforestacion_(\d{4})\.geojson$/;

function redondear(n) {
  return Math.round(n * 100) / 100;
}

function main() {
  const archivos = fs.readdirSync(GEOJSON_DIR).filter((f) => PATRON_ARCHIVO.test(f));
  if (archivos.length === 0) {
    throw new Error(`No se encontraron archivos deforestacion_<anio>.geojson en ${GEOJSON_DIR}`);
  }

  const nacionalPorAnio = new Map(); // anio -> hectareas
  const provinciaPorAnio = new Map(); // "anio|CLAVE" -> { hectareas, nombreOriginal }
  const clavesNoMapeadas = new Set();

  for (const archivo of archivos) {
    const anio = archivo.match(PATRON_ARCHIVO)[1];
    const ruta = path.join(GEOJSON_DIR, archivo);
    const geojson = JSON.parse(fs.readFileSync(ruta, 'utf8'));

    for (const feature of geojson.features) {
      const props = feature.properties || {};
      const hectareas = Number(props.hectareas) || 0;
      const provinciaOriginal = props.provincia || 'Sin provincia';
      const clave = normalizarClave(provinciaOriginal);

      if (!CANONICO[clave]) clavesNoMapeadas.add(`${clave} (original: "${provinciaOriginal}")`);

      nacionalPorAnio.set(anio, (nacionalPorAnio.get(anio) || 0) + hectareas);

      const claveCompuesta = `${anio}|${clave}`;
      const actual = provinciaPorAnio.get(claveCompuesta) || { hectareas: 0 };
      provinciaPorAnio.set(claveCompuesta, { hectareas: actual.hectareas + hectareas });
    }
    console.log(`Procesado ${archivo}: ${geojson.features.length} features`);
  }

  const nacional = [...nacionalPorAnio.entries()]
    .map(([anio, hectareas]) => ({ anio, hectareas: redondear(hectareas) }))
    .sort((a, b) => a.anio.localeCompare(b.anio));

  const porProvincia = [...provinciaPorAnio.entries()]
    .map(([claveCompuesta, { hectareas }]) => {
      const [anio, clave] = claveCompuesta.split('|');
      const provincia = CANONICO[clave] || clave;
      return { anio, provincia, hectareas: redondear(hectareas) };
    })
    .sort((a, b) => a.anio.localeCompare(b.anio) || a.provincia.localeCompare(b.provincia));

  const salida = {
    generado: new Date().toISOString(),
    nacional,
    por_provincia: porProvincia,
  };

  fs.writeFileSync(SALIDA, JSON.stringify(salida, null, 2));
  console.log(`\nEscrito ${SALIDA}`);
  console.log(`Anios: ${nacional.length} | Filas provincia-anio: ${porProvincia.length}`);
  if (clavesNoMapeadas.size > 0) {
    console.log('\nATENCION - provincias sin nombre canonico definido (revisar CANONICO en este script):');
    for (const c of clavesNoMapeadas) console.log(' -', c);
  }
}

main();
