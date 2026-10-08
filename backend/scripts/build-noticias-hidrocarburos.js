// Genera data/noticias_hidrocarburos.json a partir de
// data/fuentes/noticias_hidrocarburos.csv. A diferencia de build-noticias.js
// (deforestacion, agrupadas por provincia), esta lista va SIN distincion de
// cuenca -> pedido de Valentina, es un solo bloque fijo de noticias al final
// del sidebar de Hidrocarburos, igual para cualquier cuenca elegida en el
// TopBar. El CSV tiene una sola columna (url); descarga cada URL UNA sola
// vez y extrae metadata Open Graph (titulo, descripcion, imagen) para las
// vistas previas del frontend -> se hace en build time, no en el navegador,
// para evitar CORS y pedidos lentos en cada carga de la app.
// Correr con: npm run build:noticias-hidrocarburos (o
// node scripts/build-noticias-hidrocarburos.js)
const fs = require('fs');
const path = require('path');

const CSV = path.join(__dirname, '..', 'data', 'fuentes', 'noticias_hidrocarburos.csv');
const SALIDA = path.join(__dirname, '..', 'data', 'noticias_hidrocarburos.json');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

// Parser CSV simple: soporta campos entre comillas con comas adentro (igual
// que build-noticias.js).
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
  const filas = parsearCSV(texto).filter((f) => f.length > 0 && f[0] !== '');
  const encabezado = filas[0].map((h) => h.trim());
  const datos = filas.slice(1);
  const idxUrl = encabezado.indexOf('url');
  if (idxUrl === -1) {
    throw new Error('El CSV debe tener una columna "url"');
  }

  const urls = [...new Set(datos.map((f) => (f[idxUrl] || '').trim()).filter(Boolean))];

  if (urls.length === 0) {
    // CSV todavia sin filas de datos (solo encabezado) -> se escribe un
    // noticias_hidrocarburos.json vacio en vez de tirar error, para que el
    // endpoint ya funcione (devuelve "sin noticias" en vez de 404) mientras
    // se van cargando las primeras.
    fs.writeFileSync(SALIDA, JSON.stringify({ generado: new Date().toISOString(), noticias: [] }, null, 2));
    console.log(`CSV sin filas todavia -> se escribio ${SALIDA} vacio.`);
    return;
  }

  console.log(`Descargando metadata de ${urls.length} noticias...`);
  const noticias = [];
  for (const [i, url] of urls.entries()) {
    process.stdout.write(`  [${i + 1}/${urls.length}] ${url} ... `);
    const meta = await obtenerMetadata(url);
    console.log(meta.ok ? 'OK' : `FALLO (${meta.error}) -> se usa el hostname como titulo`);
    noticias.push({ url, titulo: meta.titulo, descripcion: meta.descripcion, imagen: meta.imagen, sitio: meta.sitio });
  }

  const salida = { generado: new Date().toISOString(), noticias };
  fs.writeFileSync(SALIDA, JSON.stringify(salida, null, 2));
  console.log(`\nEscrito ${SALIDA}`);
  console.log(`Noticias totales: ${noticias.length}`);
}

main();
