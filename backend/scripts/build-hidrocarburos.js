// Recalcula data/hidrocarburos.json a partir de los CSV/GeoJSON de C:\fracking,
// copiados a data/fuentes/hidrocarburos/. Correr con: npm run build:hidrocarburos
// (o node scripts/build-hidrocarburos.js)
//
// Separado a proposito de build_totales_oficiales.py / build-totales.js: el
// modulo Hidrocarburos tiene su propio archivo de salida (data/hidrocarburos.json)
// y no toca nada de lo que usa Deforestacion.
//
// Filtro acordado con Valentina: por Cuenca + rango de años unicamente. La
// provincia queda solo como metadato dentro de cada cuenca (ver normalizarCuenca.js
// para de donde sale cada una y con que confianza), nunca como dimension de
// filtro ni de totales propios.
const fs = require('fs');
const path = require('path');
const { cuencaCanonica, normalizarClave, REFERENCIA } = require('../src/utils/normalizarCuenca');

const DIR_FUENTES = path.join(__dirname, '..', 'data', 'fuentes', 'hidrocarburos');
const DIR_SALIDA = path.join(__dirname, '..', 'data');

// Piso del rango de años del modulo: 2009 es donde arranca la serie continua
// de produccion (produccion_anualgaspet_por_cuenca.csv va de 2009 a 2026).
// fractura_por_cuenca_anio.csv tiene una unica fila suelta de Golfo San Jorge
// en 2006 (1 pozo, 1 fractura, sin nada mas cerca en el tiempo) que generaba
// un "2006" aislado en aniosDisponibles, con un salto de 3 años hasta el
// arranque real de la serie en 2009 -> Valentina pidio sacarlo, asi que se
// descarta cualquier fila (de cualquiera de los 3 archivos por año) anterior
// a este piso, en vez de solo ocultarla en el selector.
const ANIO_MINIMO = 2009;

function leerCSV(nombreArchivo) {
  const ruta = path.join(DIR_FUENTES, nombreArchivo);
  const texto = fs.readFileSync(ruta, 'utf8').replace(/^\uFEFF/, ''); // saca el BOM
  const lineas = texto.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const encabezados = lineas[0].split(',').map((h) => h.trim());
  return lineas.slice(1).map((linea) => {
    const valores = linea.split(',');
    const fila = {};
    encabezados.forEach((h, i) => {
      fila[h] = (valores[i] ?? '').trim();
    });
    return fila;
  });
}

function num(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function redondear(n, decimales = 2) {
  const factor = 10 ** decimales;
  return Math.round(n * factor) / factor;
}

// --- centro de cada cuenca a partir de sus propios pozos georreferenciados
// (Neuquina/Golfo San Jorge/Austral) -> esto SI es una ubicacion real, no
// aproximada, sale de promediar las coordenadas de los pozos de cada cuenca.
function calcularCentroidesDesdePozos() {
  const ruta = path.join(DIR_FUENTES, 'pozos_para_mapa_finalFinal.geojson');
  const geojson = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  const acumulador = new Map(); // clave -> { sumaLat, sumaLon, n }

  for (const feature of geojson.features) {
    if (!feature.geometry || feature.geometry.type !== 'Point') continue;
    const props = feature.properties || {};
    const clave = normalizarClave(props.cuenca);
    const [lon, lat] = feature.geometry.coordinates;
    const actual = acumulador.get(clave) || { sumaLat: 0, sumaLon: 0, n: 0 };
    actual.sumaLat += lat;
    actual.sumaLon += lon;
    actual.n += 1;
    acumulador.set(clave, actual);
  }

  const centroides = new Map();
  for (const [clave, { sumaLat, sumaLon, n }] of acumulador) {
    centroides.set(clave, { lat: redondear(sumaLat / n, 4), lon: redondear(sumaLon / n, 4), cantidadPozos: n });
  }
  return centroides;
}

function main() {
  const produccion = leerCSV('produccion_anualgaspet_por_cuenca.csv');
  const reservas = leerCSV('reservas_por_cuenca.csv');
  const fractura = leerCSV('fractura_por_cuenca_anio.csv');
  const sismos = leerCSV('sismos_por_cuenca_anio_corregido.csv');
  const centroidesPozos = calcularCentroidesDesdePozos();

  const cuencas = new Map(); // clave -> objeto cuenca
  const aniosSet = new Set();
  let filasDescartadasPorAnio = 0;

  function obtenerCuenca(nombreOriginal) {
    const clave = normalizarClave(nombreOriginal);
    if (!cuencas.has(clave)) {
      cuencas.set(clave, {
        cuenca: cuencaCanonica(nombreOriginal),
        clave,
        produccionPorAnio: [],
        reservas: null,
        fracturaPorAnio: [],
        sismosPorAnio: [],
      });
    }
    return cuencas.get(clave);
  }

  for (const fila of produccion) {
    if (num(fila.anio) < ANIO_MINIMO) {
      filasDescartadasPorAnio += 1;
      continue;
    }
    const c = obtenerCuenca(fila.cuenca);
    aniosSet.add(fila.anio);
    c.produccionPorAnio.push({
      anio: fila.anio,
      petroleoPromedioDiaM3: redondear(num(fila.petroleo_promedio_dia_m3)),
      // Columna de origen "gas_promedio_dia_mm3": pese al nombre (sugiere millones), esta
      // confirmado contra fuentes externas (IAE + anuario IAPG 2025, ver
      // el comentario completo en proyectarPerdura() de
      // backend/src/routes/hidrocarburos.js) que son MILES de m3/dia, no
      // millones -> por eso el campo interno se llama "MilesM3" y no
      // "MM3" como el nombre de columna original.
      gasPromedioDiaMilesM3: redondear(num(fila.gas_promedio_dia_mm3)),
      varPetroleoPct: fila['var_petroleo_%'] === '' ? null : redondear(num(fila['var_petroleo_%'])),
      varGasPct: fila['var_gas_%'] === '' ? null : redondear(num(fila['var_gas_%'])),
    });
  }

  for (const fila of reservas) {
    const c = obtenerCuenca(fila.cuenca);
    c.reservas = {
      comprobadasPetMm3: redondear(num(fila.comprobadas_pet_Mm3)),
      probablesPetMm3: redondear(num(fila.probables_pet_Mm3)),
      posiblesPetMm3: redondear(num(fila.posibles_pet_Mm3)),
      totalPetMm3: redondear(num(fila.total_pet_Mm3)),
      comprobadasGasMMm3: redondear(num(fila.comprobadas_gas_MMm3)),
      probablesGasMMm3: redondear(num(fila.probables_gas_MMm3)),
      posiblesGasMMm3: redondear(num(fila.posibles_gas_MMm3)),
      totalGasMMm3: redondear(num(fila.total_gas_MMm3)),
    };
  }

  for (const fila of fractura) {
    if (num(fila.anio) < ANIO_MINIMO) {
      filasDescartadasPorAnio += 1;
      continue;
    }
    const c = obtenerCuenca(fila.cuenca);
    aniosSet.add(fila.anio);
    c.fracturaPorAnio.push({
      anio: fila.anio,
      cantidadPozos: num(fila.cantidad_pozos),
      cantidadFracturasTotal: num(fila.cantidad_fracturas_total),
      aguaInyectadaTotalM3: redondear(num(fila.agua_inyectada_total_m3)),
    });
  }

  for (const fila of sismos) {
    if (num(fila.anio) < ANIO_MINIMO) {
      filasDescartadasPorAnio += 1;
      continue;
    }
    const c = obtenerCuenca(fila.cuenca);
    aniosSet.add(fila.anio);
    c.sismosPorAnio.push({
      anio: fila.anio,
      sismosTotal: num(fila.sismos_total),
      sismosCandidatoInducido: num(fila.sismos_candidato_inducido),
      magnitudMaxima: redondear(num(fila.magnitud_maxima), 1),
      magnitudPromedio: redondear(num(fila.magnitud_promedio), 2),
    });
  }

  // Cuencas que solo existen en la tabla de referencia (ninguna fila de datos
  // reales en ningun archivo) -> se agregan igual, en cero, para que el mapa
  // las pueda mostrar como "sin actividad" (pedido de Valentina de mantenerlas
  // historicamente, con color especial, aunque no tengan produccion).
  for (const clave of Object.keys(REFERENCIA)) {
    if (!cuencas.has(clave)) obtenerCuenca(clave);
  }

  const clavesSinReferencia = [];
  const salidaCuencas = [...cuencas.values()]
    .map((c) => {
      const ref = REFERENCIA[c.clave];
      if (!ref) clavesSinReferencia.push(c.clave);

      const produccionTotal = c.produccionPorAnio.reduce(
        (acc, p) => acc + p.petroleoPromedioDiaM3 + p.gasPromedioDiaMilesM3,
        0,
      );
      const reservasTotal = c.reservas ? c.reservas.totalPetMm3 + c.reservas.totalGasMMm3 : 0;
      const activa = produccionTotal > 0 || reservasTotal > 0;
      const tieneFractura = c.fracturaPorAnio.length > 0;

      const centroidePozos = centroidesPozos.get(c.clave);
      let ubicacion = null;
      if (centroidePozos) {
        ubicacion = { lat: centroidePozos.lat, lon: centroidePozos.lon, fuente: 'centroide_pozos', confianza: 'oficial' };
      } else if (ref && ref.ubicacionAprox) {
        ubicacion = {
          lat: ref.ubicacionAprox.lat,
          lon: ref.ubicacionAprox.lon,
          fuente: 'aproximada',
          confianza: ref.confianzaUbicacion || 'baja',
        };
      }

      return {
        cuenca: c.cuenca,
        clave: c.clave,
        provincias: ref ? ref.provincias : [],
        fuenteProvincias: ref ? ref.fuenteProvincias : 'sin_referencia',
        excluirDelMapa: !!(ref && ref.excluirDelMapa),
        ubicacion,
        activa,
        tieneFractura,
        produccionPorAnio: c.produccionPorAnio.sort((a, b) => a.anio.localeCompare(b.anio)),
        reservas: c.reservas,
        fracturaPorAnio: c.fracturaPorAnio.sort((a, b) => a.anio.localeCompare(b.anio)),
        sismosPorAnio: c.sismosPorAnio.sort((a, b) => a.anio.localeCompare(b.anio)),
      };
    })
    .sort((a, b) => a.cuenca.localeCompare(b.cuenca));

  const salida = {
    generado: new Date().toISOString(),
    nota_ubicacion:
      'La ubicacion de cada cuenca es aproximada salvo que confianza sea "oficial" (calculada promediando pozos georreferenciados reales de Neuquina/Golfo San Jorge/Austral). Para el resto no existe en la carpeta de origen ningun poligono ni punto real de la cuenca -> son coordenadas estimadas para poder ubicarlas en el mapa, no el limite oficial.',
    cuencas: salidaCuencas,
    aniosDisponibles: [...aniosSet].sort(),
  };

  fs.writeFileSync(path.join(DIR_SALIDA, 'hidrocarburos.json'), JSON.stringify(salida, null, 2));

  // copia el geojson de pozos y arma un geojson de sismos, ambos servidos aparte
  fs.copyFileSync(
    path.join(DIR_FUENTES, 'pozos_para_mapa_finalFinal.geojson'),
    path.join(DIR_SALIDA, 'hidrocarburos_pozos.geojson'),
  );

  const sismosDetalle = leerCSV('sismos_emsc_unificado.csv').filter((f) => num(f.anio) >= ANIO_MINIMO);
  const sismosGeojson = {
    type: 'FeatureCollection',
    features: sismosDetalle.map((f) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [num(f.lon), num(f.lat)] },
      properties: {
        eventid: f.eventid,
        fecha: f.fecha,
        hora: f.hora,
        profundidadKm: num(f.profundidad_km),
        magnitud: num(f.magnitud),
        tipoMagnitud: f.tipo_magnitud,
        agenciaMagnitud: f.agencia_magnitud,
        cuenca: cuencaCanonica(f.cuenca),
        candidatoInducido: f.candidato_inducido === 'True',
        anio: f.anio,
      },
    })),
  };
  fs.writeFileSync(path.join(DIR_SALIDA, 'hidrocarburos_sismos.geojson'), JSON.stringify(sismosGeojson));

  console.log(`Escrito ${path.join(DIR_SALIDA, 'hidrocarburos.json')}`);
  console.log(`Cuencas: ${salidaCuencas.length} | Anios: ${salida.aniosDisponibles.length} (desde ${salida.aniosDisponibles[0]}) | Sismos: ${sismosDetalle.length}`);
  console.log(`Filas descartadas por ser anteriores a ${ANIO_MINIMO}: ${filasDescartadasPorAnio}`);
  console.log('Activas (con produccion o reservas):', salidaCuencas.filter((c) => c.activa).map((c) => c.cuenca).join(', '));
  console.log('Con geometria oficial de pozos:', [...centroidesPozos.keys()].map((k) => cuencaCanonica(k)).join(', '));
  if (clavesSinReferencia.length) {
    console.log('\nATENCION - cuencas sin entrada en REFERENCIA (revisar normalizarCuenca.js):', clavesSinReferencia.join(', '));
  }
}

main();
