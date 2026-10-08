const express = require('express');
const fs = require('fs');
const path = require('path');

const router = express.Router();
const DATA_DIR = path.join(__dirname, '..', '..', 'data');
const ARCHIVO_DATOS = path.join(DATA_DIR, 'hidrocarburos.json');
const ARCHIVO_POZOS = path.join(DATA_DIR, 'hidrocarburos_pozos.geojson');
const ARCHIVO_SISMOS = path.join(DATA_DIR, 'hidrocarburos_sismos.geojson');
const ARCHIVO_NOTICIAS = path.join(DATA_DIR, 'noticias_hidrocarburos.json');

// Se lee una sola vez al arrancar el server (igual que totales.json en
// deforestacion.js) -> para tomar datos nuevos hay que correr de nuevo
// "npm run build:hidrocarburos" y reiniciar el server. Si el archivo falta o
// quedo mal formado (ej. un "build:hidrocarburos" cortado a mitad de camino),
// esto NO tiene que tirar abajo el proceso entero -> antes, un require() que
// explota en el arranque se llevaba puestas tambien las rutas de
// deforestacion.js, que no tienen nada que ver (revision de Valentina,
// 8/10/2026). Ahora se loguea el error y "datos" queda en null; las rutas de
// abajo que lo necesitan devuelven 503 en vez de crashear el proceso.
function cargarDatos() {
  try {
    return JSON.parse(fs.readFileSync(ARCHIVO_DATOS, 'utf8'));
  } catch (err) {
    console.error(`No se pudo cargar ${ARCHIVO_DATOS}: ${err.message}`);
    return null;
  }
}
let datos = cargarDatos();

function porRango(lista, anioA, anioB) {
  return lista.filter((f) => f.anio >= anioA && f.anio <= anioB);
}

// El ultimo anio con dato real dentro del rango pedido (no necesariamente
// anioB: puede no haber produccion cargada justo ese anio) -> mismo criterio
// que "Solo año" en Deforestacion, adaptado a que aca no hay dataset propio de
// respaldo.
function ultimoConDato(lista, anioA, anioB) {
  const enRango = porRango(lista, anioA, anioB);
  if (enRango.length === 0) return null;
  return enRango[enRango.length - 1]; // las listas ya vienen ordenadas por anio
}

// Proyeccion "perdura aproximadamente hasta": reservas / velocidad actual.
// Unidades VALIDADAS (29/9/2026) contra dos fuentes externas independientes,
// ya que la fuente original nunca aclaraba la escala en el nombre de columna:
// - Reservas de petroleo en Mm3 (miles de m3) y de gas en MMm3 (millones de
//   m3): confirmado con el seminario del IAE sobre categorias de reservas de
//   la Secretaria de Energia (M = mil, MM = millon es la convencion que usan
//   en todos sus reportes de reservas).
// - Produccion diaria de gas en miles de m3/dia (pese a que la columna de
//   origen se llama "gas_promedio_dia_mm3", que a primera vista sugiere
//   millones): confirmado sumando la produccion nacional de esta app para
//   2025 bajo ese supuesto (da ~141,36 millones de m3/dia) contra el total
//   anual que publica IAPG para 2025 (51.591.018 Mm3/anio de gas -> ~141,35
//   millones de m3/dia), una coincidencia casi exacta. La lectura alternativa
//   (millones de m3/dia) da un numero fisicamente imposible (mas gas que
//   toda la produccion mundial junta). Mismo chequeo con petroleo: ~126.292
//   m3/dia calculado en esta app para 2025 vs. ~128.721 m3/dia del anuario de
//   IAPG 2025 (46.983.347 m3/anio), tambien consistente.
// Por esta validacion el campo se renombro de gasPromedioDiaMM3 a
// gasPromedioDiaMilesM3 en toda la app (build-hidrocarburos.js, esta ruta y
// HidrocarburosSidebar.jsx) -> el nombre ya no contradice la unidad real.
// Sigue siendo una proyeccion simple (reservas/velocidad), no una cifra
// oficial de la Secretaria de Energia -> ver FuentesModalHidrocarburos.jsx.
function proyectarPerdura(reservas, velocidad, anioBase) {
  if (!reservas || !velocidad) return null;
  const petDiaM3 = velocidad.petroleoPromedioDiaM3 || 0;
  const gasDiaM3 = (velocidad.gasPromedioDiaMilesM3 || 0) * 1000; // miles m3/dia -> m3/dia
  const anioProyectado = (reservaMm3OMMm3EnM3, produccionAnualM3) => {
    if (!produccionAnualM3) return null;
    const aniosRestantes = reservaMm3OMMm3EnM3 / produccionAnualM3;
    return { aniosRestantes: Math.round(aniosRestantes * 10) / 10, anio: Number(anioBase) + Math.round(aniosRestantes) };
  };
  return {
    supuestoUnidades:
      'petroleo: Mm3 reservas = miles de m3; gas: MMm3 reservas = millones de m3; produccion diaria de gas en miles de m3/dia. Unidades validadas contra fuentes externas (ver Fuentes).',
    comprobadas: {
      petroleo: anioProyectado(reservas.comprobadasPetMm3 * 1000, petDiaM3 * 365),
      gas: anioProyectado(reservas.comprobadasGasMMm3 * 1_000_000, gasDiaM3 * 365),
    },
    conRecursos: {
      petroleo: anioProyectado((reservas.comprobadasPetMm3 + reservas.probablesPetMm3 + reservas.posiblesPetMm3) * 1000, petDiaM3 * 365),
      gas: anioProyectado(
        (reservas.comprobadasGasMMm3 + reservas.probablesGasMMm3 + reservas.posiblesGasMMm3) * 1_000_000,
        gasDiaM3 * 365,
      ),
    },
  };
}

// GET /hidrocarburos/cuencas -> resumen liviano por cuenca (selector + mapa),
// sin las series por anio (eso se pide aparte en /hidrocarburos/rango).
router.get('/hidrocarburos/cuencas', (req, res) => {
  if (!datos) return res.status(503).json({ error: 'Datos de hidrocarburos no disponibles (ver logs del servidor)' });
  const resumen = datos.cuencas.map((c) => ({
    cuenca: c.cuenca,
    clave: c.clave,
    provincias: c.provincias,
    fuenteProvincias: c.fuenteProvincias,
    ubicacion: c.ubicacion,
    activa: c.activa,
    tieneFractura: c.tieneFractura,
    excluirDelMapa: c.excluirDelMapa,
  }));
  res.json({ generado: datos.generado, notaUbicacion: datos.nota_ubicacion, aniosDisponibles: datos.aniosDisponibles, cuencas: resumen });
});

// GET /hidrocarburos/rango?cuenca=NEUQUINA&anioA=2010&anioB=2020
router.get('/hidrocarburos/rango', (req, res) => {
  if (!datos) return res.status(503).json({ error: 'Datos de hidrocarburos no disponibles (ver logs del servidor)' });
  const { cuenca, anioA, anioB } = req.query;
  // "typeof cuenca !== 'string'" (no "!cuenca") a proposito: si la URL repite
  // el parametro (?cuenca=A&cuenca=B), Express arma un array, que pasa un
  // chequeo "!cuenca" (un array no vacio es truthy) pero no tiene
  // .toUpperCase() -> tiraba un 500 crudo en vez de este 400 (revision de
  // Valentina, 8/10/2026).
  if (typeof cuenca !== 'string' || !cuenca.trim() || !/^\d{4}$/.test(anioA) || !/^\d{4}$/.test(anioB)) {
    return res.status(400).json({ error: 'Faltan parametros: cuenca, anioA (YYYY), anioB (YYYY)' });
  }
  const [desde, hasta] = Number(anioA) <= Number(anioB) ? [anioA, anioB] : [anioB, anioA];

  const c = datos.cuencas.find((x) => x.clave === cuenca.toUpperCase().trim());
  if (!c) return res.status(404).json({ error: `Cuenca no encontrada: ${cuenca}` });

  const velocidadActual = ultimoConDato(c.produccionPorAnio, desde, hasta);
  const aguaEnRango = porRango(c.fracturaPorAnio, desde, hasta);
  const sismosEnRango = porRango(c.sismosPorAnio, desde, hasta);

  res.json({
    cuenca: c.cuenca,
    clave: c.clave,
    provincias: c.provincias,
    fuenteProvincias: c.fuenteProvincias,
    ubicacion: c.ubicacion,
    tieneFractura: c.tieneFractura,
    rango: { desde, hasta },
    producidoPorAnio: porRango(c.produccionPorAnio, desde, hasta),
    velocidadActual,
    reservas: c.reservas, // snapshot fijo (no cambia con el rango, es "al 31-12-2024")
    aguaInyectada: c.tieneFractura
      ? {
          totalM3: Math.round(aguaEnRango.reduce((acc, f) => acc + f.aguaInyectadaTotalM3, 0) * 100) / 100,
          pozos: aguaEnRango.reduce((acc, f) => acc + f.cantidadPozos, 0),
          fracturas: aguaEnRango.reduce((acc, f) => acc + f.cantidadFracturasTotal, 0),
          porAnio: aguaEnRango,
        }
      : null, // Cuyana/Noroeste no son cuencas de fractura -> "no aplica", no "sin datos"
    sismos: c.tieneFractura
      ? {
          total: sismosEnRango.reduce((acc, s) => acc + s.sismosTotal, 0),
          candidatoInducido: sismosEnRango.reduce((acc, s) => acc + s.sismosCandidatoInducido, 0),
          magnitudMaxima: sismosEnRango.length ? Math.max(...sismosEnRango.map((s) => s.magnitudMaxima)) : null,
          porAnio: sismosEnRango,
        }
      : null,
    perduraEstimado: proyectarPerdura(c.reservas, velocidadActual, hasta),
  });
});

// GET /hidrocarburos/pozos.geojson -> pozos de fractura georreferenciados
// (Neuquina/Golfo San Jorge/Austral), para pintar en el mapa.
router.get('/hidrocarburos/pozos.geojson', (req, res) => {
  res.sendFile(ARCHIVO_POZOS);
});

// GET /hidrocarburos/sismos.geojson -> catalogo EMSC, para los puntos rojos del mapa.
router.get('/hidrocarburos/sismos.geojson', (req, res) => {
  res.sendFile(ARCHIVO_SISMOS);
});

// GET /hidrocarburos/noticias -> noticias/fuentes periodisticas por cuenca
// (precalculado con npm run build:noticias-hidrocarburos, a partir de
// data/fuentes/noticias_hidrocarburos_por_cuenca.csv) -> mismo patron que
// /api/noticias en deforestacion.js, pero por cuenca en vez de por
// provincia (ver elegirNoticiasHidro en App.jsx).
router.get('/hidrocarburos/noticias', (req, res) => {
  if (!fs.existsSync(ARCHIVO_NOTICIAS)) {
    return res.status(404).json({ error: 'Todavia no se corrio build:noticias-hidrocarburos' });
  }
  res.sendFile(ARCHIVO_NOTICIAS);
});

module.exports = router;
