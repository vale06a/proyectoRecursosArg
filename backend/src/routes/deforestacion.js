const express = require('express');
const fs = require('fs');
const path = require('path');
const { provinciaCanonica } = require('../utils/normalizarProvincia');

const router = express.Router();
const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const GEOJSON_DIR = path.join(DATA_DIR, 'salida_por_anio');
const OFICIALES_ARCHIVO = path.join(DATA_DIR, 'totales_oficiales.json');
const PATRON_ARCHIVO = /^deforestacion_(\d{4})\.geojson$/;

function archivosDisponibles() {
  return fs
    .readdirSync(GEOJSON_DIR)
    .map((f) => f.match(PATRON_ARCHIVO))
    .filter(Boolean)
    .map((m) => ({ archivo: m[0], anio: Number(m[1]) }));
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

  for (const { archivo } of enRango) {
    const geojson = JSON.parse(fs.readFileSync(path.join(GEOJSON_DIR, archivo), 'utf8'));
    for (const feature of geojson.features) {
      const props = feature.properties || {};
      const clave = `${props.provincia}|${props.departamento}`;
      const hectareas = Number(props.hectareas) || 0;

      const existente = acumulado.get(clave);
      if (existente) {
        existente.hectareas += hectareas;
      } else {
        // la geometria del departamento es la misma anio a anio, alcanza con guardar una
        acumulado.set(clave, { hectareas, geometry: feature.geometry, departamento: props.departamento, provincia: props.provincia });
      }
    }
  }

  const features = [...acumulado.values()].map((f) => ({
    type: 'Feature',
    geometry: f.geometry,
    properties: {
      departamento: f.departamento,
      provincia: f.provincia,
      desde: anioDesde,
      hasta: anioHasta,
      hectareas: Math.round(f.hectareas * 100) / 100,
    },
  }));

  res.json({ type: 'FeatureCollection', features });
});

// GET /api/deforestacion/:anio -> GeoJSON de deforestacion de un anio puntual
router.get('/deforestacion/:anio', (req, res) => {
  const { anio } = req.params;
  if (!/^\d{4}$/.test(anio)) {
    return res.status(400).json({ error: 'El anio debe tener 4 digitos, ej: 2020' });
  }
  const archivo = path.join(GEOJSON_DIR, `deforestacion_${anio}.geojson`);
  if (!fs.existsSync(archivo)) {
    return res.status(404).json({ error: `No hay datos para el anio ${anio}` });
  }
  res.sendFile(archivo);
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

  for (const { archivo, anio } of enRango) {
    const geojson = JSON.parse(fs.readFileSync(path.join(GEOJSON_DIR, archivo), 'utf8'));
    const esAnioHasta = anio === anioHasta;

    for (const feature of geojson.features) {
      const props = feature.properties || {};
      const hectareas = Number(props.hectareas) || 0;
      const provincia = provinciaCanonica(props.provincia);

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
    const geojson = JSON.parse(fs.readFileSync(path.join(GEOJSON_DIR, archivo), 'utf8'));
    for (const feature of geojson.features) {
      const props = feature.properties || {};
      const hectareas = Number(props.hectareas) || 0;
      const provincia = provinciaCanonica(props.provincia);
      nacional += hectareas;
      porProvincia.set(provincia, (porProvincia.get(provincia) || 0) + hectareas);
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
  if (oficialPorAnio.has(anioHasta)) {
    nacionalAnioHasta = oficialPorAnio.get(anioHasta).hectareas;
    for (const fila of oficiales.por_provincia) {
      if (Number(fila.anio) === anioHasta) porProvinciaAnioHasta.set(fila.provincia, fila.hectareas);
    }
  } else {
    // Un anio puntual nunca se puede aislar de una unidad multi-anio (seria
    // inventar un promedio) -> "Solo año" sigue usando el dataset propio como
    // antes, el sidebar lo muestra como "Sin datos" oficiales para ese anio.
    anioHastaFuente = 'propio';
    const propio = sumarPropioPorAnios([anioHasta]);
    nacionalAnioHasta = propio.nacional;
    for (const [provincia, hectareas] of propio.porProvincia) {
      porProvinciaAnioHasta.set(provincia, hectareas);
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
