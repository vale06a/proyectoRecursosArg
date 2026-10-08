import { useEffect, useMemo, useState } from 'react';
import TopBar from './components/TopBar';
import Sidebar from './components/Sidebar';
import SidebarComparacion from './components/SidebarComparacion';
import MapView from './components/MapView';
import FuentesModal from './components/FuentesModal';
import LeyesModal from './components/LeyesModal';
import HidrocarburosSidebar from './components/HidrocarburosSidebar';
import MapaHidrocarburos from './components/MapaHidrocarburos';
import FuentesModalHidrocarburos from './components/FuentesModalHidrocarburos';
import LeyesModalHidrocarburos from './components/LeyesModalHidrocarburos';
import GraficoModal from './components/GraficoModal';
import GraficoModalHidrocarburos from './components/GraficoModalHidrocarburos';
import {
  getAnios,
  getDeforestacion,
  getDeforestacionRango,
  getTotales,
  getTotalesRango,
  getTotalesOficialesRango,
  getTemperaturas,
  getNoticias,
  getHidrocarburosCuencas,
  getHidrocarburosRango,
  getHidrocarburosPozos,
  getHidrocarburosSismos,
  getHidrocarburosNoticias,
} from './api/client';
import { normalizarProvincia } from './utils/normalizarProvincia';
import { mezclarArray } from './utils/mezclarArray';

export default function App() {
  // Modulo activo: Deforestacion o Hidrocarburos, mutuamente excluyentes
  // (ver selector en TopBar). Los dos datasets y sus pipelines se mantienen
  // separados a proposito (ver build-hidrocarburos.js) -> todo el estado de
  // Hidrocarburos vive aparte, mas abajo, y nunca se mezcla con el de
  // Deforestacion de esta seccion.
  const [modulo, setModulo] = useState('deforestacion');
  const [anios, setAnios] = useState([]);
  const [totales, setTotales] = useState(null);
  const [temperaturas, setTemperaturas] = useState(null);
  const [noticias, setNoticias] = useState(null);
  // Una sola provincia compartida: se usa tanto en el modo normal como en el
  // modo Comparacion (ahi lo unico que varia entre los dos paneles es el
  // año, no la provincia).
  const [provincia, setProvincia] = useState('Todas');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [geojson, setGeojson] = useState(null);
  const [cargandoMapa, setCargandoMapa] = useState(false);
  const [errorMapa, setErrorMapa] = useState(null);
  const [errorGeneral, setErrorGeneral] = useState(null);
  const [limites, setLimites] = useState(null);
  const [departamentos, setDepartamentos] = useState(null);
  const [mostrarFuentes, setMostrarFuentes] = useState(false);
  const [mostrarLeyes, setMostrarLeyes] = useState(false);
  const [mostrarGrafico, setMostrarGrafico] = useState(false);
  const [totalesRango, setTotalesRango] = useState(null);
  const [cargandoTotales, setCargandoTotales] = useState(false);
  const [totalesOficialesRango, setTotalesOficialesRango] = useState(null);
  const [cargandoOficiales, setCargandoOficiales] = useState(false);
  // Se incrementa SOLO cuando llega un geojson nuevo de verdad (fetch resuelto,
  // no abortado). react-leaflet no redibuja un <GeoJSON> ya montado cuando
  // cambia su prop "data" (su hook de actualizacion solo reacciona a cambios
  // de "style", ver GeoJSON.js de react-leaflet) - la unica forma de que
  // tome geometria/tooltips nuevos es remontarlo con un key distinto. Antes el
  // key se armaba con desde-hasta-provincia, que cambia en el mismo render en
  // que se toca el rango (o sea, ANTES de que el fetch resuelva) -> el
  // remontaje pasaba con el geojson viejo todavia en el estado, y como el key
  // no volvia a cambiar cuando el fetch terminaba, quedaba pegado mostrando
  // los datos de rango anterior.
  const [capaVersion, setCapaVersion] = useState(0);

  // --- Modo Comparacion: dos anios puntuales lado a lado, en vez del rango
  // acumulado. Mismo patron de capaVersion que arriba, uno por cada mapa,
  // para el mismo problema de remontaje de react-leaflet.
  const [modoComparacion, setModoComparacion] = useState(false);
  const [anioA, setAnioA] = useState('');
  const [anioB, setAnioB] = useState('');
  const [geojsonA, setGeojsonA] = useState(null);
  const [geojsonB, setGeojsonB] = useState(null);
  const [cargandoComparacionA, setCargandoComparacionA] = useState(false);
  const [cargandoComparacionB, setCargandoComparacionB] = useState(false);
  const [errorComparacionA, setErrorComparacionA] = useState(null);
  const [errorComparacionB, setErrorComparacionB] = useState(null);
  const [capaVersionA, setCapaVersionA] = useState(0);
  const [capaVersionB, setCapaVersionB] = useState(0);

  // --- Hidrocarburos: estado, efectos y dataset propios, separados por
  // completo de los de Deforestacion de arriba (ver
  // backend/scripts/build-hidrocarburos.js y backend/src/routes/hidrocarburos.js).
  // Filtro acordado: Cuenca (o "TODAS" -valor centinela- o una sola clave a
  // la vez, nunca una combinacion arbitraria) + rango hidroAnioA/hidroAnioB,
  // NUNCA por provincia -> la provincia es solo un dato mostrado dentro de la
  // ficha de cada cuenca, no una dimension de filtro ni de totales.
  const [cuencasHidro, setCuencasHidro] = useState([]); // TODAS (activas + en cero), para el mapa
  const [aniosHidro, setAniosHidro] = useState([]);
  const [cuencaSeleccionada, setCuencaSeleccionada] = useState('TODAS');
  const [recursoHidro, setRecursoHidro] = useState('petroleo');
  const [hidroAnioA, setHidroAnioA] = useState('');
  const [hidroAnioB, setHidroAnioB] = useState('');
  const [hidroPozos, setHidroPozos] = useState(null);
  const [hidroSismos, setHidroSismos] = useState(null);
  const [hidroCuencasData, setHidroCuencasData] = useState([]); // detalle (/rango) de la cuenca elegida, o de TODAS
  const [noticiasHidro, setNoticiasHidro] = useState(null);
  const [cargandoHidroInicial, setCargandoHidroInicial] = useState(false);
  const [cargandoHidroDetalle, setCargandoHidroDetalle] = useState(false);
  const [errorHidro, setErrorHidro] = useState(null);
  const [mostrarFuentesHidro, setMostrarFuentesHidro] = useState(false);
  const [mostrarLeyesHidro, setMostrarLeyesHidro] = useState(false);
  const [mostrarGraficoHidro, setMostrarGraficoHidro] = useState(false);

  // limites de provincias (IGN) como fondo de contexto - archivo estatico
  // opcional en public/limites-argentina.geojson, si no esta el mapa sigue
  // funcionando, solo que sin el contorno de fondo
  useEffect(() => {
    fetch('/limites-argentina.geojson')
      .then((res) => (res.ok ? res.json() : null))
      .then(setLimites)
      .catch(() => setLimites(null));
  }, []);

  // limites de departamentos: union de los ~189 departamentos que aparecen
  // en el dataset de deforestacion (2008-2024), para dibujar la subdivision
  // fina dentro de cada provincia (no cubre el pais entero, solo las zonas
  // con cobertura de datos)
  useEffect(() => {
    fetch('/departamentos.geojson')
      .then((res) => (res.ok ? res.json() : null))
      .then(setDepartamentos)
      .catch(() => setDepartamentos(null));
  }, []);

  // carga inicial: anios disponibles + totales precalculados
  useEffect(() => {
    Promise.all([
      getAnios(),
      getTotales(),
      getTemperaturas().catch(() => null),
      getNoticias().catch(() => null),
    ])
      .then(([listaAnios, totalesData, temperaturasData, noticiasData]) => {
        setAnios(listaAnios);
        setTotales(totalesData);
        setTemperaturas(temperaturasData);
        setNoticias(noticiasData);
        if (listaAnios.length) {
          // Rango por defecto al entrar: 2007-2024 (coincide con el arranque
          // de la cobertura oficial UMSEF cargada, ver
          // build_totales_oficiales.py) en vez de los extremos del dataset
          // propio (que arranca en 2001) -> si por algun motivo esos anios
          // no estuvieran disponibles, cae de vuelta a los extremos reales.
          setDesde(listaAnios.includes('2007') ? '2007' : listaAnios[0]);
          setHasta(listaAnios.includes('2024') ? '2024' : listaAnios[listaAnios.length - 1]);
          setAnioA(listaAnios[0]);
          setAnioB(listaAnios[listaAnios.length - 1]);
        }
      })
      .catch((err) => setErrorGeneral(err.message));
  }, []);

  // el mapa muestra la deforestacion ACUMULADA entre desde y hasta.
  // AbortController + cleanup: si desde/hasta cambian de nuevo antes de que
  // termine este pedido (por ej. el usuario mueve el rango rapido, o el pedido
  // del rango completo -mas pesado- tarda mas que uno de un rango chico pedido
  // despues), se cancela el pedido viejo para que su respuesta no llegue tarde
  // y pise en el mapa el resultado del rango que ya no esta seleccionado.
  useEffect(() => {
    if (!desde || !hasta) return;
    const controller = new AbortController();
    setCargandoMapa(true);
    setErrorMapa(null);
    getDeforestacionRango(desde, hasta, controller.signal)
      .then((data) => {
        setGeojson(data);
        setCapaVersion((v) => v + 1);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setErrorMapa(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargandoMapa(false);
      });
    return () => controller.abort();
  }, [desde, hasta]);

  // totales (nacional + por provincia) del MISMO rango desde-hasta que se le
  // pide al mapa, calculados en vivo por el backend en /api/totales/rango.
  // Reemplaza el calculo que antes se hacia en el frontend sumando filas de
  // totales.json: asi el sidebar refleja siempre el filtro de anios tal como
  // esta en los datos fuente, sin depender de correr "npm run build:totales"
  // de nuevo cuando cambian. Mismo cuidado con la carrera entre pedidos que en
  // el efecto de arriba.
  useEffect(() => {
    if (!desde || !hasta) return;
    const controller = new AbortController();
    setCargandoTotales(true);
    getTotalesRango(desde, hasta, controller.signal)
      .then(setTotalesRango)
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setErrorGeneral(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargandoTotales(false);
      });
    return () => controller.abort();
  }, [desde, hasta]);

  // totales OFICIALES (UMSEF) del mismo rango, para el recuadro de
  // comparacion. Mismo cuidado con la carrera entre pedidos.
  useEffect(() => {
    if (!desde || !hasta) return;
    const controller = new AbortController();
    setCargandoOficiales(true);
    getTotalesOficialesRango(desde, hasta, controller.signal)
      .then(setTotalesOficialesRango)
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setErrorGeneral(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargandoOficiales(false);
      });
    return () => controller.abort();
  }, [desde, hasta]);

  // --- Modo Comparacion: un fetch de anio puntual por mapa (A y B), solo
  // mientras el modo esta activo -> evita pedidos de mas cuando el usuario
  // nunca abre la comparacion. Mismo patron de AbortController + capaVersion
  // que el efecto del rango de arriba, para los mismos dos problemas (carrera
  // entre pedidos viejos/nuevos, y remontaje de react-leaflet con geometria
  // vieja si el key cambiara antes de que resuelva el fetch).
  useEffect(() => {
    if (!modoComparacion || !anioA) return;
    const controller = new AbortController();
    setCargandoComparacionA(true);
    setErrorComparacionA(null);
    getDeforestacion(anioA, controller.signal)
      .then((data) => {
        setGeojsonA(data);
        setCapaVersionA((v) => v + 1);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setErrorComparacionA(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargandoComparacionA(false);
      });
    return () => controller.abort();
  }, [modoComparacion, anioA]);

  useEffect(() => {
    if (!modoComparacion || !anioB) return;
    const controller = new AbortController();
    setCargandoComparacionB(true);
    setErrorComparacionB(null);
    getDeforestacion(anioB, controller.signal)
      .then((data) => {
        setGeojsonB(data);
        setCapaVersionB((v) => v + 1);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setErrorComparacionB(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargandoComparacionB(false);
      });
    return () => controller.abort();
  }, [modoComparacion, anioB]);

  // --- Hidrocarburos: carga inicial perezosa (resumen de cuencas + pozos +
  // sismos), solo la primera vez que se entra al modulo -> asi no se pide ese
  // geojson (mas pesado, pozos punto por punto) si el usuario nunca lo abre.
  useEffect(() => {
    if (modulo !== 'hidrocarburos' || cuencasHidro.length > 0) return;
    const controller = new AbortController();
    setCargandoHidroInicial(true);
    setErrorHidro(null);
    Promise.all([
      getHidrocarburosCuencas(controller.signal),
      getHidrocarburosPozos(controller.signal),
      getHidrocarburosSismos(controller.signal),
      getHidrocarburosNoticias(controller.signal).catch(() => null),
    ])
      .then(([resumen, pozos, sismos, noticiasData]) => {
        setCuencasHidro(resumen.cuencas);
        setAniosHidro(resumen.aniosDisponibles);
        setHidroPozos(pozos);
        setHidroSismos(sismos);
        setNoticiasHidro(noticiasData);
        if (resumen.aniosDisponibles?.length) {
          // Rango predeterminado 2009-2025 (pedido por Valentina): 2025 es el
          // ultimo año con datos completos, a diferencia del ultimo año de la
          // lista (2026), que todavia esta en curso (ver NotaAnioEnCurso en
          // HidrocarburosSidebar.jsx). El usuario puede igual extender el
          // rango hasta 2026 a mano desde el selector del TopBar. Si alguno
          // de los dos años no estuviera disponible, cae al comportamiento
          // anterior (primer/ultimo año de la lista) en vez de romperse.
          setHidroAnioA(resumen.aniosDisponibles.includes('2009') ? '2009' : resumen.aniosDisponibles[0]);
          setHidroAnioB(
            resumen.aniosDisponibles.includes('2025')
              ? '2025'
              : resumen.aniosDisponibles[resumen.aniosDisponibles.length - 1],
          );
        }
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setErrorHidro(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargandoHidroInicial(false);
      });
    return () => controller.abort();
  }, [modulo, cuencasHidro.length]);

  // detalle (produccion, reservas, agua, sismos, "perdura hasta") de la
  // cuenca elegida en el rango hidroAnioA-hidroAnioB -> o de TODAS las
  // cuencas activas si ese es el valor elegido en el TopBar (nunca una
  // combinacion arbitraria, ver cuencaSeleccionada). Mismo cuidado con
  // AbortController que en los efectos de Deforestacion de arriba.
  useEffect(() => {
    if (modulo !== 'hidrocarburos' || !hidroAnioA || !hidroAnioB) {
      setHidroCuencasData([]);
      return;
    }
    const claves =
      cuencaSeleccionada === 'TODAS' ? cuencasHidro.filter((c) => c.activa).map((c) => c.clave) : [cuencaSeleccionada];
    if (claves.length === 0) {
      setHidroCuencasData([]);
      return;
    }
    const controller = new AbortController();
    setCargandoHidroDetalle(true);
    Promise.all(claves.map((clave) => getHidrocarburosRango(clave, hidroAnioA, hidroAnioB, controller.signal)))
      .then(setHidroCuencasData)
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setErrorHidro(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setCargandoHidroDetalle(false);
      });
    return () => controller.abort();
  }, [modulo, cuencaSeleccionada, hidroAnioA, hidroAnioB, cuencasHidro]);

  // desde nunca puede quedar por delante de hasta, y viceversa
  const handleDesdeChange = (valor) => {
    setDesde(valor);
    if (hasta && Number(valor) > Number(hasta)) setHasta(valor);
  };
  const handleHastaChange = (valor) => {
    setHasta(valor);
    if (desde && Number(valor) < Number(desde)) setDesde(valor);
  };

  // hidroAnioA/hidroAnioB: mismo criterio que desde/hasta de arriba.
  const handleHidroAnioAChange = (valor) => {
    setHidroAnioA(valor);
    if (hidroAnioB && Number(valor) > Number(hidroAnioB)) setHidroAnioB(valor);
  };
  const handleHidroAnioBChange = (valor) => {
    setHidroAnioB(valor);
    if (hidroAnioA && Number(valor) < Number(hidroAnioA)) setHidroAnioA(valor);
  };

  const provincias = useMemo(() => {
    if (!totales) return [];
    return [...new Set(totales.por_provincia.map((r) => r.provincia))].sort();
  }, [totales]);

  // Solo las cuencas con actividad real (produccion o reservas) entran al
  // selector del TopBar -> las que estan en cero se siguen mostrando en el
  // mapa (pedido de Valentina, con color gris y tooltip al pasar el cursor)
  // pero no tiene sentido poder "filtrar" por algo sin datos.
  const cuencasHidroSelector = useMemo(() => cuencasHidro.filter((c) => c.activa), [cuencasHidro]);
  const cuencasConFractura = useMemo(() => cuencasHidro.filter((c) => c.tieneFractura), [cuencasHidro]);

  const { totalAcumulado, hectareasAnio } = useMemo(() => {
    if (!totalesRango) return { totalAcumulado: null, hectareasAnio: null };
    const fuente =
      provincia === 'Todas'
        ? totalesRango.nacional
        : totalesRango.por_provincia.find((r) => r.provincia === provincia);
    if (!fuente) return { totalAcumulado: 0, hectareasAnio: 0 };
    return { totalAcumulado: fuente.acumulado, hectareasAnio: fuente.anioHasta };
  }, [totalesRango, provincia]);

  const {
    oficialAcumulado,
    oficialAnioHasta,
    oficialAniosSinCobertura,
    oficialAniosParcial,
    oficialProvinciasParcial,
    oficialAnioHastaEsPropio,
    oficialAnioHastaUnidad,
    oficialAniosSinDatoOficial,
    oficialRangoAmpliado,
    oficialDesdeEfectivo,
    oficialHastaEfectivo,
    oficialUnidadesInvolucradas,
    oficialProvinciasEstimadas,
    oficialAniosEstimacion,
  } = useMemo(() => {
    if (!totalesOficialesRango) {
      return {
        oficialAcumulado: null,
        oficialAnioHasta: null,
        oficialAniosSinCobertura: [],
        oficialAniosParcial: [],
        oficialProvinciasParcial: [],
        oficialAnioHastaEsPropio: false,
        oficialAnioHastaUnidad: null,
        oficialAniosSinDatoOficial: [],
        oficialRangoAmpliado: false,
        oficialDesdeEfectivo: null,
        oficialHastaEfectivo: null,
        oficialUnidadesInvolucradas: [],
        oficialProvinciasEstimadas: [],
        oficialAniosEstimacion: [],
      };
    }
    const fuente =
      provincia === 'Todas'
        ? totalesOficialesRango.nacional
        : totalesOficialesRango.por_provincia.find((r) => r.provincia === provincia);
    return {
      oficialAcumulado: fuente ? fuente.acumulado : 0,
      oficialAnioHasta: fuente ? fuente.anioHasta : 0,
      oficialAniosSinCobertura: totalesOficialesRango.anios_sin_oficial,
      oficialAniosParcial: totalesOficialesRango.anios_con_cobertura_parcial,
      oficialProvinciasParcial: totalesOficialesRango.provincias_sin_dato_parcial,
      // Provincias completadas con una ESTIMACION (repartida de un informe
      // regional cada ~4 anios, ver PERIODOS_PATAGONIA en
      // build_totales_oficiales.py) en algun anio del rango mostrado, no una
      // medicion anual exacta -> el sidebar lo aclara aparte del aviso de
      // "sin dato" de arriba.
      oficialProvinciasEstimadas: totalesOficialesRango.provincias_estimadas_parcial || [],
      // Anios (dentro del rango pedido) en los que esa estimacion realmente
      // aplica -> pedido de Valentina: el aviso de mas abajo decia "estimacion
      // para 2007-2024" (el acumulado ENTERO mostrado) cuando en realidad la
      // Patagonia se estima solo hasta 2017 (desde 2018 ya es medicion anual
      // real). Mismo campo que ya devuelve el backend
      // (anios_con_estimacion en /api/totales-oficiales/rango), antes sin usar
      // en el frontend.
      oficialAniosEstimacion: totalesOficialesRango.anios_con_estimacion || [],
      // "Solo año {hasta}" en particular: si ESE anio puntual no tiene cifra
      // oficial anual (antes de 2014), el backend lo reemplaza por el dataset
      // propio (ver anio_hasta_fuente en /api/totales-oficiales/rango) -> el
      // sidebar usa esto para mostrar "Sin datos" en vez de ese numero
      // sustituido.
      oficialAnioHastaEsPropio: totalesOficialesRango.anio_hasta_fuente === 'propio',
      // "Solo año {hasta}" cuando ese anio puntual cae DENTRO de una unidad
      // multi-anio (ej. 2012 dentro de "2011-2013"): el backend ya amplio el
      // numero a la unidad completa (anio_hasta_fuente==='oficial_ampliado',
      // ver mas arriba) en vez de mostrar "Sin datos" -> este objeto
      // ({etiqueta, inicio, fin}) le dice al sidebar que rango representa en
      // verdad ese numero, para el titulo y el aviso de abajo (mismo patron
      // que oficialRangoAmpliado/oficialUnidadesInvolucradas, pero para el
      // recuadro de "Solo año", no el de "Acumulado").
      oficialAnioHastaUnidad: totalesOficialesRango.anio_hasta_unidad || null,
      // Anios del rango EFECTIVO (ver mas abajo) sin ningun dato oficial, ni
      // anual ni de unidad multi-anio -> ahi el Acumulado va "Sin datos".
      oficialAniosSinDatoOficial: totalesOficialesRango.anios_sin_dato_oficial || [],
      // Si el rango pedido corta a la mitad una unidad multi-anio (2008-2011
      // o 2011-2013), el backend amplia el Acumulado oficial para cubrir la
      // unidad entera -> estos campos le dicen al sidebar cual es el rango
      // que en verdad representa el numero que esta mostrando.
      oficialRangoAmpliado: !!totalesOficialesRango.oficial_rango_ampliado,
      oficialDesdeEfectivo: totalesOficialesRango.oficial_desde_efectivo,
      oficialHastaEfectivo: totalesOficialesRango.oficial_hasta_efectivo,
      oficialUnidadesInvolucradas: totalesOficialesRango.oficial_unidades_involucradas || [],
    };
  }, [totalesOficialesRango, provincia]);

  const geojsonFiltrado = useMemo(() => {
    if (!geojson) return null;
    if (provincia === 'Todas') return geojson;
    return {
      ...geojson,
      features: geojson.features.filter((f) => normalizarProvincia(f.properties?.provincia) === provincia),
    };
  }, [geojson, provincia]);

  // filtrado por provincia, igual que geojsonFiltrado de arriba, para cada
  // mapa del modo Comparacion -> usa la misma "provincia" compartida, solo
  // cambia el año entre los dos paneles.
  const geojsonAFiltrado = useMemo(() => {
    if (!geojsonA) return null;
    if (provincia === 'Todas') return geojsonA;
    return {
      ...geojsonA,
      features: geojsonA.features.filter((f) => normalizarProvincia(f.properties?.provincia) === provincia),
    };
  }, [geojsonA, provincia]);

  const geojsonBFiltrado = useMemo(() => {
    if (!geojsonB) return null;
    if (provincia === 'Todas') return geojsonB;
    return {
      ...geojsonB,
      features: geojsonB.features.filter((f) => normalizarProvincia(f.properties?.provincia) === provincia),
    };
  }, [geojsonB, provincia]);

  // hectareas de un anio puntual para el sidebar de Comparacion: salen de
  // "totales" (precalculado, ya cargado al inicio), nacional o de la
  // provincia compartida -> no hace falta pedirle nada nuevo al backend.
  const hectareasComparacionA = useMemo(() => {
    if (!totales || !anioA) return null;
    const fuente =
      provincia === 'Todas'
        ? totales.nacional.find((r) => r.anio === anioA)
        : totales.por_provincia.find((r) => r.anio === anioA && r.provincia === provincia);
    return fuente ? fuente.hectareas : 0;
  }, [totales, provincia, anioA]);

  const hectareasComparacionB = useMemo(() => {
    if (!totales || !anioB) return null;
    const fuente =
      provincia === 'Todas'
        ? totales.nacional.find((r) => r.anio === anioB)
        : totales.por_provincia.find((r) => r.anio === anioB && r.provincia === provincia);
    return fuente ? fuente.hectareas : 0;
  }, [totales, provincia, anioB]);

  // temperatura (media/maxima/minima) de un anio puntual, nacional o de una
  // provincia dada, buscando en "temperaturas" (precalculado, cargado al
  // inicio igual que "totales") -> no hace falta pedirle nada nuevo al
  // backend. Recibe la provincia como parametro para poder reusarla tanto en
  // el modo normal como en el modo Comparacion (misma "provincia" en ambos).
  const buscarTemperatura = (anio, provinciaSeleccionada) => {
    if (!temperaturas || !anio) return null;
    const fuente =
      provinciaSeleccionada === 'Todas'
        ? temperaturas.nacional.find((r) => r.anio === anio)
        : temperaturas.por_provincia.find((r) => r.anio === anio && r.provincia === provinciaSeleccionada);
    return fuente || null;
  };

  // temperatura del rango desde-hasta para el sidebar normal: el valor del
  // anio "hasta" (mismo criterio que "Solo año" de las hectareas) y la
  // variacion respecto de "desde" (temperatura en hasta menos temperatura en
  // desde, aunque no sean anios consecutivos).
  const { temperaturaHasta, temperaturaDesde, temperaturaVariacion } = useMemo(() => {
    const hastaData = buscarTemperatura(hasta, provincia);
    const desdeData = buscarTemperatura(desde, provincia);
    const variacion =
      hastaData && desdeData && desde !== hasta ? Math.round((hastaData.media - desdeData.media) * 10) / 10 : null;
    return { temperaturaHasta: hastaData, temperaturaDesde: desdeData, temperaturaVariacion: variacion };
  }, [temperaturas, provincia, desde, hasta]);

  // temperatura de cada anio puntual del modo Comparacion, con la misma
  // provincia compartida, mas la variacion entre ambos (mismo criterio que
  // variacionPct de hectareas en SidebarComparacion).
  const { temperaturaA, temperaturaB, temperaturaVariacionComparacion } = useMemo(() => {
    const dataA = buscarTemperatura(anioA, provincia);
    const dataB = buscarTemperatura(anioB, provincia);
    const variacion = dataA && dataB && anioA !== anioB ? Math.round((dataB.media - dataA.media) * 10) / 10 : null;
    return { temperaturaA: dataA, temperaturaB: dataB, temperaturaVariacionComparacion: variacion };
  }, [temperaturas, provincia, anioA, anioB]);

  // Noticias: para una provincia puntual, la lista precalculada tal cual; si
  // es "Todas", TODAS las noticias del pais, mezcladas al azar (el orden se
  // fija una sola vez por seleccion, no en cada render, porque useMemo solo
  // vuelve a correr si sus dependencias cambiaron -aca ni siquiera cambia con
  // desde/hasta o anioA/anioB, solo si cambia la provincia elegida o llegan
  // noticias nuevas-). Antes se cortaban a 4 aca mismo; pedido de Valentina,
  // ahora se mandan todas y es Noticias.jsx el que las va revelando de a 4
  // con el boton "Ver mas" (paginar=true, solo para "Todas" -ver
  // Sidebar.jsx/SidebarComparacion.jsx-, nunca para una provincia puntual).
  // Se usa la misma seleccion tanto en el modo normal como en el modo
  // Comparacion.
  const elegirNoticias = (provinciaSeleccionada) => {
    if (!noticias) return [];
    if (provinciaSeleccionada === 'Todas') {
      return mezclarArray(Object.values(noticias.por_provincia).flat());
    }
    return noticias.por_provincia[provinciaSeleccionada] || [];
  };

  const noticiasSeleccion = useMemo(() => elegirNoticias(provincia), [noticias, provincia]);

  // A diferencia de noticiasSeleccion (Deforestacion, por provincia), estas
  // van SIN distincion de cuenca -> pedido de Valentina, un solo bloque fijo
  // al final del sidebar de Hidrocarburos, igual para cualquier cuenca
  // elegida en el TopBar (no se filtran ni se mezclan al azar).
  const noticiasHidroSeleccion = noticiasHidro?.noticias || [];

  const mapa = (
    <MapView
      rangoLabel={`${desde}-${hasta}`}
      capaKey={`${capaVersion}-${provincia}`}
      geojson={geojsonFiltrado}
      limites={limites}
      departamentos={departamentos}
      cargando={cargandoMapa}
      error={errorMapa}
      activo={modulo !== 'hidrocarburos'}
    />
  );

  // El sidebar ya no se puede ocultar ni el mapa ocupar toda la ventana
  // (eso fue lo que hacia el viejo boton de "maximizar"): ahora el zoom del
  // mapa se maneja con los botones de lupa +/- dentro de cada MapView (ver
  // ControlesZoom en MapView.jsx), sin tapar topbar ni sidebar nunca.
  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden">
      <TopBar
            provincias={provincias}
            provincia={provincia}
            onProvinciaChange={setProvincia}
            anios={anios}
            desde={desde}
            hasta={hasta}
            onDesdeChange={handleDesdeChange}
            onHastaChange={handleHastaChange}
            modoComparacion={modoComparacion}
            onToggleComparacion={() => setModoComparacion((v) => !v)}
            anioA={anioA}
            anioB={anioB}
            onAnioAChange={setAnioA}
            onAnioBChange={setAnioB}
            onFuentesClick={() => (modulo === 'hidrocarburos' ? setMostrarFuentesHidro(true) : setMostrarFuentes(true))}
            onLeyesClick={() => (modulo === 'hidrocarburos' ? setMostrarLeyesHidro(true) : setMostrarLeyes(true))}
            onGraficoClick={() => (modulo === 'hidrocarburos' ? setMostrarGraficoHidro(true) : setMostrarGrafico(true))}
            modulo={modulo}
            onModuloChange={setModulo}
            cuencasHidro={cuencasHidroSelector}
            cuencaSeleccionada={cuencaSeleccionada}
            onCuencaChange={setCuencaSeleccionada}
            recurso={recursoHidro}
            onRecursoChange={setRecursoHidro}
            aniosHidro={aniosHidro}
            hidroAnioA={hidroAnioA}
            hidroAnioB={hidroAnioB}
            onHidroAnioAChange={handleHidroAnioAChange}
            onHidroAnioBChange={handleHidroAnioBChange}
          />
          <div className="flex flex-1 overflow-hidden">
            {/* Hidrocarburos y Deforestacion (esta ultima con o sin
                Comparacion) quedan SIEMPRE montados a la vez -> el que no
                esta activo se oculta con CSS ("hidden", display:none) en vez
                de desmontarse como antes. Cambiar de modulo desmontaba y
                volvia a montar todo un <MapContainer> de Leaflet entero
                (aunque el geojson ya estuviera en cache y no hiciera falta
                ningun pedido de red), lo que se sentia como una demora de
                mas o menos 1,5s -> con esto el cambio es instantaneo, a
                costa de mantener 2 mapas en memoria en vez de 1. No hace
                falta preservar el zoom/paneo de cuando quedo cada modulo
                (pedido de Valentina), asi que el mapa que se vuelve a
                mostrar siempre reencuadra su geojson actual (ver prop
                "activo" en MapView.jsx/MapaHidrocarburos.jsx). */}
            <div className={`flex flex-1 overflow-hidden ${modulo === 'hidrocarburos' ? '' : 'hidden'}`}>
              <HidrocarburosSidebar
                cuencasData={hidroCuencasData}
                cargando={cargandoHidroInicial || cargandoHidroDetalle}
                recurso={recursoHidro}
                esTotalNacional={cuencaSeleccionada === 'TODAS'}
                noticias={noticiasHidroSeleccion}
                cargandoNoticias={cargandoHidroInicial || !noticiasHidro}
              />
              <main className="flex-1">
                <MapaHidrocarburos
                  limites={limites}
                  pozosGeojson={hidroPozos}
                  sismosGeojson={hidroSismos}
                  cuencas={cuencasHidro}
                  cuencasSeleccionadas={cuencaSeleccionada === 'TODAS' ? [] : [cuencaSeleccionada]}
                  anioA={hidroAnioA}
                  anioB={hidroAnioB}
                  cargando={cargandoHidroInicial}
                  activo={modulo === 'hidrocarburos'}
                />
              </main>
            </div>
            <div className={`flex flex-1 overflow-hidden ${modulo === 'hidrocarburos' ? 'hidden' : ''}`}>
              {modoComparacion ? (
                <>
                  <SidebarComparacion
                    provincia={provincia}
                    anioA={anioA}
                    anioB={anioB}
                    hectareasA={hectareasComparacionA}
                    hectareasB={hectareasComparacionB}
                    cargando={!totales}
                    temperaturaA={temperaturaA}
                    temperaturaB={temperaturaB}
                    temperaturaVariacion={temperaturaVariacionComparacion}
                    cargandoTemperatura={!temperaturas}
                    noticias={noticiasSeleccion}
                    cargandoNoticias={!noticias}
                  />
                  <main className="flex-1 grid grid-cols-2 gap-px bg-terra-border overflow-hidden">
                    <MapView
                      rangoLabel={`año ${anioA}`}
                      titulo={`Año ${anioA}`}
                      capaKey={`comparacionA-${capaVersionA}-${provincia}`}
                      geojson={geojsonAFiltrado}
                      limites={limites}
                      departamentos={departamentos}
                      cargando={cargandoComparacionA}
                      error={errorComparacionA}
                      activo={modulo !== 'hidrocarburos'}
                    />
                    <MapView
                      rangoLabel={`año ${anioB}`}
                      titulo={`Año ${anioB}`}
                      capaKey={`comparacionB-${capaVersionB}-${provincia}`}
                      geojson={geojsonBFiltrado}
                      limites={limites}
                      departamentos={departamentos}
                      cargando={cargandoComparacionB}
                      error={errorComparacionB}
                      activo={modulo !== 'hidrocarburos'}
                    />
                  </main>
                </>
              ) : (
                <>
                  <Sidebar
                    provincia={provincia}
                    desde={desde || '—'}
                    hasta={hasta || '—'}
                    totalHectareasAcumulado={totalAcumulado}
                    hectareasAnio={hectareasAnio}
                    cargando={cargandoTotales || !totalesRango}
                    oficialTotalHectareasAcumulado={oficialAcumulado}
                    oficialHectareasAnio={oficialAnioHasta}
                    oficialAniosSinCobertura={oficialAniosSinCobertura}
                    oficialAniosParcial={oficialAniosParcial}
                    oficialProvinciasParcial={oficialProvinciasParcial}
                    oficialAnioHastaEsPropio={oficialAnioHastaEsPropio}
                    oficialAnioHastaUnidad={oficialAnioHastaUnidad}
                    oficialAniosSinDatoOficial={oficialAniosSinDatoOficial}
                    oficialRangoAmpliado={oficialRangoAmpliado}
                    oficialDesdeEfectivo={oficialDesdeEfectivo}
                    oficialHastaEfectivo={oficialHastaEfectivo}
                    oficialUnidadesInvolucradas={oficialUnidadesInvolucradas}
                    oficialProvinciasEstimadas={oficialProvinciasEstimadas}
                    oficialAniosEstimacion={oficialAniosEstimacion}
                    cargandoOficial={cargandoOficiales || !totalesOficialesRango}
                    temperaturaHasta={temperaturaHasta}
                    temperaturaDesde={temperaturaDesde}
                    temperaturaVariacion={temperaturaVariacion}
                    cargandoTemperatura={!temperaturas}
                    noticias={noticiasSeleccion}
                    cargandoNoticias={!noticias}
                  />
                  <main className="flex-1">{mapa}</main>
                </>
              )}
            </div>
          </div>

      {modulo === 'hidrocarburos' ? (
        <>
          <FuentesModalHidrocarburos abierto={mostrarFuentesHidro} onCerrar={() => setMostrarFuentesHidro(false)} />
          <LeyesModalHidrocarburos abierto={mostrarLeyesHidro} onCerrar={() => setMostrarLeyesHidro(false)} />
          <GraficoModalHidrocarburos
            abierto={mostrarGraficoHidro}
            onCerrar={() => setMostrarGraficoHidro(false)}
            cuencasConFractura={cuencasConFractura}
            cuencaInicial={cuencaSeleccionada}
            aniosHidro={aniosHidro}
          />
        </>
      ) : (
        <>
          <FuentesModal abierto={mostrarFuentes} onCerrar={() => setMostrarFuentes(false)} />
          <LeyesModal abierto={mostrarLeyes} onCerrar={() => setMostrarLeyes(false)} />
          <GraficoModal abierto={mostrarGrafico} onCerrar={() => setMostrarGrafico(false)} provinciaInicial={provincia} />
        </>
      )}

      {(errorGeneral || errorHidro) && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-md border border-terra-border bg-terra-panel px-4 py-2 text-sm text-red-400">
          {errorGeneral || errorHidro}
        </div>
      )}
    </div>
  );
}
