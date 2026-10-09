// Combina el detalle de varias cuencas (llega un array, por ejemplo con
// "Todas" elegida en el TopBar) en UN solo objeto con la misma forma que
// devuelve /hidrocarburos/rango para una cuenca puntual. Usado por
// HidrocarburosSidebar.jsx (ficha de "Total nacional") y por
// GraficoModalHidrocarburos.jsx (opcion "Todas" del grafico) -> misma
// logica de agregacion en los dos lugares, nunca duplicada.
export default function agregarTotalNacional(cuencasData) {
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

