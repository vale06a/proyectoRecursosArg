// Script de validacion del modulo Hidrocarburos: corre contra el backend
// real (localhost:3000) y el hidrocarburos.json generado, sin tocar nada.
// Node 18+ (fetch global).
const fs = require('fs');

const BASE = 'http://localhost:3000/api';
const DATA_PATH = process.argv[2] || './hidrocarburos.json';

function fmt(n, d = 2) {
  if (n == null || Number.isNaN(n)) return '—';
  return Number(n).toLocaleString('es-AR', { maximumFractionDigits: d });
}

async function main() {
  const datos = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
  const cuencas = datos.cuencas;
  const activas = cuencas.filter((c) => c.activa);
  const enCero = cuencas.filter((c) => !c.activa);

  let hallazgos = [];

  console.log('=== 1) Reservas: comprobadas+probables+posibles vs total_*_Mm3 del CSV ===');
  for (const c of activas) {
    if (!c.reservas) continue;
    const r = c.reservas;
    const sumaPet = r.comprobadasPetMm3 + r.probablesPetMm3 + r.posiblesPetMm3;
    const sumaGas = r.comprobadasGasMMm3 + r.probablesGasMMm3 + r.posiblesGasMMm3;
    const diffPet = Math.abs(sumaPet - (r.totalPetMm3 ?? sumaPet));
    const diffGas = Math.abs(sumaGas - (r.totalGasMMm3 ?? sumaGas));
    const okPet = r.totalPetMm3 == null || diffPet < 0.5;
    const okGas = r.totalGasMMm3 == null || diffGas < 0.5;
    console.log(
      `  ${c.clave.padEnd(18)} pet: suma=${fmt(sumaPet)} total_csv=${fmt(r.totalPetMm3)} ${okPet ? 'OK' : '¡DIFERENCIA!'} | gas: suma=${fmt(
        sumaGas,
      )} total_csv=${fmt(r.totalGasMMm3)} ${okGas ? 'OK' : '¡DIFERENCIA!'}`,
    );
    if (!okPet || !okGas) hallazgos.push(`Reservas ${c.clave}: la suma de niveles no coincide con el total del CSV`);
  }

  console.log('\n=== 2) Continuidad de años 2009-2026 en produccionPorAnio (cuencas activas) ===');
  const todosLosAnios = datos.aniosDisponibles;
  for (const c of activas) {
    const aniosCuenca = new Set(c.produccionPorAnio.map((p) => p.anio));
    const faltantes = todosLosAnios.filter((a) => !aniosCuenca.has(a));
    console.log(`  ${c.clave.padEnd(18)} ${c.produccionPorAnio.length}/${todosLosAnios.length} años` + (faltantes.length ? ` — faltan: ${faltantes.join(', ')}` : ' — completo'));
  }

  console.log('\n=== 3) /rango respeta anioA-anioB (sin fuga de años fuera de rango) ===');
  for (const clave of ['NEUQUINA', 'AUSTRAL', 'CUYANA']) {
    const anioA = '2015';
    const anioB = '2018';
    const res = await fetch(`${BASE}/hidrocarburos/rango?cuenca=${encodeURIComponent(clave)}&anioA=${anioA}&anioB=${anioB}`);
    const d = await res.json();
    const fueraDeRango = (d.producidoPorAnio || []).filter((p) => p.anio < anioA || p.anio > anioB);
    const fueraDeRangoSismos = (d.sismos?.porAnio || []).filter((p) => p.anio < anioA || p.anio > anioB);
    const ok = fueraDeRango.length === 0 && fueraDeRangoSismos.length === 0;
    console.log(`  ${clave.padEnd(18)} rango pedido ${anioA}-${anioB}: produccion ${d.producidoPorAnio.length} filas, sismos ${d.sismos?.porAnio?.length ?? 0} filas — ${ok ? 'OK, sin fuga' : '¡FUGA DE DATOS FUERA DE RANGO!'}`);
    if (!ok) hallazgos.push(`/rango de ${clave} devuelve años fuera de ${anioA}-${anioB}`);
  }

  console.log('\n=== 4) Agregación nacional ("Todas"): suma manual vs por-cuenca ===');
  const anioA = '2009';
  const anioB = '2026';
  const detalles = [];
  for (const c of activas) {
    const res = await fetch(`${BASE}/hidrocarburos/rango?cuenca=${encodeURIComponent(c.clave)}&anioA=${anioA}&anioB=${anioB}`);
    detalles.push(await res.json());
  }
  const sumaReservasPet = detalles.reduce((acc, d) => acc + (d.reservas?.comprobadasPetMm3 || 0), 0);
  const sumaReservasGas = detalles.reduce((acc, d) => acc + (d.reservas?.comprobadasGasMMm3 || 0), 0);
  console.log(`  Reservas comprobadas nacional: petroleo=${fmt(sumaReservasPet)} miles m3 | gas=${fmt(sumaReservasGas)} MMm3`);

  // serie nacional por anio (misma logica que agregarTotalNacional del frontend)
  const porAnio = new Map();
  detalles.forEach((d) => {
    (d.producidoPorAnio || []).forEach((p) => {
      const acc = porAnio.get(p.anio) || { anio: p.anio, pet: 0, gas: 0 };
      acc.pet += p.petroleoPromedioDiaM3 || 0;
      acc.gas += p.gasPromedioDiaMilesM3 || 0;
      porAnio.set(p.anio, acc);
    });
  });
  const serieNacional = [...porAnio.values()].sort((a, b) => a.anio.localeCompare(b.anio));
  const ultimo = serieNacional[serieNacional.length - 1];
  const anterior = serieNacional[serieNacional.length - 2];
  console.log(`  Producción nacional último año (${ultimo.anio}): petroleo=${fmt(ultimo.pet)} m3/dia | gas=${fmt(ultimo.gas)} miles m3/dia`);
  if (anterior) {
    const varPet = ((ultimo.pet - anterior.pet) / anterior.pet) * 100;
    const varGas = ((ultimo.gas - anterior.gas) / anterior.gas) * 100;
    console.log(`  Variación ${anterior.anio}->${ultimo.anio}: petroleo ${fmt(varPet, 1)}% | gas ${fmt(varGas, 1)}%`);
  }
  // sanity: suma de reservas nacional no puede ser menor que la de cualquier cuenca individual
  const maxReservaIndividual = Math.max(...detalles.map((d) => d.reservas?.comprobadasPetMm3 || 0));
  const aggOk = sumaReservasPet >= maxReservaIndividual - 0.01;
  console.log(`  Chequeo sanity (suma nacional >= mayor cuenca individual): ${aggOk ? 'OK' : '¡FALLA!'}`);
  if (!aggOk) hallazgos.push('Suma nacional de reservas es menor que una cuenca individual — bug de agregación');

  console.log('\n=== 5) Orden de magnitud de "Perdura hasta" (formula independiente) ===');
  function calcularPerduraIndependiente(reservas, velocidadDiariaM3, esPetroleo) {
    const velocidadDiaM3 = esPetroleo ? velocidadDiariaM3 : velocidadDiariaM3 * 1000;
    const produccionAnualM3 = velocidadDiaM3 * 365;
    if (!produccionAnualM3) return null;
    const comprobadas = esPetroleo ? reservas.comprobadasPetMm3 : reservas.comprobadasGasMMm3;
    const factor = esPetroleo ? 1000 : 1_000_000;
    return (comprobadas * factor) / produccionAnualM3; // años restantes
  }
  for (const d of detalles) {
    if (!d.velocidadActual || !d.reservas) {
      console.log(`  ${d.clave.padEnd(18)} sin velocidadActual o reservas, se omite`);
      continue;
    }
    const aniosPet = calcularPerduraIndependiente(d.reservas, d.velocidadActual.petroleoPromedioDiaM3, true);
    const aniosGas = calcularPerduraIndependiente(d.reservas, d.velocidadActual.gasPromedioDiaMilesM3, false);
    const razonable = (x) => x != null && x > -1 && x < 500; // entre "ya se agoto" y 500 anios, umbral generoso
    console.log(
      `  ${d.clave.padEnd(18)} petroleo: ${fmt(aniosPet, 1)} años restantes ${razonable(aniosPet) ? '(razonable)' : '¡SOSPECHOSO!'} | gas: ${fmt(aniosGas, 1)} años restantes ${razonable(aniosGas) ? '(razonable)' : '¡SOSPECHOSO!'}`,
    );
    if (!razonable(aniosPet) || !razonable(aniosGas)) {
      hallazgos.push(`Perdura hasta de ${d.clave} da un valor fuera de rango razonable (posible error de unidades)`);
    }
  }

  console.log('\n=== 6) Sismos: candidatoInducido en resumen por-cuenca vs geojson detallado ===');
  const geoRes = await fetch(`${BASE}/hidrocarburos/sismos.geojson`);
  const geo = await geoRes.json();
  const candidatosPorCuencaGeo = new Map();
  geo.features.forEach((f) => {
    if (!f.properties?.candidatoInducido) return;
    const clave = (f.properties.cuenca || '').toUpperCase();
    candidatosPorCuencaGeo.set(clave, (candidatosPorCuencaGeo.get(clave) || 0) + 1);
  });
  for (const c of activas.filter((c) => c.tieneFractura)) {
    const sumaAnual = c.sismosPorAnio.reduce((acc, s) => acc + s.sismosCandidatoInducido, 0);
    const enGeojson = candidatosPorCuencaGeo.get(c.clave) || 0;
    const ok = sumaAnual === enGeojson;
    console.log(`  ${c.clave.padEnd(18)} suma anual (csv agregado)=${sumaAnual} | geojson individual=${enGeojson} — ${ok ? 'OK' : '¡NO COINCIDE!'}`);
    if (!ok) hallazgos.push(`Sismos candidatoInducido de ${c.clave}: csv agregado (${sumaAnual}) != geojson (${enGeojson})`);
  }

  console.log('\n=== 7) Activas/en cero: produccion o reservas realmente > 0 / == 0 ===');
  for (const c of activas) {
    const prodTotal = c.produccionPorAnio.reduce((acc, p) => acc + p.petroleoPromedioDiaM3 + p.gasPromedioDiaMilesM3, 0);
    const resTotal = c.reservas ? c.reservas.totalPetMm3 + c.reservas.totalGasMMm3 : 0;
    const ok = prodTotal > 0 || resTotal > 0;
    if (!ok) {
      console.log(`  ${c.clave.padEnd(18)} MARCADA ACTIVA pero produccion=0 y reservas=0 — ¡INCONSISTENTE!`);
      hallazgos.push(`${c.clave} esta marcada activa pero no tiene produccion ni reservas`);
    }
  }
  for (const c of enCero) {
    const prodTotal = c.produccionPorAnio.reduce((acc, p) => acc + p.petroleoPromedioDiaM3 + p.gasPromedioDiaMilesM3, 0);
    const resTotal = c.reservas ? c.reservas.totalPetMm3 + c.reservas.totalGasMMm3 : 0;
    if (prodTotal > 0 || resTotal > 0) {
      console.log(`  ${c.clave.padEnd(18)} MARCADA EN CERO pero produccion=${fmt(prodTotal)} reservas=${fmt(resTotal)} — ¡INCONSISTENTE!`);
      hallazgos.push(`${c.clave} esta marcada "en cero" pero tiene datos de produccion o reservas`);
    }
  }
  console.log(`  Cuencas activas: ${activas.length} | en cero: ${enCero.length} — ${hallazgos.some((h) => h.includes('MARCADA') || h.includes('marcada')) ? 'ver arriba' : 'todas consistentes'}`);

  console.log('\n\n========== RESUMEN ==========');
  if (hallazgos.length === 0) {
    console.log('Sin hallazgos: todos los chequeos pasaron.');
  } else {
    console.log(`${hallazgos.length} hallazgo(s):`);
    hallazgos.forEach((h, i) => console.log(`  ${i + 1}. ${h}`));
  }
}

main().catch((err) => {
  console.error('ERROR en validacion:', err);
  process.exit(1);
});
