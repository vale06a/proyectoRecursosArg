// Validacion enfocada en "produccion por dia" (petroleoPromedioDiaM3 /
// gasPromedioDiaMilesM3): compara el CSV fuente contra hidrocarburos.json y
// contra el backend en vivo, sin reusar el mismo codigo que genera esos
// valores (para no validar el bug con el mismo bug).
// Uso: node scripts/validar_produccion_dia.js
const fs = require('fs');
const path = require('path');

const DIR_FUENTES = path.join(__dirname, '..', 'data', 'fuentes', 'hidrocarburos');
const JSON_PATH = path.join(__dirname, '..', 'data', 'hidrocarburos.json');
const BASE = 'http://localhost:3000/api';
const ANIO_MINIMO = 2009;

function fmt(n, d = 2) {
  if (n == null || Number.isNaN(n)) return '—';
  return Number(n).toLocaleString('es-AR', { maximumFractionDigits: d });
}

function leerCSV(nombre) {
  const texto = fs.readFileSync(path.join(DIR_FUENTES, nombre), 'utf8').replace(/^﻿/, '');
  const lineas = texto.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const encabezados = lineas[0].split(',').map((h) => h.trim());
  return lineas.slice(1).map((linea) => {
    const valores = linea.split(',');
    const fila = {};
    encabezados.forEach((h, i) => { fila[h] = (valores[i] ?? '').trim(); });
    return fila;
  });
}

// Misma normalizacion de clave que usa el build real, para poder cruzar cuenca a cuenca.
const { normalizarClave } = require('../src/utils/normalizarCuenca');

async function main() {
  const filasCrudas = leerCSV('produccion_anualgaspet_por_cuenca.csv');
  const json = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
  const cuencasJson = new Map(json.cuencas.map((c) => [c.clave, c]));

  let hallazgos = [];

  console.log('=== 1) Valores en blanco/no numericos en el CSV fuente que el build convierte silenciosamente en 0 ===');
  let blancos = 0;
  for (const f of filasCrudas) {
    if (Number(f.anio) < ANIO_MINIMO) continue;
    const petBlank = f.petroleo_promedio_dia_m3 === '' || Number.isNaN(Number(f.petroleo_promedio_dia_m3));
    const gasBlank = f.gas_promedio_dia_mm3 === '' || Number.isNaN(Number(f.gas_promedio_dia_mm3));
    if (petBlank || gasBlank) {
      blancos += 1;
      console.log(`  ${f.cuenca} ${f.anio}: petroleo="${f.petroleo_promedio_dia_m3}" gas="${f.gas_promedio_dia_mm3}" -> se guarda como 0, no como "sin dato"`);
    }
  }
  if (blancos === 0) console.log('  Ninguna fila en blanco: todo lo que se ve como 0 es 0 real del CSV, no un vacio disfrazado.');
  else hallazgos.push(`${blancos} fila(s) del CSV de produccion tienen el campo vacio y el build las convierte en 0 (posible dato faltante disfrazado de "produccion cero")`);

  console.log('\n=== 2) Redondeo build (2 decimales): diferencia entre CSV crudo y JSON generado ===');
  let diffMax = 0;
  for (const f of filasCrudas) {
    if (Number(f.anio) < ANIO_MINIMO) continue;
    const clave = normalizarClave(f.cuenca);
    const c = cuencasJson.get(clave);
    if (!c) { hallazgos.push(`Cuenca "${f.cuenca}" (${clave}) del CSV no aparece en el JSON generado`); continue; }
    const fila = c.produccionPorAnio.find((p) => p.anio === f.anio);
    if (!fila) { hallazgos.push(`${clave} ${f.anio}: fila del CSV no aparece en produccionPorAnio del JSON`); continue; }
    const dPet = Math.abs(fila.petroleoPromedioDiaM3 - Number(f.petroleo_promedio_dia_m3 || 0));
    const dGas = Math.abs(fila.gasPromedioDiaMilesM3 - Number(f.gas_promedio_dia_mm3 || 0));
    diffMax = Math.max(diffMax, dPet, dGas);
    if (dPet > 0.01 || dGas > 0.01) {
      hallazgos.push(`${clave} ${f.anio}: JSON (pet=${fila.petroleoPromedioDiaM3}, gas=${fila.gasPromedioDiaMilesM3}) no coincide con CSV (pet=${f.petroleo_promedio_dia_m3}, gas=${f.gas_promedio_dia_mm3})`);
    }
  }
  console.log(`  Diferencia maxima observada CSV vs JSON: ${fmt(diffMax, 4)} (esperado <=0.01 por redondeo a 2 decimales) — ${diffMax <= 0.01 ? 'OK' : '¡DIFERENCIA REAL, NO SOLO REDONDEO!'}`);

  console.log('\n=== 3) Valores negativos de produccion (no deberian existir) ===');
  let negativos = 0;
  for (const c of json.cuencas) {
    for (const p of c.produccionPorAnio) {
      if (p.petroleoPromedioDiaM3 < 0 || p.gasPromedioDiaMilesM3 < 0) {
        negativos += 1;
        console.log(`  ${c.clave} ${p.anio}: petroleo=${p.petroleoPromedioDiaM3} gas=${p.gasPromedioDiaMilesM3}`);
      }
    }
  }
  if (negativos === 0) console.log('  Ninguna produccion negativa. OK.');
  else hallazgos.push(`${negativos} valor(es) de produccion diaria negativos`);

  console.log('\n=== 4) var_petroleo_%/var_gas_% del CSV vs. recalculo independiente año a año (misma cuenca) ===');
  let mismatches = 0;
  let comparadas = 0;
  const porCuenca = new Map();
  for (const f of filasCrudas) {
    if (Number(f.anio) < ANIO_MINIMO) continue;
    const clave = normalizarClave(f.cuenca);
    if (!porCuenca.has(clave)) porCuenca.set(clave, []);
    porCuenca.get(clave).push(f);
  }
  for (const [clave, filas] of porCuenca) {
    filas.sort((a, b) => a.anio.localeCompare(b.anio));
    for (let i = 1; i < filas.length; i++) {
      const anterior = filas[i - 1];
      const actual = filas[i];
      // Solo tiene sentido comparar años consecutivos (sin saltos, ya que
      // var_% del CSV se calcula presumiblemente año vs año inmediato anterior).
      if (Number(actual.anio) - Number(anterior.anio) !== 1) continue;
      const petAnt = Number(anterior.petroleo_promedio_dia_m3 || 0);
      const petAct = Number(actual.petroleo_promedio_dia_m3 || 0);
      const gasAnt = Number(anterior.gas_promedio_dia_mm3 || 0);
      const gasAct = Number(actual.gas_promedio_dia_mm3 || 0);
      const varPetCalc = petAnt !== 0 ? ((petAct - petAnt) / petAnt) * 100 : null;
      const varGasCalc = gasAnt !== 0 ? ((gasAct - gasAnt) / gasAnt) * 100 : null;
      const varPetCsv = actual['var_petroleo_%'] === '' ? null : Number(actual['var_petroleo_%']);
      const varGasCsv = actual['var_gas_%'] === '' ? null : Number(actual['var_gas_%']);
      if (varPetCalc != null && varPetCsv != null) {
        comparadas += 1;
        if (Math.abs(varPetCalc - varPetCsv) > 1) {
          mismatches += 1;
          console.log(`  ${clave} ${actual.anio} petroleo: CSV dice ${fmt(varPetCsv, 1)}% pero (act-ant)/ant da ${fmt(varPetCalc, 1)}%`);
        }
      }
      if (varGasCalc != null && varGasCsv != null) {
        comparadas += 1;
        if (Math.abs(varGasCalc - varGasCsv) > 1) {
          mismatches += 1;
          console.log(`  ${clave} ${actual.anio} gas: CSV dice ${fmt(varGasCsv, 1)}% pero (act-ant)/ant da ${fmt(varGasCalc, 1)}%`);
        }
      }
    }
  }
  console.log(`  ${comparadas} comparaciones año-a-año, ${mismatches} con diferencia > 1 punto porcentual`);
  if (mismatches > 0) hallazgos.push(`${mismatches} valor(es) de var_% del CSV no coinciden con (actual-anterior)/anterior recalculado de forma independiente — revisar si el CSV usa otra base de calculo`);

  console.log('\n=== 5) Backend en vivo: /rango de una cuenca devuelve exactamente los mismos numeros que el JSON ===');
  try {
    const muestra = json.cuencas.find((c) => c.activa && c.produccionPorAnio.length > 0);
    if (muestra) {
      const anioA = muestra.produccionPorAnio[0].anio;
      const anioB = muestra.produccionPorAnio[muestra.produccionPorAnio.length - 1].anio;
      const res = await fetch(`${BASE}/hidrocarburos/rango?cuenca=${encodeURIComponent(muestra.clave)}&anioA=${anioA}&anioB=${anioB}`);
      const d = await res.json();
      let diferenciasBackend = 0;
      for (const p of muestra.produccionPorAnio) {
        const enBackend = d.producidoPorAnio.find((x) => x.anio === p.anio);
        if (!enBackend || enBackend.petroleoPromedioDiaM3 !== p.petroleoPromedioDiaM3 || enBackend.gasPromedioDiaMilesM3 !== p.gasPromedioDiaMilesM3) {
          diferenciasBackend += 1;
          console.log(`  ${muestra.clave} ${p.anio}: JSON (pet=${p.petroleoPromedioDiaM3}, gas=${p.gasPromedioDiaMilesM3}) vs backend (pet=${enBackend?.petroleoPromedioDiaM3}, gas=${enBackend?.gasPromedioDiaMilesM3})`);
        }
      }
      console.log(`  Cuenca de muestra: ${muestra.clave} — ${diferenciasBackend === 0 ? 'backend coincide con el JSON, OK' : `${diferenciasBackend} diferencia(s)`}`);
      if (diferenciasBackend > 0) hallazgos.push(`El backend en vivo devuelve valores de produccion distintos al hidrocarburos.json para ${muestra.clave}`);
    } else {
      console.log('  No se encontro ninguna cuenca activa con datos de produccion para probar.');
    }
  } catch (err) {
    console.log(`  No se pudo consultar el backend (¿esta corriendo en localhost:3000?): ${err.message}`);
  }

  console.log('\n=== 6) Continuidad de años en produccionPorAnio, cuencas activas (2009-último año disponible) ===');
  const todosLosAnios = json.aniosDisponibles;
  for (const c of json.cuencas.filter((c) => c.activa)) {
    const aniosCuenca = new Set(c.produccionPorAnio.map((p) => p.anio));
    const faltantes = todosLosAnios.filter((a) => !aniosCuenca.has(a));
    if (faltantes.length > 0) {
      console.log(`  ${c.clave.padEnd(18)} faltan: ${faltantes.join(', ')}`);
      hallazgos.push(`${c.clave} no tiene fila de produccion para: ${faltantes.join(', ')}`);
    }
  }
  console.log('  (sin salida = todas las cuencas activas tienen los ' + todosLosAnios.length + ' años completos)');

  console.log('\n\n========== RESUMEN ==========');
  if (hallazgos.length === 0) {
    console.log('Sin hallazgos: los valores de producción por día coinciden entre CSV fuente, JSON generado y backend en vivo.');
  } else {
    console.log(`${hallazgos.length} hallazgo(s):`);
    hallazgos.forEach((h, i) => console.log(`  ${i + 1}. ${h}`));
  }
}

main().catch((err) => {
  console.error('ERROR en validacion:', err);
  process.exit(1);
});
