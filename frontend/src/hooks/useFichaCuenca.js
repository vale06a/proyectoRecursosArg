import { useState } from 'react';
import { compararAgua, compararProducidoPetroleo, compararProducidoGas } from '../utils/compararVolumen';

// Escenarios de velocidad para la proyeccion "perdura hasta": factor sobre
// la velocidad ACTUAL (ultimo año disponible) -> "actual + 16%"/"actual - 15%"
// son hipotesis de suba/baja pedidas por Valentina, no una proyeccion
// estadistica de hacia donde va la produccion. Vive aca (y no en
// HidrocarburosSidebar.jsx) porque el hook necesita el factor numerico de
// cada opcion para calcular; el componente reimporta esta misma lista para
// armar las opciones del desplegable, sin duplicarla.
//
// Hubo una version anterior de "actual - 40%" calculada en vivo a partir de
// la variacion real de produccion desde 2015 (la cuenca a cuenca daba
// numeros muy dispares, de +175% en Neuquina a -69% en Noroeste, y no se
// entendia de un vistazo que el numero salia de 2015 en vez de ser otra
// hipotesis mas como las demas) -> Valentina pidio sacarla y dejar en cambio
// un porcentaje fijo razonable, "actual - 40%", mismo criterio que el resto
// de la lista.
export const VELOCIDAD_OPCIONES = [
  { clave: 'actualMenos40', etiqueta: 'actual - 40%', factor: 0.6 },
  { clave: 'actualMenos20', etiqueta: 'actual - 20%', factor: 0.8 },
  { clave: 'actualMenos15', etiqueta: 'actual - 15%', factor: 0.85 },
  { clave: 'actual', etiqueta: 'actual', factor: 1 },
  { clave: 'actualMas16', etiqueta: 'actual + 16%', factor: 1.16 },
  { clave: 'actualMas20', etiqueta: 'actual + 20%', factor: 1.2 },
];

// Proyeccion "perdura hasta": reservas / velocidad anual, en los 4 niveles
// de reserva (comprobadas / +probables / +posibles / comprobadas x2+probables).
// Unidades: petroleo en Mm3 (miles de m3), gas en MMm3 (millones de m3) para
// reservas; velocidad diaria ya llega en m3/dia (petroleo) o miles de m3/dia
// (gas, se convierte a m3/dia aca). Mismo criterio que proyectarPerdura en
// backend/src/routes/hidrocarburos.js (ver validacion de unidades ahi), pero
// esta version recalcula en el frontend porque usa la velocidad elegida en
// el desplegable "a velocidad ...", no siempre la ultima disponible.
function calcularPerdura(reservas, velocidadDiaria, anioBase, esPetroleo) {
  if (!reservas || !velocidadDiaria) return null;
  const velocidadDiaM3 = esPetroleo ? velocidadDiaria : velocidadDiaria * 1000; // gas: miles m3/dia -> m3/dia
  const produccionAnualM3 = velocidadDiaM3 * 365;
  if (!produccionAnualM3) return null;
  const comprobadas = esPetroleo ? reservas.comprobadasPetMm3 : reservas.comprobadasGasMMm3;
  const probables = esPetroleo ? reservas.probablesPetMm3 : reservas.probablesGasMMm3;
  const posibles = esPetroleo ? reservas.posiblesPetMm3 : reservas.posiblesGasMMm3;
  const factorUnidad = esPetroleo ? 1000 : 1_000_000; // Mm3->m3 (petroleo) o MMm3->m3 (gas)
  const proyectar = (reservaSinConvertir) => {
    const aniosRestantes = (reservaSinConvertir * factorUnidad) / produccionAnualM3;
    return { aniosRestantes: Math.round(aniosRestantes * 10) / 10, anio: Number(anioBase) + Math.round(aniosRestantes) };
  };
  return {
    comprobadas: proyectar(comprobadas),
    comprobadasProbables: proyectar(comprobadas + probables),
    conRecursos: proyectar(comprobadas + probables + posibles),
    comprobadasX2MasProbables: proyectar(comprobadas * 2 + probables),
  };
}

// Separa el calculo (promedios, variaciones porcentuales, proyeccion
// "perdura hasta", filtrado de sismos candidatos a inducidos por año) de la
// parte visual de FichaCuenca en HidrocarburosSidebar.jsx, que antes tenia
// todo esto mezclado directo en el cuerpo del componente (ver 3 de la
// revision general). Devuelve ya calculado todo lo que el render necesita,
// mas el estado (y sus setters) de los 2 desplegables de "Perdura hasta",
// que siguen viviendo aca porque alimentan directamente la proyeccion.
export default function useFichaCuenca(datos, recurso) {
  const {
    clave,
    cuenca,
    provincias,
    fuenteProvincias,
    tieneFractura,
    rango,
    producidoPorAnio,
    velocidadActual,
    reservas,
    aguaInyectada,
    sismos,
  } = datos;

  const [reservaBase, setReservaBase] = useState('comprobadas');
  const [velocidadBase, setVelocidadBase] = useState('actual');

  const esPetroleo = recurso === 'petroleo';
  const etiquetaRecurso = esPetroleo ? 'Petróleo' : 'Gas';
  const campoProducido = esPetroleo ? 'petroleoPromedioDiaM3' : 'gasPromedioDiaMilesM3';
  const unidadProducido = esPetroleo ? 'm³' : 'miles m³';
  const unidadVelocidad = esPetroleo ? 'm³/día' : 'miles m³/día';

  const promedioProducido = (campo) => {
    if (!producidoPorAnio?.length) return null;
    const suma = producidoPorAnio.reduce((acc, p) => acc + (p[campo] || 0), 0);
    return suma / producidoPorAnio.length;
  };
  const promedioRecursoActual = promedioProducido(campoProducido);
  const primerAnioValor = producidoPorAnio?.[0]?.[campoProducido];
  const ultimoAnioValor = producidoPorAnio?.[producidoPorAnio.length - 1]?.[campoProducido];
  const variacionPeriodo =
    primerAnioValor && ultimoAnioValor ? ((ultimoAnioValor - primerAnioValor) / primerAnioValor) * 100 : null;

  // Comparaciones cuantificables (pedido de Valentina, mismo espiritu que
  // compararArea.js en el sidebar de Deforestacion): "Producido" ya muestra
  // el promedio diario del rango (promedioRecursoActual), en la unidad que
  // corresponda segun el recurso -> se compara ESE valor, no un acumulado.
  const comparacionProducido = esPetroleo
    ? compararProducidoPetroleo(promedioRecursoActual)
    : compararProducidoGas(promedioRecursoActual);

  // "Agua inyectada" si muestra un acumulado del rango (aguaInyectada.totalM3),
  // asi que la comparacion se hace directo sobre ese total.
  const comparacionAgua = compararAgua(aguaInyectada?.totalM3);

  // A diferencia de variacionPeriodo (produccion), aca NO se compara primer
  // vs. ultimo año del rango: "candidato a sismicidad inducida" es 0 por
  // definicion en cualquier año anterior a 2015 (ver build-hidrocarburos.js),
  // asi que con el rango por defecto (desde 2009) esa comparacion siempre
  // arrancaria en 0 y la variacion nunca se podria calcular. Se compara en
  // cambio el ultimo año del rango contra el anterior a ese (año contra año
  // anterior, mismo criterio que "Velocidad de produccion actual") -> y,
  // pedido por Valentina, el calculo solo mira años desde 2015 en adelante:
  // un año anterior a 2015 nunca tiene candidatos (no por falta de datos,
  // sino porque el criterio de "candidato a inducido" los excluye de
  // entrada), asi que dejarlo entrar en la comparacion daria una variacion
  // artificial o nula segun donde caiga el limite del rango elegido.
  const sismosPorAnioValidos = (sismos?.porAnio || []).filter((s) => Number(s.anio) >= 2015);
  const ultimoSismosAnio = sismosPorAnioValidos[sismosPorAnioValidos.length - 1];
  const anteriorSismosAnio = sismosPorAnioValidos[sismosPorAnioValidos.length - 2];
  const variacionSismosPeriodo = anteriorSismosAnio?.sismosCandidatoInducido
    ? ((ultimoSismosAnio.sismosCandidatoInducido - anteriorSismosAnio.sismosCandidatoInducido) /
        anteriorSismosAnio.sismosCandidatoInducido) *
      100
    : null;
  // El encabezado de la caja de Sismos mostraba el rango elegido tal cual
  // (ej. "2009–2025"), aunque ningun candidato a inducido pueda existir
  // antes de 2015 -> pedido de Valentina, el "desde" que se muestra ahi
  // tiene un piso de 2015, sin tocar el rango real (rango.desde/hasta) que
  // usan el resto de las cajas ni lo que se le pide al backend.
  const desdeSismosMostrado = String(Math.max(Number(rango.desde), 2015));

  const velocidadValor = esPetroleo ? velocidadActual?.petroleoPromedioDiaM3 : velocidadActual?.gasPromedioDiaMilesM3;
  const velocidadVarPct = esPetroleo ? velocidadActual?.varPetroleoPct : velocidadActual?.varGasPct;

  const reservaComprobada = reservas ? (esPetroleo ? reservas.comprobadasPetMm3 : reservas.comprobadasGasMMm3) : null;
  const unidadReserva = esPetroleo ? 'miles m³' : 'MMm³';
  const reservaProbable = reservas ? (esPetroleo ? reservas.probablesPetMm3 : reservas.probablesGasMMm3) : null;
  const reservaPosible = reservas ? (esPetroleo ? reservas.posiblesPetMm3 : reservas.posiblesGasMMm3) : null;

  // Escenario de velocidad: factor sobre la velocidad ACTUAL (ultimo año
  // disponible), no un promedio historico -> "actual + 16%"/"actual - 15%"
  // son hipotesis de suba/baja pedidas por Valentina, no una proyeccion
  // estadistica de hacia donde va la produccion.
  const factorVelocidad = VELOCIDAD_OPCIONES.find((o) => o.clave === velocidadBase)?.factor ?? 1;
  const velocidadParaProyeccion = velocidadValor != null ? velocidadValor * factorVelocidad : null;
  const perduraCalculado = calcularPerdura(reservas, velocidadParaProyeccion, rango.hasta, esPetroleo);
  const perduraMostrado = perduraCalculado ? perduraCalculado[reservaBase] : null;

  // Pedido de Valentina: que se vea el numero concreto detras de la opcion
  // elegida en cada desplegable (no solo el año resultante) -> el mismo
  // criterio de suma que usa calcularPerdura, pero aca solo para MOSTRAR la
  // reserva total del nivel elegido, no para proyectar nada.
  const reservaSegunBase =
    reservaComprobada == null
      ? null
      : {
          comprobadas: reservaComprobada,
          comprobadasProbables: reservaComprobada + reservaProbable,
          conRecursos: reservaComprobada + reservaProbable + reservaPosible,
          comprobadasX2MasProbables: reservaComprobada * 2 + reservaProbable,
        }[reservaBase];

  return {
    // Datos que el render sigue necesitando tal cual, pasados directo.
    clave,
    cuenca,
    provincias,
    fuenteProvincias,
    tieneFractura,
    rango,
    producidoPorAnio,
    velocidadActual,
    reservas,
    aguaInyectada,
    sismos,
    // Estado (y setters) de los 2 desplegables de "Perdura hasta".
    reservaBase,
    setReservaBase,
    velocidadBase,
    setVelocidadBase,
    // Ya calculado.
    esPetroleo,
    etiquetaRecurso,
    unidadProducido,
    unidadVelocidad,
    promedioRecursoActual,
    variacionPeriodo,
    comparacionProducido,
    comparacionAgua,
    sismosPorAnioValidos,
    ultimoSismosAnio,
    anteriorSismosAnio,
    variacionSismosPeriodo,
    desdeSismosMostrado,
    velocidadValor,
    velocidadVarPct,
    reservaComprobada,
    unidadReserva,
    reservaProbable,
    velocidadParaProyeccion,
    perduraMostrado,
    reservaSegunBase,
  };
}
