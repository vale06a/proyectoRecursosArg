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

// "candidato a inducido" en sismos_emsc_unificado.csv viene marcado SOLO por
// profundidad (3-15km de profundidad = candidato; sismos de subduccion a
// 100-600km quedan afuera), sin chequear la distancia real a ningun pozo de
// fractura. Validado con Valentina (17/10): midiendo esa distancia, el 21%
// de los "candidatos" quedaban a mas de 50km del pozo mas cercano de su
// cuenca (hasta 278km en Austral) - fisicamente imposible de atribuir al
// fracking. La literatura sobre sismicidad inducida ubica la gran mayoria de
// los casos a pocos km del pozo, y el caso documentado mas extremo (fallas
// conectadas que propagan presion a distancia, un hallazgo excepcional, no
// lo tipico) llega a "decenas de km", citado como maximo ~50km (ver
// Clarke et al. 2019, Newcastle University / Seismological Research
// Letters). Por eso se suma este segundo filtro: "candidato a inducido" para
// el mapa y las estadisticas de la app exige AMBAS cosas (profundidad Y
// estar a <=50km de un pozo real de su cuenca), no solo la primera.
const UMBRAL_DISTANCIA_INDUCIDO_KM = 50;

// Distancia entre dos puntos geograficos (formula de Haversine), en km.
function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (g) => (g * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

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

// Lista de pozos (lat/lon) por cuenca, para calcular -mas abajo- la
// distancia de cada sismo al pozo real mas cercano (no solo al centroide:
// una cuenca puede tener pozos dispersos en un radio grande, asi que el
// centroide no sirve para decidir "que tan lejos" esta un sismo puntual).
function calcularPozosPorCuenca() {
  const ruta = path.join(DIR_FUENTES, 'pozos_para_mapa_finalFinal.geojson');
  const geojson = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  const porCuenca = new Map(); // clave -> [{ lat, lon }]

  for (const feature of geojson.features) {
    if (!feature.geometry || feature.geometry.type !== 'Point') continue;
    const props = feature.properties || {};
    const clave = normalizarClave(props.cuenca);
    const [lon, lat] = feature.geometry.coordinates;
    if (!porCuenca.has(clave)) porCuenca.set(clave, []);
    porCuenca.get(clave).push({ lat, lon });
  }
  return porCuenca;
}

// Distancia (km) de un punto al pozo mas cercano de su misma cuenca, o null
// si esa cuenca no tiene ningun pozo georreferenciado (Cuyana/Noroeste/etc,
// que no tienen fractura real -> no hay con que comparar).
function distanciaAlPozoMasCercano(lat, lon, clave, pozosPorCuenca) {
  const pozos = pozosPorCuenca.get(clave);
  if (!pozos || pozos.length === 0) return null;
  let minimo = Infinity;
  for (const p of pozos) {
    const d = haversineKm(lat, lon, p.lat, p.lon);
    if (d < minimo) minimo = d;
  }
  return redondear(minimo, 1);
}

function main() {
  const produccion = leerCSV('produccion_anualgaspet_por_cuenca.csv');
  const reservas = leerCSV('reservas_por_cuenca.csv');
  const fractura = leerCSV('fractura_por_cuenca_anio.csv');
  const centroidesPozos = calcularCentroidesDesdePozos();
  const pozosPorCuenca = calcularPozosPorCuenca();

  // sismos_por_cuenca_anio_corregido.csv (agregado por cuenca/año) ya no se
  // lee aca: se verifico que es exactamente la agregacion directa de
  // sismos_emsc_unificado.csv (0 diferencias en los 27 pares cuenca/año), asi
  // que se recalcula una sola vez a partir del detalle, con el filtro de
  // distancia aplicado -> el mapa (sismosGeojson, mas abajo) y estas
  // estadisticas por año quedan siempre consistentes entre si, en vez de
  // depender de mantener sincronizados dos archivos.
  let filasDescartadasPorDistancia = 0;
  const sismosCrudos = leerCSV('sismos_emsc_unificado.csv');
  const sismosDetalle = sismosCrudos
    .filter((f) => num(f.anio) >= ANIO_MINIMO)
    .map((f) => {
      const clave = normalizarClave(f.cuenca);
      const distanciaPozoMasCercanoKm = distanciaAlPozoMasCercano(num(f.lat), num(f.lon), clave, pozosPorCuenca);
      const candidatoInducidoProfundidad = f.candidato_inducido === 'True';
      const candidatoInducido =
        candidatoInducidoProfundidad &&
        distanciaPozoMasCercanoKm !== null &&
        distanciaPozoMasCercanoKm <= UMBRAL_DISTANCIA_INDUCIDO_KM;
      if (candidatoInducidoProfundidad && !candidatoInducido) filasDescartadasPorDistancia += 1;
      return { ...f, clave, distanciaPozoMasCercanoKm, candidatoInducidoProfundidad, candidatoInducido };
    });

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

  filasDescartadasPorAnio += sismosCrudos.filter((f) => num(f.anio) < ANIO_MINIMO).length;

  const sismosPorCuencaAnio = new Map(); // "clave|anio" -> acumulador
  for (const s of sismosDetalle) {
    const k = `${s.clave}|${s.anio}`;
    if (!sismosPorCuencaAnio.has(k)) {
      sismosPorCuencaAnio.set(k, { clave: s.clave, anio: s.anio, total: 0, candidatos: 0, magnitudes: [] });
    }
    const acc = sismosPorCuencaAnio.get(k);
    acc.total += 1;
    if (s.candidatoInducido) acc.candidatos += 1;
    acc.magnitudes.push(num(s.magnitud));
  }
  for (const { clave, anio, total, candidatos, magnitudes } of sismosPorCuencaAnio.values()) {
    const c = obtenerCuenca(clave); // clave ya normalizada: normalizarClave()/cuencaCanonica() son idempotentes sobre ella
    aniosSet.add(anio);
    c.sismosPorAnio.push({
      anio,
      sismosTotal: total,
      sismosCandidatoInducido: candidatos,
      magnitudMaxima: redondear(Math.max(...magnitudes), 1),
      magnitudPromedio: redondear(magnitudes.reduce((a, b) => a + b, 0) / magnitudes.length, 2),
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

  // Pozos: en vez de copiar el archivo fuente tal cual, se valida cada
  // coordenada contra el bounding box real de Argentina y se corrige
  // automaticamente si lon/lat estan transpuestos -> se detecto asi un caso
  // real (SIGLA PBE.Nq.M-1063(d), yacimiento EL MANGRULLO, Neuquina) con
  // longitud y latitud invertidas en el archivo fuente
  // (pozos_para_mapa_finalFinal.geojson): quedaba a miles de km de los demas
  // pozos de ese mismo yacimiento, en el extremo sur del mapa en vez de en
  // Neuquen, como reporto Valentina. El chequeo es generico (no hardcodea
  // esa SIGLA) para que si el archivo fuente se regenera y el error se
  // repite (u ocurre en otro pozo), se corrija solo en vez de volver a colar
  // un punto mal ubicado en el mapa.
  const BBOX_ARGENTINA = { lonMin: -73.6, lonMax: -53.5, latMin: -55.2, latMax: -21.7 };
  const dentroDeArgentina = (lon, lat) =>
    lon >= BBOX_ARGENTINA.lonMin && lon <= BBOX_ARGENTINA.lonMax && lat >= BBOX_ARGENTINA.latMin && lat <= BBOX_ARGENTINA.latMax;

  const pozosFuente = JSON.parse(
    fs.readFileSync(path.join(DIR_FUENTES, 'pozos_para_mapa_finalFinal.geojson'), 'utf8'),
  );
  let pozosCorregidos = 0;
  for (const f of pozosFuente.features) {
    const [lon, lat] = f.geometry.coordinates;
    if (!dentroDeArgentina(lon, lat) && dentroDeArgentina(lat, lon)) {
      f.geometry.coordinates = [lat, lon];
      pozosCorregidos++;
      console.log(`Pozo con lon/lat transpuestos, corregido: ${f.properties?.SIGLA || '(sin SIGLA)'} (${f.properties?.yacimiento || ''})`);
    }
  }
  if (pozosCorregidos === 0) {
    console.log('Pozos: 0 coordenadas transpuestas detectadas.');
  }
  fs.writeFileSync(path.join(DIR_SALIDA, 'hidrocarburos_pozos.geojson'), JSON.stringify(pozosFuente));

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
        candidatoInducido: f.candidatoInducido,
        candidatoInducidoProfundidad: f.candidatoInducidoProfundidad,
        distanciaPozoMasCercanoKm: f.distanciaPozoMasCercanoKm,
        anio: f.anio,
      },
    })),
  };
  fs.writeFileSync(path.join(DIR_SALIDA, 'hidrocarburos_sismos.geojson'), JSON.stringify(sismosGeojson));

  console.log(`Escrito ${path.join(DIR_SALIDA, 'hidrocarburos.json')}`);
  console.log(`Cuencas: ${salidaCuencas.length} | Anios: ${salida.aniosDisponibles.length} (desde ${salida.aniosDisponibles[0]}) | Sismos: ${sismosDetalle.length}`);
  console.log(`Filas descartadas por ser anteriores a ${ANIO_MINIMO}: ${filasDescartadasPorAnio}`);
  console.log(
    `Sismos que pasaban el filtro de profundidad pero quedaron afuera de "candidato a inducido" por estar a mas de ${UMBRAL_DISTANCIA_INDUCIDO_KM}km de cualquier pozo: ${filasDescartadasPorDistancia}`,
  );
  console.log('Activas (con produccion o reservas):', salidaCuencas.filter((c) => c.activa).map((c) => c.cuenca).join(', '));
  console.log('Con geometria oficial de pozos:', [...centroidesPozos.keys()].map((k) => cuencaCanonica(k)).join(', '));
  if (clavesSinReferencia.length) {
    console.log('\nATENCION - cuencas sin entrada en REFERENCIA (revisar normalizarCuenca.js):', clavesSinReferencia.join(', '));
  }
}

main();
