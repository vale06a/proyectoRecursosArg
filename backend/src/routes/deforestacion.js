const express = require('express');
const fs = require('fs');
const path = require('path');
const { provinciaCanonica } = require('../utils/normalizarProvincia');

const router = express.Router();
const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const GEOJSON_DIR = path.join(DATA_DIR, 'salida_por_anio');
const OFICIALES_ARCHIVO = path.join(DATA_DIR, 'totales_oficiales.json');
const CONFIRMADOS_CERO_ARCHIVO = path.join(DATA_DIR, 'departamentos_confirmados_cero.json');
const PATRON_ARCHIVO = /^deforestacion_(\d{4})\.geojson$/;

function archivosDisponibles() {
  return fs
    .readdirSync(GEOJSON_DIR)
    .map((f) => f.match(PATRON_ARCHIVO))
    .filter(Boolean)
    .map((m) => ({ archivo: m[0], anio: Number(m[1]) }));
}

// Cache en memoria de cada archivo deforestacion_AAAA.geojson ya parseado,
// clave = nombre de archivo. Antes, CADA pedido a /deforestacion/rango,
// /totales/rango o al respaldo de /totales-oficiales/rango volvia a leer y
// parsear del disco los mismos archivos (~17-19MB cada uno) de cero, y las
// tres rutas lo hacian cada una por su lado -> con el rango por defecto
// (2007-2024, 18 anios) eso tardaba ~8s por lectura y ~15s quien sabe
// cuantas veces por cada cambio de filtro (medido, no estimado), que es la
// lentitud que reporto Valentina. Ahora cada archivo se lee del disco UNA
// sola vez (la primera vez que algun pedido lo necesita) y de ahi en
// adelante se reusa el objeto ya parseado desde memoria -> el mismo pedido
// que tardaba ~8s pasa a tardar ~1ms. El costo es RAM: los 24 anios
// completos ocupan ~1,1GB si se llegan a pedir todos en la misma corrida del
// servidor (medido) -> aceptable para lo que gana en velocidad, pero vale
// tenerlo presente si el plan de hosting tiene poca memoria disponible. No
// hace falta invalidar el cache en caliente: estos archivos son el resultado
// de un pipeline que se corre a mano (ver scripts de build), asi que un
// reinicio del servidor ya alcanza para levantar datos nuevos si se
// regeneraron.
// Limite de anios simultaneos en cache (LRU: Map conserva el orden de
// insercion, asi que "el primero" es siempre el usado menos recientemente).
// Sin limite, pedir un rango grande (ej. "Todas", 2001-2024) terminaba
// reteniendo los 24 anios completos en memoria para siempre -> ~1,1GB
// medido, que en Render free (512MB de RAM) tira el proceso entero por
// falta de memoria (confirmado 8/10/2026: crasheaba literal al pedir el
// rango completo, no solo al arrancar). 6 anios en cache a la vez quedo
// medido en ~250-300MB de pico sumado al resto del proceso, con margen
// debajo de esos 512MB; un pedido de rango mas ancho que eso sigue
// funcionando bien, solo que algunos anios se vuelven a leer del disco en
// vez de salir ya cacheados (mismo costo que antes de tener cache, nunca un
// crash).
// Solo /deforestacion/:anio (modo Comparacion, Año A / Año B) usa este cache
// ahora -> las otras rutas que recorren rangos completos (rango, totales,
// sumarPropioPorAnios) pasaron a leerGeojsonAnioSinCache (8/10/2026) para no
// quedar reteniendo anios grandes en memoria despues de la request. 2 alcanza
// para tener A y B cacheados a la vez sin repetir lectura de disco en cada
// cambio de selector.
const MAX_ANIOS_EN_CACHE = 2;
const cacheGeojsonPorAnio = new Map();
function leerGeojsonAnio(archivo) {
  if (cacheGeojsonPorAnio.has(archivo)) {
    // "Tocar" la entrada: la saca y la vuelve a poner, para que quede al
    // final (mas reciente) y no sea la primera candidata a desalojar.
    const valor = cacheGeojsonPorAnio.get(archivo);
    cacheGeojsonPorAnio.delete(archivo);
    cacheGeojsonPorAnio.set(archivo, valor);
    return valor;
  }
  const valor = JSON.parse(fs.readFileSync(path.join(GEOJSON_DIR, archivo), 'utf8'));
  cacheGeojsonPorAnio.set(archivo, valor);
  if (cacheGeojsonPorAnio.size > MAX_ANIOS_EN_CACHE) {
    const masViejo = cacheGeojsonPorAnio.keys().next().value;
    cacheGeojsonPorAnio.delete(masViejo);
  }
  return valor;
}

// Variante SIN cache, para pasadas que solo necesitan leer cada archivo UNA
// vez y quedarse con un resumen chico (ver obtenerUniversoDepartamentos) ->
// a diferencia de leerGeojsonAnio, esta NO lo guarda en cacheGeojsonPorAnio,
// asi que el objeto parseado completo (~17-19MB cada uno) queda libre para
// el garbage collector apenas se usa, en vez de quedar los 24 anios enteros
// retenidos en memoria para siempre (ver comentario mas abajo, en
// obtenerUniversoDepartamentos, de por que esto paso a ser necesario en
// Render free - 512MB de RAM).
function leerGeojsonAnioSinCache(archivo) {
  return JSON.parse(fs.readFileSync(path.join(GEOJSON_DIR, archivo), 'utf8'));
}

// Cache PERMANENTE y liviano: por cada archivo/anio, un resumen de sus
// features SIN geometria (solo provincia/departamento/hectareas). A
// diferencia de cacheGeojsonPorAnio, esto es chico (la geometria de los
// departamentos es la parte pesada de cada .geojson, no las propiedades:
// unos pocos MB en total para los 24 anios juntos) asi que se puede dejar
// cacheado para siempre sin repetir el problema de memoria de Render
// (8/10/2026). Se llena una sola vez, de arriba, en la misma pasada que YA
// hace obtenerUniversoDepartamentos (que de todas formas tiene que leer
// los 24 archivos completos una vez al arrancar) -> asi /deforestacion/rango,
// /totales/rango y sumarPropioPorAnios dejan de releer y re-parsear los
// .geojson completos (15-20MB cada uno, con su geometria) en CADA pedido:
// ahora solo recorren este resumen ya en memoria. Ademas de resolver la
// memoria (un pedido concurrente de estas 3 rutas al mismo tiempo, como
// hace el frontend en cada carga, ya no multiplica la cantidad de archivos
// pesados parseados a la vez -> esto fue lo que seguia haciendo crashear a
// Render incluso despues de sacar el cache LRU de estas rutas, porque las
// 3 pegaban al mismo rango completo en paralelo), tambien los vuelve
// practicamente instantaneos (antes ~7-8s el rango completo).
const resumenPorAnioCache = new Map();
function obtenerResumenAnio(archivo) {
  if (!resumenPorAnioCache.has(archivo)) obtenerUniversoDepartamentos();
  return resumenPorAnioCache.get(archivo) || [];
}

// Universo de TODOS los departamentos que aparecen con datos en CUALQUIER
// anio del dataset propio (2001-2024), clave = "provincia|departamento" ->
// geometria + nombres. Resuelve lo que reporto Valentina: algunos
// departamentos de provincias que mapeo COMPLETAS (ej. Chaco, Formosa,
// Jujuy) no tienen fila en el .geojson de un anio puntual simplemente
// porque ese anio dieron 0 hectareas desmontadas -> sin esto, el mapa los
// pintaba igual que un departamento que directamente nunca se proceso
// (mismo fondo "sin dato"), cuando el dato real es "0 ha ese anio". Regla
// para distinguir "0 ha" de "sin procesar": si el departamento aparece con
// una fila (el valor que sea) en AL MENOS un anio de toda la serie, se lo
// considera procesado, y en los anios donde falte se le agrega una feature
// sintetica con hectareas:0 (se pinta verde, "< 25 ha/año", en vez de
// quedar en el fondo "sin dato"). Si un departamento NUNCA aparece en
// ningun anio, se deja tal cual (sigue siendo "sin dato": nunca se proceso
// esa zona).
//
// Se calcula UNA sola vez (memoizado), la primera vez que algun pedido lo
// necesita (index.js la llama ya al arrancar el server, ver
// precalentarUniversoDepartamentos), leyendo los 24 anios con
// leerGeojsonAnioSinCache (NO leerGeojsonAnio): a proposito NO deja esos 24
// anios completos retenidos en cacheGeojsonPorAnio -> hacerlo asi (como
// estaba antes) ocupaba ~1,1GB de pico al arrancar, que esta bien en la
// compu/el container de verificacion pero hace crashear al proceso por
// falta de memoria (heap out of memory) en Render free, que da 512MB de RAM
// (confirmado 8/10/2026, log de Render: "JavaScript heap out of memory" a
// los ~19s de arrancar, justo lo que tarda en leer los 24 anios). Con el
// cambio, el pico de memoria de este paso es un archivo a la vez (~17-19MB,
// liberado por el garbage collector apenas se usa), y el universo que queda
// en memoria (solo departamento/provincia/geometria, deduplicado) es mucho
// mas chico que los 24 anios completos. El costo: ya NO deja el cache de
// anios precalentado de paso, asi que el PRIMER pedido real que pida un
// anio/rango todavia paga el costo de leerlo del disco esa vez (como pasaba
// antes de la optimizacion de cache -> ver comentario de cacheGeojsonPorAnio
// mas arriba), en vez de salir ya instantaneo desde el arranque.
let universoDepartamentosCache = null;
// Geometria de CADA departamento que aparece en el dataset, SIN el filtro de
// FUENTES_NO_UNIVERSALES (a diferencia de universoDepartamentosCache, que a
// proposito excluye a los departamentos que solo tienen fila via
// umsef-otbn-2024 -> ver comentario de FUENTES_NO_UNIVERSALES, esa exclusion
// es para decidir si completarConCeros puede asumir "0 ha" en los anios
// donde no hay fila, NO para decidir si hay geometria para dibujar un dato
// que SI es real. Bug encontrado 8/10/2026: /deforestacion/rango usaba
// universoDepartamentosCache para la geometria, asi que esos 9 departamentos
// (Formosa, Pilagás, Pirané, Pilcomayo; 25 de Mayo, Libertad, Presidencia de
// la Plaza, Tapenagá en Chaco; mas Humahuaca en Jujuy) se quedaban con
// hectareas correctas pero geometry:null en cualquier rango que incluyera
// 2024 -> se pintaban del color de fondo (sin forma), en vez del color de
// gravedad que les tocaba. Este Map separado SI tiene su geometria.
let geometriaPorDepartamentoCache = null;
// Fuentes que NO deben contar como "este departamento ya fue procesado"
// para el resto de los anios -> por ahora, la tabla oficial de perdida de
// tierras forestales por categoria OTBN que paso Valentina, cargada SOLO
// para 2024 puntual (ver deforestacion_2024.geojson). Sin este filtro, un
// departamento que antes estaba "sin dato" en TODOS los anios (ej. Formosa,
// Pilagás, Pirané, Pilcomayo; 25 de Mayo, Libertad, Presidencia de la Plaza,
// Tapenagá en Chaco) pasaria a verse en 0 ha en 2001-2023 solo por tener
// ahora una fila real en 2024 -> pedido explicito de Valentina (8/10/2026):
// esta tabla aplica nada mas que a 2024, el resto de los anios de estos
// departamentos tienen que seguir "sin dato" hasta que haya un dato real
// para ellos tambien.
const FUENTES_NO_UNIVERSALES = new Set(['umsef-otbn-2024']);

function obtenerUniversoDepartamentos() {
  if (universoDepartamentosCache) return universoDepartamentosCache;
  const universo = new Map();
  const geometriaPorDepartamento = new Map();
  for (const { archivo } of archivosDisponibles()) {
    const geojson = leerGeojsonAnioSinCache(archivo);
    const resumen = [];
    for (const feature of geojson.features) {
      const props = feature.properties || {};
      resumen.push({
        provincia: props.provincia,
        departamento: props.departamento,
        hectareas: Number(props.hectareas) || 0,
      });
      const clave = `${props.provincia}|${props.departamento}`;
      if (!geometriaPorDepartamento.has(clave)) {
        geometriaPorDepartamento.set(clave, feature.geometry);
      }
      if (FUENTES_NO_UNIVERSALES.has(props.fuente)) continue;
      if (!universo.has(clave)) {
        universo.set(clave, {
          departamento: props.departamento,
          provincia: props.provincia,
          geometry: feature.geometry,
        });
      }
    }
    resumenPorAnioCache.set(archivo, resumen);
  }
  // Suma, encima del universo real, los departamentos que Valentina confirmo
  // a mano como mapeados-pero-siempre-en-0 (nunca tuvieron una fila en NINGUN
  // anio, asi que el loop de arriba no los puede detectar solo) -> ver
  // scripts/build-departamentos-confirmados.js para como se genera este
  // archivo y que provincias quedan afuera (Formosa, CABA) a pedido de ella.
  if (fs.existsSync(CONFIRMADOS_CERO_ARCHIVO)) {
    const confirmados = JSON.parse(fs.readFileSync(CONFIRMADOS_CERO_ARCHIVO, 'utf8'));
    for (const dep of confirmados) {
      const clave = `${dep.provincia}|${dep.departamento}`;
      if (!universo.has(clave)) {
        universo.set(clave, { departamento: dep.departamento, provincia: dep.provincia, geometry: dep.geometry });
      }
      if (!geometriaPorDepartamento.has(clave)) {
        geometriaPorDepartamento.set(clave, dep.geometry);
      }
    }
  }

  universoDepartamentosCache = universo;
  geometriaPorDepartamentoCache = geometriaPorDepartamento;
  return universo;
}

// Geometria SIN el filtro de FUENTES_NO_UNIVERSALES -> ver comentario de
// geometriaPorDepartamentoCache mas arriba.
function obtenerGeometriaPorDepartamento() {
  if (!geometriaPorDepartamentoCache) obtenerUniversoDepartamentos();
  return geometriaPorDepartamentoCache;
}

// Dada una lista de features ya resueltas para un anio/rango puntual, agrega
// una feature sintetica (hectareas:0) por cada departamento del universo
// que no este presente -> ver comentario de obtenerUniversoDepartamentos.
// "propsExtra" son las propiedades ademas de departamento/provincia/hectareas
// que tiene que llevar cada feature de esta ruta en particular (desde/hasta,
// o anio, segun corresponda). No muta "features": devuelve un array nuevo,
// asi el objeto que viene del cache de leerGeojsonAnio queda intacto para
// las otras rutas que lo reusan (totales/rango, sumarPropioPorAnios).
function completarConCeros(features, propsExtra) {
  const presentes = new Set(features.map((f) => `${f.properties.provincia}|${f.properties.departamento}`));
  const universo = obtenerUniversoDepartamentos();
  const faltantes = [];
  for (const [clave, dep] of universo) {
    if (presentes.has(clave)) continue;
    faltantes.push({
      type: 'Feature',
      geometry: dep.geometry,
      properties: {
        departamento: dep.departamento,
        provincia: dep.provincia,
        hectareas: 0,
        ...propsExtra,
      },
    });
  }
  return [...features, ...faltantes];
}

// GET /api/anios -> lista de anios disponibles, segun los .geojson presentes en data/salida_por_anio
router.get('/anios', (req, res) => {
  try {
    const anios = archivosDisponibles()
      .map(({ anio }) => String(anio))
      .sort();
    res.json(anios);
  } catch (err) {
    res.status(500).json({ error: 'No se pudo leer la carpeta de datos', detalle: err.message });
  }
});

// GET /api/deforestacion/rango?desde=2008&hasta=2024
// Suma las hectareas por departamento entre "desde" y "hasta" (ambos inclusive) y devuelve
// un solo GeoJSON -> sirve para ver la deforestacion ACUMULADA en ese rango de anios.
// OJO: esta ruta tiene que ir antes que "/deforestacion/:anio", si no Express interpreta
// "rango" como si fuera el valor de :anio.
router.get('/deforestacion/rango', (req, res) => {
  const { desde, hasta } = req.query;

  if (!/^\d{4}$/.test(desde) || !/^\d{4}$/.test(hasta)) {
    return res.status(400).json({ error: 'Pasa desde y hasta como anios de 4 digitos, ej: ?desde=2008&hasta=2024' });
  }

  const anioDesde = Number(desde);
  const anioHasta = Number(hasta);

  if (anioDesde > anioHasta) {
    return res.status(400).json({ error: 'desde no puede ser mayor que hasta' });
  }

  const enRango = archivosDisponibles().filter(({ anio }) => anio >= anioDesde && anio <= anioHasta);

  if (enRango.length === 0) {
    return res.status(404).json({ error: `No hay datos entre ${desde} y ${hasta}` });
  }

  // clave = provincia|departamento, para no mezclar departamentos con el mismo
  // nombre en provincias distintas
  const acumulado = new Map();

  // Usa el resumen liviano (obtenerResumenAnio), no el .geojson completo: la
  // geometria de cada departamento no cambia anio a anio, asi que alcanza
  // con sacarla una vez (obtenerGeometriaPorDepartamento) en vez de
  // cargarla 24 veces (ver comentario de resumenPorAnioCache, mas arriba,
  // por que esto hizo falta ademas del cache LRU -> 8/10/2026). OJO: a
  // proposito NO usa obtenerUniversoDepartamentos() para esto (ese Map
  // excluye los departamentos que solo tienen fila via umsef-otbn-2024,
  // a proposito, para que completarConCeros no los asuma "0 ha" en anios
  // antes de 2024 -> ver FUENTES_NO_UNIVERSALES) -> usarlo tambien aca les
  // sacaba la geometria cuando SI tienen un dato real que mostrar, y se
  // pintaban sin forma (bug encontrado 8/10/2026, ver geometriaPorDepartamentoCache).
  const geometriaPorDepartamento = obtenerGeometriaPorDepartamento();
  for (const { archivo } of enRango) {
    for (const item of obtenerResumenAnio(archivo)) {
      const clave = `${item.provincia}|${item.departamento}`;
      const existente = acumulado.get(clave);
      if (existente) {
        existente.hectareas += item.hectareas;
      } else {
        acumulado.set(clave, { hectareas: item.hectareas, departamento: item.departamento, provincia: item.provincia });
      }
    }
  }

  const features = completarConCeros(
    [...acumulado.entries()].map(([clave, f]) => ({
      type: 'Feature',
      geometry: geometriaPorDepartamento.get(clave) || null,
      properties: {
        departamento: f.departamento,
        provincia: f.provincia,
        desde: anioDesde,
        hasta: anioHasta,
        hectareas: Math.round(f.hectareas * 100) / 100,
      },
    })),
    { desde: anioDesde, hasta: anioHasta },
  );

  res.json({ type: 'FeatureCollection', features });
});

// GET /api/deforestacion/:anio -> GeoJSON de deforestacion de un anio puntual.
// Usa el mismo cache en memoria que las rutas de arriba (leerGeojsonAnio) en
// vez de res.sendFile -> esta ruta es la que pide el modo Comparacion (2
// pedidos, uno por cada anio puntual elegido) en cada cambio de Año A/Año B,
// asi que sin cache volvia a leer del disco un archivo de ~17-19MB cada vez.
router.get('/deforestacion/:anio', (req, res) => {
  const { anio } = req.params;
  if (!/^\d{4}$/.test(anio)) {
    return res.status(400).json({ error: 'El anio debe tener 4 digitos, ej: 2020' });
  }
  const archivo = `deforestacion_${anio}.geojson`;
  if (!fs.existsSync(path.join(GEOJSON_DIR, archivo))) {
    return res.status(404).json({ error: `No hay datos para el anio ${anio}` });
  }
  const geojson = leerGeojsonAnio(archivo);
  res.json({ ...geojson, features: completarConCeros(geojson.features, { anio: Number(anio) }) });
});

// GET /api/totales -> totales nacionales / por provincia por anio (precalculado con npm run build:totales)
router.get('/totales', (req, res) => {
  const archivo = path.join(DATA_DIR, 'totales.json');
  if (!fs.existsSync(archivo)) {
    return res.status(404).json({ error: 'Todavia no se cargo totales.json en data/' });
  }
  res.sendFile(archivo);
});

// GET /api/temperaturas -> temperatura media/maxima/minima, nacional y por provincia,
// por anio (precalculado con npm run build:temperaturas, a partir del CSV en
// data/fuentes/temperatura_por_provincia_anio.csv)
router.get('/temperaturas', (req, res) => {
  const archivo = path.join(DATA_DIR, 'temperaturas.json');
  if (!fs.existsSync(archivo)) {
    return res.status(404).json({ error: 'Todavia no se cargo temperaturas.json en data/' });
  }
  res.sendFile(archivo);
});

// GET /api/noticias -> noticias/fuentes periodisticas por provincia (precalculado
// con npm run build:noticias, a partir de data/fuentes/noticias_por_provincia.csv)
router.get('/noticias', (req, res) => {
  const archivo = path.join(DATA_DIR, 'noticias.json');
  if (!fs.existsSync(archivo)) {
    return res.status(404).json({ error: 'Todavia no se cargo noticias.json en data/' });
  }
  res.sendFile(archivo);
});

// GET /api/totales/rango?desde=2008&hasta=2024
// Totales (nacional y por provincia) para el mismo rango que se le pide al mapa
// en /deforestacion/rango, calculados en vivo desde los GeoJSON por anio en vez
// de leer el totales.json precalculado -> asi el filtro de anios del topbar
// queda reflejado siempre en el backend, sin depender de correr
// "npm run build:totales" de nuevo cada vez que cambian los datos fuente.
// Devuelve, nacional y por provincia, el acumulado del rango completo y el
// total de solo el ultimo anio (hasta) -> son los dos numeros que muestra el
// sidebar ("Totales" y "Perdida Arborea").
router.get('/totales/rango', (req, res) => {
  const { desde, hasta } = req.query;

  if (!/^\d{4}$/.test(desde) || !/^\d{4}$/.test(hasta)) {
    return res.status(400).json({ error: 'Pasa desde y hasta como anios de 4 digitos, ej: ?desde=2008&hasta=2024' });
  }

  const anioDesde = Number(desde);
  const anioHasta = Number(hasta);

  if (anioDesde > anioHasta) {
    return res.status(400).json({ error: 'desde no puede ser mayor que hasta' });
  }

  const enRango = archivosDisponibles().filter(({ anio }) => anio >= anioDesde && anio <= anioHasta);

  if (enRango.length === 0) {
    return res.status(404).json({ error: `No hay datos entre ${desde} y ${hasta}` });
  }

  const redondear = (n) => Math.round(n * 100) / 100;

  let nacionalAcumulado = 0;
  let nacionalAnioHasta = 0;
  const porProvincia = new Map(); // provincia canonica -> { acumulado, anioHasta }

  // Usa el resumen liviano (obtenerResumenAnio): esta ruta nunca necesito
  // geometria, asi que se beneficia igual que /deforestacion/rango.
  for (const { archivo, anio } of enRango) {
    const esAnioHasta = anio === anioHasta;

    for (const item of obtenerResumenAnio(archivo)) {
      const hectareas = item.hectareas;
      const provincia = provinciaCanonica(item.provincia);

      nacionalAcumulado += hectareas;
      if (esAnioHasta) nacionalAnioHasta += hectareas;

      const actual = porProvincia.get(provincia) || { acumulado: 0, anioHasta: 0 };
      actual.acumulado += hectareas;
      if (esAnioHasta) actual.anioHasta += hectareas;
      porProvincia.set(provincia, actual);
    }
  }

  res.json({
    desde: anioDesde,
    hasta: anioHasta,
    nacional: {
      acumulado: redondear(nacionalAcumulado),
      anioHasta: redondear(nacionalAnioHasta),
    },
    por_provincia: [...porProvincia.entries()]
      .map(([provincia, v]) => ({
        provincia,
        acumulado: redondear(v.acumulado),
        anioHasta: redondear(v.anioHasta),
      }))
      .sort((a, b) => a.provincia.localeCompare(b.provincia)),
  });
});


// Suma el dataset PROPIO (salida_por_anio) para una lista puntual de anios
// (no necesariamente consecutivos). Se usa como respaldo de
// /totales-oficiales/rango en los anios que no tienen cifra oficial anual.
function sumarPropioPorAnios(anios) {
  const disponibles = new Map(archivosDisponibles().map((a) => [a.anio, a.archivo]));
  let nacional = 0;
  const porProvincia = new Map();

  for (const anio of anios) {
    const archivo = disponibles.get(anio);
    if (!archivo) continue; // no hay dataset propio para ese anio tampoco
    for (const item of obtenerResumenAnio(archivo)) {
      const provincia = provinciaCanonica(item.provincia);
      nacional += item.hectareas;
      porProvincia.set(provincia, (porProvincia.get(provincia) || 0) + item.hectareas);
    }
  }
  return { nacional, porProvincia };
}

// A partir de oficiales.periodos_historicos (columnas "2007-2011"/"2011-2013"
// del excel, cada una un total UNICO que UMSEF reporto para varios anios
// juntos, no repartible sin inventar un promedio), arma las "unidades"
// oficiales multi-anio que todavia quedan sin desglosar. Le recorta de los
// BORDES cualquier anio que ya se haya cargado aparte como dato anual (ej. se
// cargo 2007 suelto -> el periodo "2007-2011" queda como unidad "2008-2011").
// Por provincia: solo se resta cuando estan los dos valores (el del periodo
// completo Y el del anio recortado); si a alguna provincia le falta cualquiera
// de los dos, esa provincia queda sin dato en la unidad resultante (no se
// inventa un 0).
//
// Despues completa, con las estimaciones regionales de Patagonia
// (oficiales.estimaciones_patagonia_multianio, ver build_totales_oficiales.py),
// las provincias que la unidad NO tiene de origen (Chubut, Neuquen, Rio
// Negro, Santa Cruz, Tierra del Fuego: no estan en ningun periodo del excel
// principal) sumando el estimado de cada anio que la unidad cubre. Esas
// provincias quedan marcadas en "provinciasEstimadas" (no en
// "provinciasFaltantes": ya no faltan, son un estimado) para que el sidebar
// las distinga de un dato oficial exacto.
function unidadesOficialesResiduales(oficiales, oficialPorAnio) {
  const porProvinciaPorAnio = new Map(); // anio -> Map(provincia -> hectareas)
  for (const fila of oficiales.por_provincia) {
    const anio = Number(fila.anio);
    if (!porProvinciaPorAnio.has(anio)) porProvinciaPorAnio.set(anio, new Map());
    porProvinciaPorAnio.get(anio).set(fila.provincia, fila.hectareas);
  }

  const estimacionesPorAnio = new Map(); // anio -> Map(provincia -> hectareas estimadas)
  for (const fila of oficiales.estimaciones_patagonia_multianio || []) {
    const anio = Number(fila.anio);
    if (!estimacionesPorAnio.has(anio)) estimacionesPorAnio.set(anio, new Map());
    estimacionesPorAnio.get(anio).set(fila.provincia, fila.hectareas);
  }

  const unidades = (oficiales.periodos_historicos || [])
    .map((periodo) => {
      const [inicioStr, finStr] = periodo.periodo.split('-');
      let inicio = Number(inicioStr);
      let fin = Number(finStr);

      const porProvincia = new Map(periodo.por_provincia.map((f) => [f.provincia, f.hectareas]));
      const provinciasFaltantes = new Set(periodo.provincias_sin_dato || []);

      const recortarBorde = (anio) => {
        if (!oficialPorAnio.has(anio)) return false;
        const anualPorProvincia = porProvinciaPorAnio.get(anio) || new Map();
        for (const [provincia, valorPeriodo] of [...porProvincia.entries()]) {
          if (anualPorProvincia.has(provincia)) {
            porProvincia.set(provincia, valorPeriodo - anualPorProvincia.get(provincia));
          } else {
            porProvincia.delete(provincia);
            provinciasFaltantes.add(provincia);
          }
        }
        return true;
      };

      while (inicio <= fin && recortarBorde(inicio)) inicio += 1;
      while (fin >= inicio && recortarBorde(fin)) fin -= 1;

      return { etiquetaOriginal: periodo.periodo, inicio, fin, porProvincia, provinciasFaltantes };
    })
    .filter((u) => u.inicio <= u.fin);

  // Unidades vecinas (2008-2011 y 2011-2013) comparten el anio de borde
  // (2011, asi vienen etiquetados los dos periodos en la fuente UMSEF) -> al
  // sumar el estimado de Patagonia por anio, ese anio se lo queda SOLO la
  // unidad que lo tiene como "fin" (la mas antigua de las dos), para no
  // contarlo dos veces. Si una unidad no tiene una vecina que termine justo
  // donde ella empieza, se queda con todos sus anios.
  for (const u of unidades) {
    // Snapshot de las provincias que la unidad YA tenia (dato real, del
    // excel principal) ANTES de sumar estimaciones -> el chequeo de "no
    // pisar un dato real" tiene que mirar este snapshot fijo, no
    // u.porProvincia en vivo (que se va llenando en el mismo loop, anio a
    // anio: si mirara el mapa en vivo, el segundo anio de una provincia
    // estimada se saltearia pensando que "ya tiene dato" por el primero que
    // el propio loop acaba de agregar).
    const teniaDatoReal = new Set(u.porProvincia.keys());
    const laPrecede = unidades.some((otra) => otra !== u && otra.fin === u.inicio && otra.inicio < u.inicio);
    const desdeSuma = laPrecede ? u.inicio + 1 : u.inicio;
    // Mismo "inicio de contacto" (el anio de borde se lo queda la unidad mas
    // antigua) se usa mas abajo en la ruta para decidir si un rango pedido
    // "toca" esta unidad -> si no se ajustara, pedir EXACTAMENTE "2008-2011"
    // tambien "tocaria" (por el 2011 compartido) a "2011-2013" y la
    // arrastraria de mas, aunque el pedido ya sea la unidad completa.
    u.tocaInicio = desdeSuma;
    const estimadas = new Set();
    for (let anio = desdeSuma; anio <= u.fin; anio += 1) {
      const provinciasAnio = estimacionesPorAnio.get(anio);
      if (!provinciasAnio) continue;
      for (const [provincia, hectareas] of provinciasAnio) {
        if (teniaDatoReal.has(provincia)) continue; // ya tiene dato real, no se pisa
        u.porProvincia.set(provincia, (u.porProvincia.get(provincia) || 0) + hectareas);
        u.provinciasFaltantes.delete(provincia);
        estimadas.add(provincia);
      }
    }
    u.provinciasEstimadas = [...estimadas].sort();
  }

  return unidades
    .filter((u) => u.porProvincia.size > 0)
    .map((u) => ({ ...u, provinciasFaltantes: [...u.provinciasFaltantes].sort() }));
}

// GET /api/totales-oficiales/rango?desde=2008&hasta=2024
// Totales OFICIALES (UMSEF) del rango, para comparar contra los propios del
// endpoint de arriba. data/totales_oficiales.json (generado con
// scripts/build_totales_oficiales.py) tiene cifra ANUAL para algunos anios
// (2007, 2014-2024 a esta fecha) y, para el resto, dos "unidades" multi-anio
// que UMSEF reporto como un total unico (ver unidadesOficialesResiduales):
// no se pueden repartir por anio sin inventar un promedio.
//
// Si el rango pedido (desde-hasta) CORTA una de esas unidades (por ej. pide
// desde=2009 y la unidad es 2008-2011 entera), el acumulado oficial que se
// devuelve corresponde a un rango AMPLIADO que incluye la unidad completa
// (oficial_desde_efectivo/oficial_hasta_efectivo != desde/hasta pedidos,
// oficial_rango_ampliado=true) -> el sidebar tiene que avisar que el numero
// mostrado es de ese rango mas amplio, no del que se eligio. Si el rango pedido
// incluye anios sin NINGUN dato oficial (ni anual ni de ninguna unidad -
// tipicamente antes de 2007), esos anios quedan en anios_sin_dato_oficial y el
// sidebar tiene que mostrar "Sin datos" para el acumulado en vez de un numero.
router.get('/totales-oficiales/rango', (req, res) => {
  const { desde, hasta } = req.query;

  if (!/^\d{4}$/.test(desde) || !/^\d{4}$/.test(hasta)) {
    return res.status(400).json({ error: 'Pasa desde y hasta como anios de 4 digitos, ej: ?desde=2008&hasta=2024' });
  }

  const anioDesde = Number(desde);
  const anioHasta = Number(hasta);

  if (anioDesde > anioHasta) {
    return res.status(400).json({ error: 'desde no puede ser mayor que hasta' });
  }

  if (!fs.existsSync(OFICIALES_ARCHIVO)) {
    return res.status(404).json({
      error: 'Todavia no se genero data/totales_oficiales.json (correr scripts/build_totales_oficiales.py)',
    });
  }
  const oficiales = JSON.parse(fs.readFileSync(OFICIALES_ARCHIVO, 'utf8'));

  const redondear = (n) => Math.round(n * 100) / 100;

  const oficialPorAnio = new Map(oficiales.nacional.map((n) => [Number(n.anio), n]));
  const unidades = unidadesOficialesResiduales(oficiales, oficialPorAnio);

  const todosLosAnios = [];
  for (let a = anioDesde; a <= anioHasta; a += 1) todosLosAnios.push(a);

  const aniosConOficial = todosLosAnios.filter((a) => oficialPorAnio.has(a));
  const aniosSinOficial = todosLosAnios.filter((a) => !oficialPorAnio.has(a));
  const aniosConCoberturaParcial = aniosConOficial.filter(
    (a) => oficialPorAnio.get(a).provincias_sin_dato.length > 0,
  );
  const provinciasSinDatoParcial = new Set();
  for (const a of aniosConCoberturaParcial) {
    for (const p of oficialPorAnio.get(a).provincias_sin_dato) provinciasSinDatoParcial.add(p);
  }

  // Provincias completadas con una ESTIMACION (no un dato oficial exacto) en
  // algun anio del rango pedido, ver PERIODOS_PATAGONIA en
  // build_totales_oficiales.py - distinto de provinciasSinDatoParcial de
  // arriba (esas siguen sin ningun dato). Se completa mas abajo con las que
  // vienen de una unidad multi-anio (oficial_unidades_involucradas).
  const aniosConEstimacion = aniosConOficial.filter(
    (a) => (oficialPorAnio.get(a).provincias_estimadas || []).length > 0,
  );
  const provinciasEstimadasParcial = new Set();
  for (const a of aniosConEstimacion) {
    for (const p of oficialPorAnio.get(a).provincias_estimadas || []) provinciasEstimadasParcial.add(p);
  }

  // Rango efectivo del ACUMULADO oficial: arranca en lo pedido y se amplia,
  // en UN SOLO PASO, a la union de todas las unidades multi-anio que el
  // rango PEDIDO toca aunque sea parcialmente (unidadesTocadas) -> cada
  // unidad tocada entra COMPLETA. OJO: la decision de que unidades tocar se
  // toma sobre desde/hasta ORIGINALES, no sobre el rango que se va
  // ampliando - si se recalculara contra el rango ya ampliado (punto fijo
  // iterativo) se arrastraba de rebote una unidad vecina que solo comparte
  // el anio de borde con otra ya incluida (2008-2011 y 2011-2013 comparten
  // el 2011, tal como vienen etiquetados los dos periodos en la fuente
  // UMSEF): pedir nada mas que el 2012 tiene que ampliar solo a 2011-2013,
  // sin encadenar tambien 2008-2011 nada mas porque el rango ya ampliado
  // (2011-2013) roza el 2011 que es el fin de esa otra unidad.
  //
  // Ademas, el chequeo usa u.tocaInicio (no u.inicio a secas) para decidir
  // si "toca": el anio de borde compartido (2011) se lo queda la unidad mas
  // antigua (mismo criterio que unidadesOficialesResiduales para las
  // estimaciones de Patagonia), asi que para "2011-2013" ese chequeo mira
  // desde 2012 - si no, pedir EXACTAMENTE "2008-2011" tambien "tocaria" a
  // "2011-2013" por compartir el 2011, y lo arrastraria de mas aunque el
  // pedido ya sea la unidad completa.
  //
  // Antes de esa regla general, se chequea si el rango pedido coincide
  // EXACTO con una unidad (ej. desde=2011&hasta=2013, la unidad "2011-2013"
  // completa): ahi no hay ninguna ambiguedad que resolver, es esa unidad
  // sola, sin arrastrar a la vecina - el chequeo general (que mira si
  // anioDesde toca el FIN de otra unidad) todavia dejaria pasar ese caso
  // (2011<=2011, el fin de "2008-2011") y la sumaria de mas.
  const unidadExacta = unidades.find((u) => u.inicio === anioDesde && u.fin === anioHasta);
  const unidadesTocadas = unidadExacta
    ? [unidadExacta]
    : unidades.filter((u) => anioDesde <= u.fin && anioHasta >= u.tocaInicio);
  const efectivoDesde = Math.min(anioDesde, ...unidadesTocadas.map((u) => u.inicio));
  const efectivoHasta = Math.max(anioHasta, ...unidadesTocadas.map((u) => u.fin));
  const rangoAmpliado = efectivoDesde !== anioDesde || efectivoHasta !== anioHasta;

  const unidadesInvolucradas = unidades.filter((u) => efectivoDesde <= u.inicio && efectivoHasta >= u.fin);
  for (const u of unidadesInvolucradas) {
    for (const p of u.provinciasEstimadas || []) provinciasEstimadasParcial.add(p);
  }

  const todosLosAniosEfectivo = [];
  for (let a = efectivoDesde; a <= efectivoHasta; a += 1) todosLosAniosEfectivo.push(a);
  const aniosCubiertosPorUnidad = new Set();
  for (const u of unidadesInvolucradas) {
    for (let a = u.inicio; a <= u.fin; a += 1) aniosCubiertosPorUnidad.add(a);
  }
  // Anios del rango efectivo sin NINGUN dato oficial (ni anual ni de unidad) -
  // hoy en dia, tipicamente anios anteriores a 2007. Ahi no hay numero oficial
  // que mostrar (ni siquiera ampliando el rango), asi que el sidebar tiene que
  // avisar "Sin datos" para el acumulado completo.
  const aniosSinDatoOficial = todosLosAniosEfectivo.filter(
    (a) => !oficialPorAnio.has(a) && !aniosCubiertosPorUnidad.has(a),
  );

  const porProvinciaAcumulado = new Map();
  let nacionalAcumulado = 0;
  if (aniosSinDatoOficial.length === 0) {
    for (const a of todosLosAniosEfectivo) {
      if (!oficialPorAnio.has(a)) continue; // cubierto por una unidad, se suma aparte abajo
      nacionalAcumulado += oficialPorAnio.get(a).hectareas;
      for (const fila of oficiales.por_provincia) {
        if (Number(fila.anio) === a) {
          porProvinciaAcumulado.set(fila.provincia, (porProvinciaAcumulado.get(fila.provincia) || 0) + fila.hectareas);
        }
      }
    }
    for (const u of unidadesInvolucradas) {
      for (const [provincia, hectareas] of u.porProvincia) {
        nacionalAcumulado += hectareas;
        porProvinciaAcumulado.set(provincia, (porProvinciaAcumulado.get(provincia) || 0) + hectareas);
      }
    }
  }

  let anioHastaFuente = 'oficial';
  let nacionalAnioHasta;
  const porProvinciaAnioHasta = new Map();
  let unidadAnioHasta = null;
  if (oficialPorAnio.has(anioHasta)) {
    nacionalAnioHasta = oficialPorAnio.get(anioHasta).hectareas;
    for (const fila of oficiales.por_provincia) {
      if (Number(fila.anio) === anioHasta) porProvinciaAnioHasta.set(fila.provincia, fila.hectareas);
    }
  } else {
    // Un anio puntual no se puede aislar de una unidad multi-anio sin
    // inventar un promedio -> en vez de eso, si el anio pedido cae DENTRO de
    // una de esas unidades (ej. 2012 dentro de "2011-2013"), se muestra el
    // total REAL de esa unidad completa (mismo criterio de "ampliar" que ya
    // usa el Acumulado de arriba, no un promedio inventado), junto con el
    // rango que en verdad representa -> el sidebar avisa esto en la parte de
    // abajo del recuadro (pedido de Valentina, mismo patron que
    // leyendaRangoAmpliado del Acumulado). "tocaInicio" (no "inicio" a secas)
    // decide la unidad dueña del anio de borde compartido entre dos unidades
    // vecinas (2011), mismo criterio que unidadesTocadas mas arriba.
    unidadAnioHasta = unidades.find((u) => anioHasta >= u.tocaInicio && anioHasta <= u.fin) || null;
    if (unidadAnioHasta) {
      anioHastaFuente = 'oficial_ampliado';
      nacionalAnioHasta = 0;
      for (const [provincia, hectareas] of unidadAnioHasta.porProvincia) {
        nacionalAnioHasta += hectareas;
        porProvinciaAnioHasta.set(provincia, hectareas);
      }
    } else {
      // Ningun dato oficial para ese anio, ni anual ni de unidad (tipicamente
      // 2001-2006) -> ahi si no hay nada que ampliar ni mostrar, "Solo año"
      // sigue cayendo al dataset propio solo para no dejar el numero vacio en
      // otros calculos internos; el sidebar lo muestra como "Sin datos"
      // oficiales para ese anio (ver anio_hasta_fuente==='propio').
      anioHastaFuente = 'propio';
      const propio = sumarPropioPorAnios([anioHasta]);
      nacionalAnioHasta = propio.nacional;
      for (const [provincia, hectareas] of propio.porProvincia) {
        porProvinciaAnioHasta.set(provincia, hectareas);
      }
    }
  }

  const provinciasCombinadas = new Set([...porProvinciaAcumulado.keys(), ...porProvinciaAnioHasta.keys()]);

  res.json({
    desde: anioDesde,
    hasta: anioHasta,
    anios_con_oficial: aniosConOficial,
    anios_sin_oficial: aniosSinOficial,
    anios_con_cobertura_parcial: aniosConCoberturaParcial,
    provincias_sin_dato_parcial: [...provinciasSinDatoParcial].sort(),
    anios_con_estimacion: aniosConEstimacion,
    provincias_estimadas_parcial: [...provinciasEstimadasParcial].sort(),
    anio_hasta_fuente: anioHastaFuente,
    anio_hasta_unidad: unidadAnioHasta
      ? { etiqueta: `${unidadAnioHasta.inicio}-${unidadAnioHasta.fin}`, inicio: unidadAnioHasta.inicio, fin: unidadAnioHasta.fin }
      : null,
    anios_sin_dato_oficial: aniosSinDatoOficial,
    oficial_rango_ampliado: rangoAmpliado && aniosSinDatoOficial.length === 0,
    oficial_desde_efectivo: efectivoDesde,
    oficial_hasta_efectivo: efectivoHasta,
    oficial_unidades_involucradas: unidadesInvolucradas.map((u) => ({
      etiqueta: `${u.inicio}-${u.fin}`,
      inicio: u.inicio,
      fin: u.fin,
      provincias_sin_dato: u.provinciasFaltantes,
      provincias_estimadas: u.provinciasEstimadas || [],
    })),
    nacional: {
      acumulado: redondear(nacionalAcumulado),
      anioHasta: redondear(nacionalAnioHasta),
    },
    por_provincia: [...provinciasCombinadas]
      .map((provincia) => ({
        provincia,
        acumulado: redondear(porProvinciaAcumulado.get(provincia) || 0),
        anioHasta: redondear(porProvinciaAnioHasta.get(provincia) || 0),
      }))
      .sort((a, b) => a.provincia.localeCompare(b.provincia)),
  });
});

module.exports = router;
// Para precalentar el cache del universo de departamentos una sola vez al
// arrancar el server (ver index.js) -> evita que el primer pedido real de
// un usuario despues de reiniciar sea el que paga el costo de leer y
// parsear los 24 anios completos de forma sincronica (ver 2.1 de la
// revision general).
module.exports.precalentarUniversoDepartamentos = obtenerUniversoDepartamentos;
