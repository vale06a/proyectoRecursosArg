// Convierte volumenes de hidrocarburos (agua inyectada en fractura,
// produccion diaria de petroleo/gas) en comparaciones cuantificables, mismo
// espiritu que compararArea.js (modulo Deforestacion): un numero grande en m3
// es dificil de imaginar, una piscina olimpica o un camion cisterna no.
//
// OJO: las referencias son aproximadas (fuentes generales, no una cifra
// puntual verificada una por una), igual que en compararArea.js -> conviene
// confirmarlas contra una fuente oficial antes de dejarlas en la version
// final de la presentacion. El detalle de cada una (y sus limitaciones) se
// muestra ademas en el icono "i" que acompaña a cada comparacion en el
// sidebar, no solo aca.

// Piscina reglamentaria FINA/World Aquatics para competencia: 50m x 25m x 2m.
const M3_POR_PISCINA_OLIMPICA = 2500;

// Semirremolque cisterna estandar para transporte de combustible en
// Argentina: hay equipos desde 1.500 hasta 25.000+ litros segun el camion
// (reparto vs. larga distancia) - se toma 30.000 litros (30 m3) como valor
// tipico de referencia, no una cifra logistica exacta.
const M3_POR_CAMION_CISTERNA = 30;

// Consumo residencial promedio de gas natural en Argentina: ~828 m3/año en
// AMBA (fuente: "Analisis de consumos residenciales de gas natural",
// argentina.gob.ar), equivalente a ~2,3 m3/dia. Varia mucho por region (region
// de clima frio extremo: ~3.414 m3/año, mas de 4 veces AMBA) y por estacion
// (mucho mas en invierno, por calefaccion) - se usa como referencia de
// escala, no como cifra exacta de consumo real en ningun lugar puntual.
const M3_POR_DIA_HOGAR_GAS = 2.3;

function formatearCantidad(cantidad) {
  const redondeada = cantidad >= 10 ? Math.round(cantidad) : Math.round(cantidad * 10) / 10;
  return { valor: redondeada, texto: redondeada.toLocaleString('es-AR') };
}

// Agua inyectada (m3) -> "≈ X piscinas olímpicas".
export function compararAgua(m3) {
  if (m3 == null || !Number.isFinite(m3) || m3 <= 0) return null;
  const { valor, texto } = formatearCantidad(m3 / M3_POR_PISCINA_OLIMPICA);
  if (valor === 1) return '≈ una piscina olímpica';
  if (valor === 0.5) return '≈ media piscina olímpica';
  return `≈ ${texto} piscinas olímpicas`;
}

// Produccion de petroleo (m3/dia, promedio del rango) -> camiones cisterna
// que harian falta para transportar ese volumen en un dia.
export function compararProducidoPetroleo(m3PorDia) {
  if (m3PorDia == null || !Number.isFinite(m3PorDia) || m3PorDia <= 0) return null;
  const { valor, texto } = formatearCantidad(m3PorDia / M3_POR_CAMION_CISTERNA);
  if (valor === 1) return '≈ un camión cisterna por día';
  return `≈ ${texto} camiones cisterna por día`;
}

// Produccion de gas (miles de m3/dia, promedio del rango) -> equivalente en
// hogares abastecidos por dia, TOMANDO como vara el consumo residencial
// promedio - no es una cifra de a donde va realmente el gas producido (gran
// parte se destina a generacion electrica, industria y exportacion, no solo
// a hogares).
export function compararProducidoGas(milesM3PorDia) {
  if (milesM3PorDia == null || !Number.isFinite(milesM3PorDia) || milesM3PorDia <= 0) return null;
  const m3PorDia = milesM3PorDia * 1000;
  const { valor, texto } = formatearCantidad(m3PorDia / M3_POR_DIA_HOGAR_GAS);
  if (valor === 1) return '≈ 1 hogar (consumo residencial promedio) por día';
  return `≈ ${texto} hogares (consumo residencial promedio) por día`;
}
