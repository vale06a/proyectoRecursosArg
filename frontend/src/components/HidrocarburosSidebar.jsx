import { useState } from 'react';
import { compararAgua, compararProducidoPetroleo, compararProducidoGas } from '../utils/compararVolumen';

// Sidebar del modulo Hidrocarburos, siguiendo el wireframe actualizado que
// Valentina mando (reemplaza la version anterior, que combinaba Sismos y
// Agua inyectada en una sola caja): NO es una lista de cajas apiladas a
// ancho completo, es una grilla de 2 columnas x 3 filas ->
//   fila 1: Producido rango            | Sismos asociados rango
//   fila 2: Agua inyectada rango       | Velocidad de produccion actual
//   fila 3: Total en existencia actual | Total en existencia actual + probable
// mas el cartel "Perdura aproximadamente hasta" a ancho completo debajo de
// toda la grilla. "Total en existencia actual" y "...+ probable" son ahora
// dos cajas fijas con un nivel de reserva cada una (verificada / verificada+
// probable) -> el desplegable de "con existencia de..." del cartel de Perdura
// sigue existiendo aparte, con sus 4 niveles (incluye "+ posible" y el
// escenario "(verificada x2) + probable"), para la proyeccion en si.
//
// Filtro acordado: Cuenca (o "Todas" o una sola a la vez, nunca una
// combinacion arbitraria) + rango Año A/Año B, sin provincia como dimension
// propia (la provincia queda solo como dato dentro del encabezado de cada
// cuenca, no hay columna "Provincia" en este sidebar porque no hay
// total/vista por provincia).
//
// Con "Todas" elegida en el TopBar, App.jsx pide el detalle de todas las
// cuencas activas y llega aca como un array -> se combinan en UN solo panel
// de totales nacionales (agregarTotalNacional mas abajo: reservas y
// produccion se suman cuenca a cuenca, todas ya en la misma unidad, asi que
// sumar es valido; la variacion se recalcula sobre la serie sumada, no
// sumando los % de cada cuenca, que no tendria sentido). Con una cuenca
// puntual elegida, se muestra directamente su propia ficha, sin combinar
// nada.
//
// Recurso (Petroleo/Gas): vive en el TopBar (mismo nivel que Cuenca/Rango),
// no aca -> este componente solo recibe la clave elegida como prop y decide
// que valor mostrar en las cajas que tienen ambos (Producido, Total en
// existencia, Velocidad de produccion, Perdura hasta). Agua inyectada y
// Sismos no se ven afectados: no son un dato por recurso.

// Perdura hasta: las dos listas desplegables que pide el wireframe -> "con
// existencia de (verificada) + --agregado--" elige que reservas entran en la
// proyeccion. Los primeros tres siguen la clasificacion habitual de mayor a
// menor certeza (comprobadas -> + probables -> + posibles); "(verificada x2)
// + probable" es un cuarto escenario, mas optimista, pedido por Valentina
// (duplica solo la parte verificada, no toca posibles). "a velocidad
// --variaciones--" elige el escenario de ritmo de produccion: el actual, o
// ±15/16/20% sobre el actual, todos pedidos como hipotesis de suba/baja, no
// un promedio historico. Mismo supuesto de unidades que antes (ver comentario
// en calcularPerdura y en FuentesModalHidrocarburos): a confirmar contra la
// fuente original.
const RESERVA_OPCIONES = [
  { clave: 'comprobadas', etiqueta: 'verificada' },
  { clave: 'comprobadasProbables', etiqueta: 'verificada + probable' },
  { clave: 'conRecursos', etiqueta: 'verificada + probable + posible' },
  { clave: 'comprobadasX2MasProbables', etiqueta: '(verificada x2) + probable' },
];
const VELOCIDAD_OPCIONES = [
  { clave: 'actualMenos20', etiqueta: 'actual - 20%', factor: 0.8 },
  { clave: 'actualMenos15', etiqueta: 'actual - 15%', factor: 0.85 },
  { clave: 'actual', etiqueta: 'actual', factor: 1 },
  { clave: 'actualMas16', etiqueta: 'actual + 16%', factor: 1.16 },
  { clave: 'actualMas20', etiqueta: 'actual + 20%', factor: 1.2 },
];

function formatearNumero(n, decimales = 0) {
  if (n == null || Number.isNaN(n)) return '—';
  return n.toLocaleString('es-AR', { maximumFractionDigits: decimales, minimumFractionDigits: decimales });
}

// 2026 es un año en curso, no cerrado, en la fuente (datos.energia.gob.ar
// actualiza sus tablas anuales mes a mes) -> cualquier valor o variacion que
// lo involucre esta comparando un año TODAVIA INCOMPLETO contra años
// cerrados, lo que lo hace ver mas bajo de lo que en verdad es (o la
// variacion mas negativa). El aviso se repite en cada caja donde aparece
// "2026", no es una sola nota general, para que quede pegado al numero que
// esta afectando.
const ANIO_EN_CURSO = '2026';

const ULTIMO_ANIO_COMPLETO = String(Number(ANIO_EN_CURSO) - 1);

function NotaAnioEnCurso() {
  return (
    <p className="text-[10px] text-amber-400/90 mt-1.5 leading-snug">
      {ANIO_EN_CURSO} todavía no terminó: este valor es solo de los meses que la fuente ya cargó, no del año
      completo — por eso puede verse más bajo que un año ya cerrado. Recomendación: para comparaciones con datos
      completos, usar hasta {ULTIMO_ANIO_COMPLETO}.
    </p>
  );
}

// Icono "i" informativo generico (esquina de una caja) -> tooltip con texto
// largo al pasar el cursor, position:absolute anclado a la derecha para que
// no se salga del sidebar aunque el texto sea extenso. pointer-events-none
// en el panel del tooltip: no debe interceptar el hover ni bloquear nada
// debajo cuando esta oculto.
function IconoInfo({ texto }) {
  return (
    <span className="group relative inline-flex shrink-0">
      <span className="flex h-4 w-4 cursor-help select-none items-center justify-center rounded-full border border-terra-muted text-[10px] leading-none text-terra-muted">
        i
      </span>
      <span className="pointer-events-none absolute right-0 top-full z-20 mt-1.5 hidden w-72 rounded-md border border-terra-border bg-terra-panel px-3 py-2 text-[10px] leading-snug text-terra-text shadow-lg group-hover:block">
        {texto}
      </span>
    </span>
  );
}

function Variacion({ pct }) {
  if (pct == null) return null;
  const color = pct > 0 ? 'text-green-400' : pct < 0 ? 'text-red-400' : 'text-terra-muted';
  const signo = pct > 0 ? '▲ +' : pct < 0 ? '▼ ' : '';
  return (
    <span className={`text-[11px] ${color}`}>
      {signo}
      {formatearNumero(Math.abs(pct), 1)}%
    </span>
  );
}

// Proyeccion "perdura hasta", recalculada en el frontend (en vez de usar
// directamente perduraEstimado del backend, que siempre usa la velocidad del
// ultimo año) para poder ofrecer la opcion "promedio del rango" del segundo
// desplegable sin pedir nada nuevo al backend -> misma formula y mismo
// supuesto de unidades que proyectarPerdura() en
// backend/src/routes/hidrocarburos.js (reservas de petroleo en Mm3 = miles de
// m3, de gas en MMm3 = millones de m3; produccion diaria de gas en miles de
// m3/dia). Unidades validadas contra fuentes externas (IAE + anuario IAPG
// 2025, ver el comentario completo en proyectarPerdura() del backend y en
// Fuentes) -> por eso el campo se llama gasPromedioDiaMilesM3 y no
// gasPromedioDiaMM3 como antes, para que el nombre coincida con la unidad
// real en vez de sugerir millones.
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

// Combina el detalle de varias cuencas (llega un array cuando esta elegida
// "Todas" en el TopBar) en UN solo objeto con la misma forma que devuelve
// /hidrocarburos/rango para una cuenca puntual -> asi FichaCuenca se puede
// reusar tal cual, sin duplicar el armado de las 4 cajas ni el cartel
// "Perdura hasta". Reservas y produccion se suman directamente (misma unidad
// en todas las cuencas, sumar es valido); la variacion NO se saca sumando los
// % de cada cuenca -> se recalcula sobre la serie ya sumada, año a año.
function agregarTotalNacional(cuencasData) {
  if (!cuencasData?.length) return null;

  const nombresCuencas = cuencasData.map((c) => c.cuenca).sort();

  const reservas = cuencasData.reduce(
    (acc, c) => {
      if (!c.reservas) return acc;
      acc.comprobadasPetMm3 += c.reservas.comprobadasPetMm3 || 0;
      acc.probablesPetMm3 += c.reservas.probablesPetMm3 || 0;
      acc.posiblesPetMm3 += c.reservas.posiblesPetMm3 || 0;
      acc.comprobadasGasMMm3 += c.reservas.comprobadasGasMMm3 || 0;
      acc.probablesGasMMm3 += c.reservas.probablesGasMMm3 || 0;
      acc.posiblesGasMMm3 += c.reservas.posiblesGasMMm3 || 0;
      return acc;
    },
    {
      comprobadasPetMm3: 0,
      probablesPetMm3: 0,
      posiblesPetMm3: 0,
      comprobadasGasMMm3: 0,
      probablesGasMMm3: 0,
      posiblesGasMMm3: 0,
    },
  );

  // produccion nacional por año: suma cuenca a cuenca para cada año que
  // aparezca en cualquiera de ellas (no todas tienen exactamente los mismos
  // años cargados, pero el rango pedido ya viene filtrado desde el backend).
  const porAnio = new Map();
  cuencasData.forEach((c) => {
    (c.producidoPorAnio || []).forEach((p) => {
      const actual = porAnio.get(p.anio) || { anio: p.anio, petroleoPromedioDiaM3: 0, gasPromedioDiaMilesM3: 0 };
      actual.petroleoPromedioDiaM3 += p.petroleoPromedioDiaM3 || 0;
      actual.gasPromedioDiaMilesM3 += p.gasPromedioDiaMilesM3 || 0;
      porAnio.set(p.anio, actual);
    });
  });
  const producidoPorAnio = [...porAnio.values()].sort((a, b) => a.anio.localeCompare(b.anio));

  let velocidadActual = null;
  if (producidoPorAnio.length) {
    const ultimo = producidoPorAnio[producidoPorAnio.length - 1];
    const anterior = producidoPorAnio[producidoPorAnio.length - 2];
    const calcVarPct = (actual, previo) => (previo ? Math.round(((actual - previo) / previo) * 1000) / 10 : null);
    velocidadActual = {
      anio: ultimo.anio,
      petroleoPromedioDiaM3: ultimo.petroleoPromedioDiaM3,
      gasPromedioDiaMilesM3: ultimo.gasPromedioDiaMilesM3,
      varPetroleoPct: anterior ? calcVarPct(ultimo.petroleoPromedioDiaM3, anterior.petroleoPromedioDiaM3) : null,
      varGasPct: anterior ? calcVarPct(ultimo.gasPromedioDiaMilesM3, anterior.gasPromedioDiaMilesM3) : null,
    };
  }

  // Agua inyectada / sismos: solo suman las cuencas CON fractura (Cuyana,
  // Noreste y Noroeste no aportan nada, tampoco "restan" nada del total).
  const conFractura = cuencasData.filter((c) => c.tieneFractura);
  const tieneFractura = conFractura.length > 0;
  const aguaInyectada = tieneFractura
    ? conFractura.reduce(
        (acc, c) => ({
          totalM3: acc.totalM3 + (c.aguaInyectada?.totalM3 || 0),
          pozos: acc.pozos + (c.aguaInyectada?.pozos || 0),
          fracturas: acc.fracturas + (c.aguaInyectada?.fracturas || 0),
        }),
        { totalM3: 0, pozos: 0, fracturas: 0 },
      )
    : null;
  // Igual que con produccion: ademas de los totales del periodo, se arma una
  // serie sismos.porAnio (suma cuenca a cuenca por año, solo entre las que
  // tienen fractura) para poder mostrar una variacion entre el primer y el
  // ultimo año del rango, en vez de solo el total acumulado.
  const sismos = tieneFractura
    ? (() => {
        const totales = conFractura.reduce(
          (acc, c) => ({
            total: acc.total + (c.sismos?.total || 0),
            candidatoInducido: acc.candidatoInducido + (c.sismos?.candidatoInducido || 0),
            magnitudMaxima: Math.max(acc.magnitudMaxima, c.sismos?.magnitudMaxima || 0),
          }),
          { total: 0, candidatoInducido: 0, magnitudMaxima: 0 },
        );
        const porAnioSismos = new Map();
        conFractura.forEach((c) => {
          (c.sismos?.porAnio || []).forEach((s) => {
            const actual = porAnioSismos.get(s.anio) || {
              anio: s.anio,
              sismosTotal: 0,
              sismosCandidatoInducido: 0,
              magnitudMaxima: 0,
            };
            actual.sismosTotal += s.sismosTotal || 0;
            actual.sismosCandidatoInducido += s.sismosCandidatoInducido || 0;
            actual.magnitudMaxima = Math.max(actual.magnitudMaxima, s.magnitudMaxima || 0);
            porAnioSismos.set(s.anio, actual);
          });
        });
        return { ...totales, porAnio: [...porAnioSismos.values()].sort((a, b) => a.anio.localeCompare(b.anio)) };
      })()
    : null;

  return {
    clave: 'TODAS',
    cuenca: `Total nacional (${cuencasData.length} cuencas)`,
    // Reusa el mismo lugar donde FichaCuenca muestra las provincias para
    // listar, en cambio, que cuencas entran en la suma -> mas util aca que la
    // union de todas las provincias involucradas, que seria una lista larga
    // y no tan informativa.
    provincias: nombresCuencas,
    fuenteProvincias: 'oficial',
    tieneFractura,
    rango: cuencasData[0].rango,
    producidoPorAnio,
    velocidadActual,
    reservas,
    aguaInyectada,
    sismos,
  };
}

function FichaCuenca({ datos, recurso }) {
  const {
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

  return (
    <div>
      <p className="text-xl font-bold text-terra-accent">{cuenca}</p>
      <p className="text-[14px] text-terra-muted mt-0.5">
        {provincias?.length ? provincias.join(', ') : 'Sin provincia registrada'}
        {fuenteProvincias !== 'oficial' && ' (aproximado)'}
      </p>

      <div className="grid grid-cols-2 gap-3 mt-3">
        {/* Fila 1, columna 1: Producido rango */}
        <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
          <p className="text-[13px] text-terra-muted">
            Producido {rango.desde}–{rango.hasta}
          </p>
          {producidoPorAnio?.length ? (
            <>
              <p className="text-lg font-semibold mt-2">
                {formatearNumero(promedioRecursoActual)} {unidadProducido}
              </p>
              <p className="text-[11px] text-terra-muted mt-1">{etiquetaRecurso} (promedio diario)</p>
              {comparacionProducido && (
                <p className="text-[11px] text-terra-muted mt-1 flex items-center gap-1">
                  <span>{comparacionProducido}</span>
                  <IconoInfo
                    texto={
                      esPetroleo
                        ? 'Estimado con un camión cisterna estándar de referencia (30.000 litros = 30 m³). La capacidad real varía según el equipo, desde 1.500 hasta 25.000+ litros en camiones de reparto, más en semirremolques de larga distancia — es una comparación de escala, no una cifra logística exacta.'
                        : 'Estimado con el consumo residencial promedio de gas natural en Argentina (~2,3 m³/día, ~828 m³/año en zona AMBA). Es una comparación de escala, no una asignación real: buena parte de la producción de gas se destina a generación eléctrica, industria y exportación, no solo a hogares. El consumo residencial real también varía mucho según la región (mucho más alto en zonas frías) y la estación del año (más en invierno, por calefacción).'
                    }
                  />
                </p>
              )}
              {variacionPeriodo != null && (
                <p className="text-[11px] text-terra-muted mt-2 pt-2 border-t border-terra-border">
                  Producción de {etiquetaRecurso.toLowerCase()} <Variacion pct={variacionPeriodo} /> entre{' '}
                  {producidoPorAnio[0].anio} y {producidoPorAnio[producidoPorAnio.length - 1].anio}
                </p>
              )}
              {producidoPorAnio[producidoPorAnio.length - 1].anio === ANIO_EN_CURSO && <NotaAnioEnCurso />}
            </>
          ) : (
            <p className="text-[11px] text-terra-muted mt-2">Sin producción registrada en este rango.</p>
          )}
        </div>

        {/* Fila 1, columna 2: Sismos asociados rango (caja propia, separada
            de Agua inyectada segun el wireframe actualizado).
            Solo cuenta los candidatos a sismicidad inducida (profundidad
            <=15km y anio >=2015, ver normalizarCuenca.js/
            build-hidrocarburos.js), no el total de sismos de la cuenca -> un
            numero grande de sismos tectonicos comunes en esa zona no tiene
            nada que ver con la fractura, mezclar los dos en un mismo total
            exagera la asociacion. */}
        <div className="relative rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
          <div className="absolute right-2.5 top-2.5">
            <IconoInfo
              texto={
                'Sismos de magnitud ≥2,4 (piso de detección confiable de la red sismológica regional), registrados desde 2015 (año a partir del cual la literatura científica documenta el inicio de la sismicidad asociada al fracking en la región, antes inexistente) dentro de cada cuenca hidrocarburífera, según el catálogo internacional EMSC. Se marcan como "candidatos a inducidos" los que además tienen profundidad ≤15 km, el rango típico de este tipo de sismicidad (los sismos tectónicos naturales de la región promedian ~90 km de profundidad). Es una aproximación estadística, no una confirmación caso por caso: la profundidad reportada en catálogos públicos tiene margen de error real, y esta cifra es menor a la que reporta el Observatorio de Sismicidad Inducida (OSI) para la misma zona, que usa métodos de detección más precisos y datos no públicos de menor magnitud.'
              }
            />
          </div>
          <p className="text-[13px] text-terra-muted pr-5">
            Sismos asociados {Number(rango.hasta) >= 2015 ? desdeSismosMostrado : rango.desde}–{rango.hasta}
          </p>
          {tieneFractura ? (
            <>
              <p className="text-lg font-semibold mt-2">{formatearNumero(sismos?.candidatoInducido)}</p>
              <p className="text-[11px] text-terra-muted mt-1">candidatos a sismicidad inducida · M máx {sismos?.magnitudMaxima ?? '—'}</p>
              {variacionSismosPeriodo != null && (
                <p className="text-[11px] text-terra-muted mt-1">
                  <Variacion pct={variacionSismosPeriodo} /> vs. {anteriorSismosAnio.anio} (
                  {ultimoSismosAnio.anio}: {formatearNumero(ultimoSismosAnio.sismosCandidatoInducido)})
                </p>
              )}
            </>
          ) : (
            <p className="text-[11px] text-terra-muted mt-2">No aplica (no es cuenca de fractura).</p>
          )}
        </div>

        {/* Fila 2, columna 1: Agua inyectada rango (caja propia). "relative"
            para poder anclar el icono "i" (de donde sale esa agua, pedido de
            Valentina) arriba a la derecha, mismo patron que la caja de
            Sismos. */}
        <div className="relative rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
          <div className="absolute right-2.5 top-2.5">
            <IconoInfo
              texto="El agua para fracking en Argentina viene de dos fuentes según lo que haya disponible en cada zona: agua fresca (ríos regulados y pozos subterráneos profundos, no aptos para consumo) donde hay caudal suficiente, como en Vaca Muerta; o agua de producción reutilizada (la que viene junto con el petróleo y se trata para sacarle sal y bacterias) en zonas de escasez, como Golfo San Jorge. No hay un único origen nacional: cada cuenca resuelve el agua según el recurso hídrico que tiene, y el reúso en general todavía es parcial, no un modelo circular completo."
            />
          </div>
          <p className="text-[13px] text-terra-muted pr-5">
            Agua inyectada {rango.desde}–{rango.hasta}
          </p>
          {tieneFractura ? (
            <>
              <p className="text-lg font-semibold mt-2">{formatearNumero(aguaInyectada?.totalM3)} m³</p>
              <p className="text-[11px] text-terra-muted mt-1">
                {formatearNumero(aguaInyectada?.pozos)} pozos · {formatearNumero(aguaInyectada?.fracturas)} fracturas
              </p>
              {comparacionAgua && (
                <p className="text-[11px] text-terra-muted mt-1 flex items-center gap-1">
                  <span>{comparacionAgua}</span>
                  <IconoInfo texto="Piscina olímpica reglamentaria: 50 x 25 x 2 metros = 2.500 m³. Comparación de escala aproximada." />
                </p>
              )}
            </>
          ) : (
            <p className="text-[11px] text-terra-muted mt-2">No aplica (no es cuenca de fractura).</p>
          )}
        </div>

        {/* Fila 2, columna 2: Velocidad de Produccion actual (ultimo año con
            dato dentro del rango elegido) */}
        <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
          <p className="text-[13px] text-terra-muted">
            Velocidad de producción {velocidadActual ? `(${velocidadActual.anio})` : ''}
          </p>
          {velocidadActual ? (
            <>
              <p className="text-lg font-semibold mt-2">
                {formatearNumero(velocidadValor)} {unidadVelocidad}
              </p>
              <p className="text-[11px] text-terra-muted mt-1">{etiquetaRecurso}</p>
              <Variacion pct={velocidadVarPct} />
              {velocidadActual.anio === ANIO_EN_CURSO && <NotaAnioEnCurso />}
            </>
          ) : (
            <p className="text-[11px] text-terra-muted mt-2">Sin dato en este rango.</p>
          )}
        </div>

        {/* Fila 3, columna 1: Total en existencia actual (solo verificada) */}
        <div className="rounded-lg border border-terra-accent/50 bg-terra-card px-3.5 py-3">
          <p className="text-[13px] font-medium text-terra-text">Total en existencia actual</p>
          <p className="text-[10px] text-terra-muted">Reservas verificadas</p>
          {reservas ? (
            <>
              <p className="text-xl font-semibold text-terra-accent mt-1">
                {formatearNumero(reservaComprobada)} {unidadReserva}
              </p>
              <p className="text-[11px] text-terra-muted mt-1">{etiquetaRecurso}</p>
            </>
          ) : (
            <p className="text-[11px] text-terra-muted mt-2">Sin reservas registradas.</p>
          )}
        </div>

        {/* Fila 3, columna 2: Total en existencia actual + probable (caja
            propia, separada de la anterior segun el wireframe actualizado;
            antes esto era una sola caja con "+ probables"/"posibles" como
            texto secundario). Los 2 niveles restantes ("+ posible" y el
            escenario "(verificada x2) + probable") solo estan disponibles
            en el desplegable del cartel de Perdura, no tienen caja propia
            aca -> agregar 2 cajas mas hubiera sido una fila extra fuera del
            wireframe que mando Valentina. */}
        <div className="rounded-lg border border-terra-accent/50 bg-terra-card px-3.5 py-3">
          <p className="text-[13px] font-medium text-terra-text">Total en existencia actual + probable</p>
          <p className="text-[10px] text-terra-muted">Verificadas + probables</p>
          {reservas ? (
            <>
              <p className="text-xl font-semibold text-terra-accent mt-1">
                {formatearNumero(reservaComprobada + reservaProbable)} {unidadReserva}
              </p>
              <p className="text-[11px] text-terra-muted mt-1">{etiquetaRecurso}</p>
            </>
          ) : (
            <p className="text-[11px] text-terra-muted mt-2">Sin reservas registradas.</p>
          )}
        </div>
      </div>

      {/* Perdura hasta: a ancho completo, debajo de la grilla. Los dos
          desplegables son los "--agregado--"/"--variaciones--" del wireframe:
          eligen que reservas y que velocidad alimentan la proyeccion (ver
          calcularPerdura mas arriba). */}
      <div className="relative rounded-lg border border-amber-500/40 bg-terra-card px-3.5 py-3 mt-3">
        <div className="absolute right-2.5 top-2.5">
          <IconoInfo
            texto={
              'Estimación (reservas ÷ velocidad × 365), no un dato oficial. "Verificada" (comprobada), "+ probable" y ' +
              '"+ posible" van de mayor a menor certeza de poder extraerlas; esa clasificación y los valores de reservas ' +
              'detrás de cada nivel salen de Secretaría de Energía de la Nación, "Reservas de petróleo y gas al 31 de ' +
              'diciembre de 2024" (datos.gob.ar). "(Verificada x2) + probable" es un escenario optimista adicional, no ' +
              'una categoría oficial de reservas. Los escenarios de velocidad (±15/16/20%) son hipótesis de suba o baja ' +
              'sobre el último año disponible, no una proyección real. Ver Fuentes.'
            }
          />
        </div>
        <p className="text-[12px] font-medium text-terra-text pr-5">Perdura aproximadamente hasta</p>
        <p className="text-2xl font-semibold text-terra-accent mt-1">{perduraMostrado?.anio ?? '—'}</p>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-terra-muted mt-2">
          <span>con existencia</span>
          <select
            value={reservaBase}
            onChange={(e) => setReservaBase(e.target.value)}
            className="bg-transparent text-terra-text font-medium outline-none border-b border-dashed border-terra-border cursor-pointer"
          >
            {RESERVA_OPCIONES.map((o) => (
              <option key={o.clave} value={o.clave}>
                {o.etiqueta}
              </option>
            ))}
          </select>
          <span>a velocidad</span>
          <select
            value={velocidadBase}
            onChange={(e) => setVelocidadBase(e.target.value)}
            className="bg-transparent text-terra-text font-medium outline-none border-b border-dashed border-terra-border cursor-pointer"
          >
            {VELOCIDAD_OPCIONES.map((o) => (
              <option key={o.clave} value={o.clave}>
                {o.etiqueta}
              </option>
            ))}
          </select>
        </div>
        {/* Numero concreto detras de lo elegido en cada desplegable (pedido
            de Valentina): si cambia a "actual + 16%" o a un nivel de
            existencia distinto, aca se actualiza el valor en si, no solo el
            año proyectado de arriba. */}
        {reservaSegunBase != null && velocidadParaProyeccion != null && (
          <p className="text-[11px] text-terra-text mt-2">
            {formatearNumero(reservaSegunBase)} {unidadReserva} de {etiquetaRecurso.toLowerCase()} ÷{' '}
            {formatearNumero(velocidadParaProyeccion, 1)} {unidadVelocidad}
          </p>
        )}
        {!perduraMostrado && (
          <p className="text-[11px] text-terra-muted mt-2">Sin datos suficientes para estimar con esta combinación.</p>
        )}
      </div>
    </div>
  );
}

export default function HidrocarburosSidebar({ cuencasData, cargando, recurso, esTotalNacional }) {
  // Con "Todas" (esTotalNacional) se combinan las cuencas recibidas en un
  // solo objeto agregado y se muestra UNA sola ficha -> ver
  // agregarTotalNacional mas arriba. Con una cuenca puntual, cuencasData ya
  // llega con un solo elemento y se muestra directo, sin combinar nada.
  const totalNacional = esTotalNacional ? agregarTotalNacional(cuencasData) : null;

  return (
    <aside className="w-[34rem] shrink-0 h-full overflow-y-auto bg-terra-panel border-r border-terra-border px-5 py-5 text-terra-text">
      <h2 className="text-[13px] font-semibold tracking-wide">Hidrocarburos</h2>

      {cargando && <p className="text-[12px] text-terra-muted mt-4">Cargando…</p>}

      {!cargando && (!cuencasData || cuencasData.length === 0) && (
        <p className="text-[12px] text-terra-muted mt-4">Elegí "Todas" o una cuenca en la barra superior para ver su detalle.</p>
      )}

      {!cargando && esTotalNacional && totalNacional && <FichaCuenca datos={totalNacional} recurso={recurso} />}

      {!cargando &&
        !esTotalNacional &&
        cuencasData?.map((datos, i) => (
          <div key={datos.clave}>
            {i > 0 && <hr className="border-terra-border my-5" />}
            <FichaCuenca datos={datos} recurso={recurso} />
          </div>
        ))}
    </aside>
  );
}
