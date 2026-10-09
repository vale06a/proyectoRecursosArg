import { useState, useEffect } from 'react';
import { compararAgua, compararProducidoPetroleo, compararProducidoGas } from '../utils/compararVolumen';

// Escenarios de velocidad para la proyeccion "perdura hasta": factor sobre
// la velocidad ACTUAL (ultimo año disponible) -> "actual + 16%"/"actual - 15%"
// son hipotesis de suba/baja pedidas por Valentina, no una proyeccion
// estadistica de hacia donde va la produccion. Vive aca (y no en
// HidrocarburosSidebar.jsx) porque el hook necesita el factor numerico de
// cada opcion para calcular. Esta es la parte FIJA de la lista (porcentajes
// inventados como hipotesis); el hook le agrega un sexto escenario
// CALCULADO (no inventado) a partir de los datos reales -> ver
// opcionDesde2015/opcionesVelocidad mas abajo. El componente usa el
// resultado ya combinado que devuelve el hook (opcionesVelocidad), nunca
// esta lista sola, para que el desplegable siempre incluya los 6.
export const VELOCIDAD_OPCIONES = [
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

  // Sexto escenario de velocidad (pedido de Valentina): el mismo tipo de
  // factor que los 5 de arriba (un porcentaje aplicado sobre la velocidad
  // actual), pero CALCULADO en vez de inventado -> el % real que crecio o
  // cayo la produccion de este recurso entre 2015 (mismo año desde el que
  // se cuentan los sismos candidatos a inducido, ver sismosPorAnioValidos
  // mas abajo) y el ultimo año con dato de este rango, aplicado una vez mas
  // desde ese ultimo año ("si sigue creciendo/cayendo al mismo ritmo que
  // desde 2015"). Solo se ofrece si el rango elegido tiene un dato de 2015
  // para este recurso (si no, no hay con que calcularlo) y ese valor no es
  // cero (division por cero) -> en esos casos la opcion directamente no
  // aparece en el desplegable, en vez de mostrar un numero sin sentido.
  const valorProducido2015 = producidoPorAnio?.find((p) => p.anio === '2015')?.[campoProducido];
  const factorDesde2015 =
    valorProducido2015 && velocidadValor != null ? velocidadValor / valorProducido2015 : null;
  const pctDesde2015 = factorDesde2015 != null ? Math.round((factorDesde2015 - 1) * 1000) / 10 : null;
  const opcionDesde2015 =
    pctDesde2015 != null
      ? {
          clave: 'desde2015',
          etiqueta: `${pctDesde2015 > 0 ? '+' : ''}${pctDesde2015.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%(2015)`,
          factor: factorDesde2015,
        }
      : null;
  const opcionesVelocidad = opcionDesde2015 ? [...VELOCIDAD_OPCIONES, opcionDesde2015] : VELOCIDAD_OPCIONES;

  // Si la cuenca/rango elegido cambia y la opcion "desde2015" que estaba
  // elegida deja de estar disponible (ej. el nuevo rango ya no incluye
  // 2015), vuelve a "actual" en vez de quedar con un desplegable sin
  // ninguna opcion resaltada mostrando igual el factor 1 por el `?? 1` de
  // mas abajo.
  useEffect(() => {
    if (!opcionesVelocidad.some((o) => o.clave === velocidadBase)) setVelocidadBase('actual');
  }, [velocidadBase, opcionesVelocidad]);

  const reservaComprobada = reservas ? (esPetroleo ? reservas.comprobadasPetMm3 : reservas.comprobadasGasMMm3) : null;
  const unidadReserva = esPetroleo ? 'miles m³' : 'MMm³';
  const reservaProbable = reservas ? (esPetroleo ? reservas.probablesPetMm3 : reservas.probablesGasMMm3) : null;
  const reservaPosible = reservas ? (esPetroleo ? reservas.posiblesPetMm3 : reservas.posiblesGasMMm3) : null;

  // Escenario de velocidad: factor sobre la velocidad ACTUAL (ultimo año
  // disponible), no un promedio historico -> "actual + 16%"/"actual - 15%"
  // son hipotesis de suba/baja pedidas por Valentina, no una proyeccion
  // estadistica de hacia donde va la produccion.
  const factorVelocidad = opcionesVelocidad.find((o) => o.clave === velocidadBase)?.factor ?? 1;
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
    opcionesVelocidad,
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
