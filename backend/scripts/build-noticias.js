// Genera data/noticias.json a partir de data/fuentes/noticias_por_provincia.csv.
// Descarga cada URL UNA sola vez (aunque se repita entre provincias, ej. la
// misma nota de Chaco/Santiago del Estero) y extrae metadata Open Graph
// (titulo, descripcion, imagen) para armar las vistas previas del frontend
// -> se hace en build time (corriendo este script), no en el navegador, para
// evitar CORS y pedidos lentos en cada carga de la app.
// Correr con: npm run build:noticias (o node scripts/build-noticias.js)
const fs = require('fs');
const path = require('path');
const { CANONICO, normalizarClave } = require('../src/utils/normalizarProvincia');

const CSV = path.join(__dirname, '..', 'data', 'fuentes', 'noticias_por_provincia.csv');
const SALIDA = path.join(__dirname, '..', 'data', 'noticias.json');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

// Parser CSV simple: soporta campos entre comillas con comas adentro.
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

function extraerMeta(html, campo) {
  const patrones = [
    new RegExp(`<meta[^>]+property=["']og:${campo}["'][^>]*content=["']([^"']*)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*property=["']og:${campo}["']`, 'i'),
    new RegExp(`<meta[^>]+name=["']${campo}["'][^>]*content=["']([^"']*)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*name=["']${campo}["']`, 'i'),
  ];
  for (const re of patrones) {
    const m = html.match(re);
    if (m) return m[1];
  }
  return null;
}

function extraerTitulo(html) {
  const og = extraerMeta(html, 'title');
  if (og) return og;
  const m = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  return m ? m[1].trim() : null;
}

function decodificarEntidades(texto) {
  if (!texto) return texto;
  return texto
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function hostnameDe(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

async function obtenerMetadata(url) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const hostname = hostnameDe(res.url || url);
    return {
      titulo: decodificarEntidades(extraerTitulo(html)) || hostname,
      descripcion: decodificarEntidades(extraerMeta(html, 'description')),
      imagen: extraerMeta(html, 'image'),
      sitio: decodificarEntidades(extraerMeta(html, 'site_name')) || hostname,
      ok: true,
    };
  } catch (err) {
    const hostname = hostnameDe(url);
    return { titulo: hostname, descripcion: null, imagen: null, sitio: hostname, ok: false, error: err.message };
  }
}

async function main() {
  if (!fs.existsSync(CSV)) {
    throw new Error(`No se encontro el archivo fuente: ${CSV}`);
  }
  const texto = fs.readFileSync(CSV, 'utf8');
  const filas = parsearCSV(texto).filter((f) => f.length > 1 && f[0] !== '');
  const encabezado = filas[0].map((h) => h.trim());
  const datos = filas.slice(1);
  const idxProvincia = encabezado.indexOf('provincia');
  const idxUrl = encabezado.indexOf('url');
  if (idxProvincia === -1 || idxUrl === -1) {
    throw new Error('El CSV debe tener columnas "provincia" y "url"');
  }

  const filasValidas = datos
    .map((f) => ({ provinciaOriginal: (f[idxProvincia] || '').trim(), url: (f[idxUrl] || '').trim() }))
    .filter((f) => f.provinciaOriginal && f.url);

  // cache de metadata por URL -> no pedir la misma nota dos veces si la
  // comparten dos provincias
  const cache = new Map();
  const urlsUnicas = [...new Set(filasValidas.map((f) => f.url))];

  console.log(`Descargando metadata de ${urlsUnicas.length} noticias...`);
  for (const [i, url] of urlsUnicas.entries()) {
    process.stdout.write(`  [${i + 1}/${urlsUnicas.length}] ${url} ... `);
    const meta = await obtenerMetadata(url);
    cache.set(url, meta);
    console.log(meta.ok ? 'OK' : `FALLO (${meta.error}) -> se usa el hostname como titulo`);
  }

  const clavesNoMapeadas = new Set();
  const porProvincia = {};
  for (const { provinciaOriginal, url } of filasValidas) {
    const clave = normalizarClave(provinciaOriginal);
    if (!CANONICO[clave]) clavesNoMapeadas.add(`${clave} (original: "${provinciaOriginal}")`);
    const provincia = CANONICO[clave] || provinciaOriginal;
    const meta = cache.get(url);
    if (!porProvincia[provincia]) porProvincia[provincia] = [];
    porProvincia[provincia].push({
      url,
      titulo: meta.titulo,
      descripcion: meta.descripcion,
      imagen: meta.imagen,
      sitio: meta.sitio,
    });
  }

  const salida = { generado: new Date().toISOString(), por_provincia: porProvincia };
  fs.writeFileSync(SALIDA, JSON.stringify(salida, null, 2));
  console.log(`\nEscrito ${SALIDA}`);
  console.log(`Provincias con noticias: ${Object.keys(porProvincia).length} | Noticias totales: ${filasValidas.length}`);
  if (clavesNoMapeadas.size > 0) {
    console.log('\nATENCION - provincias sin nombre canonico definido (revisar CANONICO en normalizarProvincia.js):');
    for (const c of clavesNoMapeadas) console.log(' -', c);
  }
}

main();
