import IconoInfo from './IconoInfo';
import useFichaCuenca, { VELOCIDAD_OPCIONES } from '../hooks/useFichaCuenca';
import Noticias from './Noticias';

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
// VELOCIDAD_OPCIONES se movio a hooks/useFichaCuenca.js (el hook necesita
// el factor numerico de cada opcion para calcular la proyeccion) -> se
// reimporta aca arriba para armar las opciones del desplegable.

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

// Hasta que mes llegan los datos de ANIO_EN_CURSO en la fuente
// (datos.energia.gob.ar), segun lo confirmado por Valentina -> gas y
// petroleo se cargan con desfasajes distintos, no son el mismo mes, asi que
// el texto de abajo necesita saber que recurso esta mostrando la caja que lo
// llama (esPetroleo) para decir el mes correcto. OJO: esto es un dato puntual
// de la fuente a esta fecha, no una regla fija -> va a necesitar
// actualizarse mas adelante si la fuente carga mas meses.
const MES_HASTA_ANIO_EN_CURSO = { petroleo: 'abril', gas: 'agosto' };

function NotaAnioEnCurso({ esPetroleo }) {
  const mes = esPetroleo ? MES_HASTA_ANIO_EN_CURSO.petroleo : MES_HASTA_ANIO_EN_CURSO.gas;
  return (
    <p className="text-[10px] text-amber-400/90 mt-1.5 leading-snug">
      {ANIO_EN_CURSO} todavía no terminó: este valor es solo de los meses que la fuente ya cargó, no del año
      completo (por eso puede verse más bajo que un año ya cerrado). Los datos de {esPetroleo ? 'petróleo' : 'gas'}{' '}
      de {ANIO_EN_CURSO} llegan hasta {mes}. Recomendación: para comparaciones con datos completos, usar hasta{' '}
      {ULTIMO_ANIO_COMPLETO}.
    </p>
  );
}

// Icono "i" informativo generico (esquina de una caja) -> tooltip con texto
// largo al pasar el cursor, position:absolute anclado a la derecha para que
// no se salga del sidebar aunque el texto sea extenso. pointer-events-none
// en el panel del tooltip: no debe interceptar el hover ni bloquear nada
// debajo cuando esta oculto.
// align="right" (default): tooltip anclado al borde derecho del icono,
// se despliega hacia la IZQUIERDA -> pensado para los iconos "i" que ya
// estan pegados al borde derecho de su caja (Sismos, Agua inyectada, Perdura
// hasta), donde desplegarse a la izquierda los mantiene adentro de la caja.
// align="left": tooltip anclado al borde izquierdo del icono, se despliega
// hacia la DERECHA -> para un icono que esta cerca del borde IZQUIERDO del
// sidebar (ej. el badge "De exploracion" de Noreste, pegado al nombre de la
// cuenca) -> con align="right" ahi el tooltip se cortaba contra el borde
// izquierdo del sidebar, como reporto Valentina.
// (IconoInfo se movio a su propio archivo, compartido con Sidebar.jsx -> ver ./IconoInfo.jsx)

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
// calcularPerdura se movio a hooks/useFichaCuenca.js junto con el resto del
// calculo de FichaCuenca (ver 3 de la revision general).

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
    reservaBase,
    setReservaBase,
    velocidadBase,
    setVelocidadBase,
    esPetroleo,
    etiquetaRecurso,
    unidadProducido,
    unidadVelocidad,
    promedioRecursoActual,
    variacionPeriodo,
    comparacionProducido,
    comparacionAgua,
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
  } = useFichaCuenca(datos, recurso);

  return (
    <div>
      <div className="flex items-center gap-2 flex-wrap">
        <p className="text-xl font-bold text-terra-accent">{cuenca}</p>
        {/* Marcador "De exploracion" (pedido de Valentina): solo para Noreste
            por ahora -> en los datos reales (hidrocarburos.json) esta cuenca
            tiene produccion en 0 desde 2012 hasta 2024, reservas comprobadas/
            probables/posibles en 0 los 15 anios, y recien aparece un volumen
            minimo (22,84 m3/dia petroleo, 3,2 miles m3/dia gas) a partir de
            2025 -> "en exploracion" describe mejor ese patron que "inactiva"
            (que sugeriria produccion previa que se detuvo, cuando en este
            caso nunca llego a arrancar en serio). Evita que los ceros/numeros
            chicos de esta ficha se lean como un error de datos. */}
        {clave === 'NORESTE' && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-400">
            De exploración
            <IconoInfo
              align="left"
              texto="Cuenca en etapa de exploración: sin producción comercial significativa ni reservas comprobadas, probables o posibles registradas. Recién aparece un volumen mínimo de producción a partir de 2025. Los valores bajos o en cero que se ven en esta ficha no son un error de datos: reflejan ese estado."
            />
          </span>
        )}
      </div>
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
                    align="left"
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
              {producidoPorAnio[producidoPorAnio.length - 1].anio === ANIO_EN_CURSO && (
                <NotaAnioEnCurso esPetroleo={esPetroleo} />
              )}
            </>
          ) : (
            <p className="text-[11px] text-terra-muted mt-2">Sin producción registrada en este rango.</p>
          )}
        </div>

        {/* Fila 1, columna 2: Sismos asociados rango (caja propia, separada
            de Agua inyectada segun el wireframe actualizado).
            Solo cuenta los candidatos a sismicidad inducida (profundidad
            <=15km, distancia <=50km al pozo de fractura mas cercano, y anio
            >=2015, ver build-hidrocarburos.js), no el total de sismos de la
            cuenca -> un numero grande de sismos tectonicos comunes en esa
            zona no tiene nada que ver con la fractura, mezclar los dos en un
            mismo total exagera la asociacion. El filtro de distancia se
            agrego porque el dataset original marcaba como "candidato" a
            sismos de profundidad valida pero a decenas/cientos de km de
            cualquier pozo, geográficamente implausibles como asociados a esa
            fractura puntual. */}
        <div className="relative rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
          <div className="absolute right-2.5 top-2.5">
            <IconoInfo
              texto={
                'Sismos de magnitud ≥2,4 (piso de detección confiable de la red sismológica regional), registrados desde 2015 (año a partir del cual la literatura científica documenta el inicio de la sismicidad asociada al fracking en la región, antes inexistente) dentro de cada cuenca hidrocarburífera, según el catálogo internacional EMSC. Se marcan como "candidatos a inducidos" los que además cumplen dos condiciones a la vez: profundidad ≤15 km (el rango típico de este tipo de sismicidad; los sismos tectónicos naturales de la región promedian ~90 km de profundidad) y distancia ≤50 km al pozo de fractura más cercano de la cuenca (la gran mayoría de los casos documentados de sismicidad inducida ocurre a pocos km del pozo; 50 km es el límite del caso más extremo citado en la literatura científica, no una distancia esperable). Es una aproximación estadística, no una confirmación caso por caso: tanto la profundidad como la ubicación reportadas en catálogos públicos tienen margen de error real, y esta cifra es menor a la que reporta el Observatorio de Sismicidad Inducida (OSI) para la misma zona, que usa métodos de detección más precisos y datos no públicos de menor magnitud.'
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
                  <Variacion pct={variacionSismosPeriodo} /> vs. {anteriorSismosAnio.anio}
                </p>
              )}
              {/* Subtitulo aparte (pedido de Valentina) con el total de SOLO
                  el ultimo año del rango, en vez de ir metido entre
                  parentesis al final de la linea de variacion de arriba
                  (antes "vs. 2024 (2025: 37)", dificil de leer de un
                  vistazo) -> ahora es su propia linea, y se muestra aunque
                  la variacion no se pueda calcular (ej. el año anterior
                  tuvo 0 candidatos, division por cero evitada mas arriba),
                  caso en el que antes no se mostraba ESTE numero tampoco. */}
              {ultimoSismosAnio && (
                <p className="text-[10px] text-terra-muted mt-0.5">
                  Solo en {ultimoSismosAnio.anio}: {formatearNumero(ultimoSismosAnio.sismosCandidatoInducido)} sismos
                </p>
              )}
            </>
          ) : (
            <p className="text-[11px] text-terra-muted mt-2">No aplica (no es cuenca de fractura).</p>
          )}
        </div>

        {/* Fila 2, columna 1: Agua inyectada rango (caja propia). "relative"
            para poder anclar el icono "i" (de donde sale esa agua, pedido de
            Valentina) arriba a la derecha. A diferencia de la caja de Sismos
            (columna DERECHA de la grilla, donde el tooltip default
            desplegandose a la izquierda entra sin problema), esta caja esta
            en la columna IZQUIERDA -> con align="right" (default) el
            tooltip se salia por el borde izquierdo de la pantalla, como
            reporto Valentina. align="left" lo despliega hacia la derecha,
            donde el resto de la grilla le deja lugar de sobra. */}
        <div className="relative rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
          <div className="absolute right-2.5 top-2.5">
            <IconoInfo
              align="left"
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
                  <IconoInfo align="left" texto="Piscina olímpica reglamentaria: 50 x 25 x 2 metros = 2.500 m³. Comparación de escala aproximada." />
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
              {velocidadActual.anio === ANIO_EN_CURSO && <NotaAnioEnCurso esPetroleo={esPetroleo} />}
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
              'sobre el último año disponible, no una proyección real.'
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

export default function HidrocarburosSidebar({ cuencasData, cargando, recurso, esTotalNacional, noticias, cargandoNoticias }) {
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

      <hr className="border-terra-border my-5" />

      {/* Noticias sobre fracking y sismos asociados -> mismo componente
          Noticias.jsx que usa Sidebar.jsx (Deforestacion), pero SIN
          distincion de cuenca (pedido de Valentina): un solo bloque fijo,
          igual sea cual sea la cuenca elegida en el TopBar, paginado de a 2
          en vez de los 4 que usa Deforestacion (porTanda=2). */}
      <Noticias titulo="Noticias destacadas" noticias={noticias} cargando={cargandoNoticias} paginar porTanda={2} />
    </aside>
  );
}
