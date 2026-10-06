import { useEffect } from 'react';

// Referencias en formato APA, mismo patron que FuentesModal.jsx (Deforestacion).
// Fuente: documento "Fuentes de Datos - Mapa de Recursos Naturales de
// Argentina" (Valentina, 20/9/2026) - revisado antes de subir: se
// verificaron los DOI/URL que trae el documento (DOI del ISC Bulletin,
// dataset de reservas en datos.gob.ar, resource id del shapefile de pozos en
// datos.energia.gob.ar, endpoint FDSN de EMSC) y coinciden con la fuente
// real. Se dejo AFUERA la cita de International Seismological Centre (ISC)
// que traia el documento en la seccion de Sismicidad: el archivo que
// realmente alimenta el mapa (sismos_emsc_unificado.csv) solo tiene eventos
// con agencia_magnitud de la red que agrega EMSC (CSN, GFZ, NEIC, NSNA, SC4,
// EMSC...), sin ningun rastro de ISC, y el unico comentario en el codigo
// (hidrocarburos.js) dice "catalogo EMSC" a secas -> a confirmar con
// Valentina si el ISC se uso en algun paso previo no reflejado en el
// pipeline actual, antes de agregarlo.
const REFERENCIAS_HIDROCARBUROS = [
  <>
    Secretaría de Energía de la Nación. (2026). <em>Shapefile de pozos</em> [Conjunto de datos].{' '}
    <a
      href="http://datos.energia.gob.ar/dataset/c846e79c-026c-4040-897f-1ad3543b407c/resource/3fcda0c5-68aa-4f33-bbe2-0180e6dbeebe/download/shapefile-de-pozos.zip"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline break-all"
    >
      datos.energia.gob.ar/.../shapefile-de-pozos.zip
    </a>
  </>,
  <>
    Secretaría de Energía de la Nación. (2026). <em>Datos de fractura de pozos de hidrocarburos (Adjunto IV)</em>{' '}
    [Conjunto de datos]. datos.energia.gob.ar.
  </>,
  <>
    Secretaría de Energía de la Nación. (2026). <em>Producción de gas promedio diaria por cuenca</em> [Conjunto de
    datos]. datos.energia.gob.ar.
  </>,
  <>
    Secretaría de Energía de la Nación. (2026). <em>Producción de petróleo promedio diaria por yacimiento</em>{' '}
    [Conjunto de datos]. datos.energia.gob.ar.
  </>,
  <>
    Secretaría de Energía de la Nación. (2024). <em>Reservas de petróleo y gas al 31 de diciembre de 2024</em>{' '}
    [Conjunto de datos]. datos.gob.ar.{' '}
    <a
      href="https://datos.gob.ar/dataset/energia-reservas-petroleo-gas"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline break-all"
    >
      datos.gob.ar/dataset/energia-reservas-petroleo-gas
    </a>
  </>,
];

const REFERENCIAS_SISMICIDAD = [
  <>
    European-Mediterranean Seismological Centre. (2026). <em>SeismicPortal: FDSN Event Web Service</em> [Conjunto de
    datos].{' '}
    <a
      href="https://www.seismicportal.eu/fdsnws/event/1/query"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline break-all"
    >
      seismicportal.eu/fdsnws/event/1/query
    </a>
  </>,
];

const REFERENCIAS_CARTOGRAFIA = [
  <>
    Instituto Geográfico Nacional. (2023). <em>Sismos INPRES 2012-2023</em> [Conjunto de datos].{' '}
    <a
      href="https://riesgo.ign.gob.ar"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline"
    >
      riesgo.ign.gob.ar
    </a>
  </>,
];

// Sin URL/fecha exacta confirmada (aclarado en el documento fuente) -> se
// muestran como texto, sin link, con el mismo aviso que trae el documento
// original en vez de inventar una URL.
const FUENTES_PERIODISTICAS = [
  'Vaca Muerta News. (2026, 13 de agosto). Dos nuevos sismos cercanos a operaciones de Chevron en El Trapial.',
  'OPSur (Observatorio Petrolero Sur). (2026, junio). Vaca Muerta tembló 33 veces en el año.',
  'Tiempo Argentino. (2026, junio). Nota sobre el fallo judicial que ordenó a INPRES y SEGEMAR publicar registros de sismicidad, a raíz de un pedido de FARN.',
  'Comecuco. (2026, junio). Nota con declaraciones de Javier Grosso (OSI) sobre sismicidad 2025-2026.',
];

export default function FuentesModalHidrocarburos({ abierto, onCerrar }) {
  useEffect(() => {
    if (!abierto) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 px-4" onClick={onCerrar}>
      <div
        className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-xl border border-terra-border bg-terra-panel px-6 py-5 text-terra-text shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-base font-semibold">Fuentes y metodología</h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="shrink-0 flex h-7 w-7 items-center justify-center rounded-full border border-terra-border text-terra-muted hover:border-terra-accent hover:text-terra-accent transition-colors"
          >
            ✕
          </button>
        </div>

        <p className="text-[12px] text-terra-muted mt-4 leading-snug">
          Producción, reservas y sismicidad asociada a la fractura hidráulica: todos datos públicos oficiales de la
          Secretaría de Energía de la Nación y de catálogos sismológicos internacionales abiertos. No todas piden el
          mismo formato de cita: la Secretaría de Energía (datos.gob.ar) y el IGN piden citar la fuente, sin un
          formato obligatorio específico (política de datos abiertos del Estado, Decreto 117/2016); EMSC no tiene una
          forma de cita propia publicada, se cita en APA estándar; ISC sí tiene una forma de cita formal y obligatoria
          publicada en isc.ac.uk (con DOI incluido).
        </p>

        <h3 className="text-sm font-semibold mt-5">Hidrocarburos (Secretaría de Energía de la Nación)</h3>
        <div className="flex flex-col gap-3 mt-2">
          {REFERENCIAS_HIDROCARBUROS.map((texto, i) => (
            <p key={i} className="text-[12px] text-terra-muted leading-snug pl-4 -indent-4">
              {texto}
            </p>
          ))}
        </div>

        <h3 className="text-sm font-semibold mt-5">Sismicidad</h3>
        <div className="flex flex-col gap-3 mt-2">
          {REFERENCIAS_SISMICIDAD.map((texto, i) => (
            <p key={i} className="text-[12px] text-terra-muted leading-snug pl-4 -indent-4">
              {texto}
            </p>
          ))}
        </div>
        <div className="rounded-lg border border-amber-500/40 bg-terra-card px-3.5 py-3 mt-3">
          <p className="text-[11px] text-terra-muted leading-snug">
            El International Seismological Centre (ISC) también apareció listado como fuente en el documento base de
            esta sección, con su DOI de cita oficial (doi.org/10.31905/D808B830). No se incluye acá porque no
            encontramos rastro suyo en el archivo que realmente alimenta el mapa —los eventos ahí solo traen agencias
            de la red que agrega EMSC (CSN, GFZ, NEIC, NSNA, SC4)—, así que antes de sumarlo como fuente activa
            conviene confirmar si el ISC se usó en algún paso anterior que no quedó reflejado en los datos actuales.
          </p>
        </div>

        <h3 className="text-sm font-semibold mt-5">Geometría y cartografía base</h3>
        <div className="flex flex-col gap-3 mt-2">
          {REFERENCIAS_CARTOGRAFIA.map((texto, i) => (
            <p key={i} className="text-[12px] text-terra-muted leading-snug pl-4 -indent-4">
              {texto}
            </p>
          ))}
        </div>
        <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3 mt-3">
          <p className="text-[11px] text-terra-muted leading-snug">
            Esta capa (sismos sentidos, 2012–2021) quedó como complementaria: no forma parte de las capas que
            alimentan el mapa de Hidrocarburos ni ninguna de sus cajas de totales.
          </p>
        </div>

        <h3 className="text-sm font-semibold mt-5">Fuentes periodísticas (contexto, no datasets)</h3>
        <div className="flex flex-col gap-2 mt-2">
          {FUENTES_PERIODISTICAS.map((texto, i) => (
            <p key={i} className="text-[12px] text-terra-muted leading-snug pl-4 -indent-4">
              {texto}
            </p>
          ))}
        </div>
        <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3 mt-3">
          <p className="text-[11px] text-terra-muted leading-snug">
            Se usaron para validar cifras y armar la narrativa de la app, no alimentan ningún archivo final. Ninguna
            de estas cuatro exige un formato de cita académica formal, y todavía no tienen URL exacta ni autor
            confirmados (rara vez llevan firma individual en estos medios) — antes de citarlas formalmente conviene
            volver a la fuente y confirmar URL y fecha exacta.
          </p>
        </div>

        <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3 mt-5">
          <p className="text-[12px] font-medium text-terra-text">Sobre "Perdura aproximadamente hasta"</p>
          <p className="text-[11px] text-terra-muted mt-1.5 leading-snug">
            Es una proyección (reservas ÷ velocidad de producción actual), no un dato oficial. Asume que las
            reservas de petróleo están en miles de m³ y las de gas en millones de m³, y que la producción diaria de
            gas está en miles de m³/día (no millones, pese a que la columna de origen sugiere esa escala). Estas
            unidades ya no son una suposición sin confirmar: se validaron cruzando dos fuentes externas
            independientes. Para la convención "miles/millones" de las reservas, el seminario del IAE sobre
            categorías de reservas de la Secretaría de Energía usa exactamente esa escala en todos sus cuadros. Para
            la producción diaria de gas, se sumó la producción nacional de esta app en 2025 bajo el supuesto de
            "miles de m³/día" y dio ≈141,36 millones de m³/día, contra los ≈141,35 millones de m³/día que resultan
            del anuario 2025 de IAPG (51.591.018 miles de m³ en el año) — una coincidencia casi exacta; la lectura
            alternativa (millones de m³/día) da una cifra mayor a toda la producción mundial de gas, así que queda
            descartada. La misma verificación con petróleo (≈126.292 m³/día calculado contra ≈128.721 m³/día de
            IAPG) también cierra. Sigue siendo una proyección simple, no un dato oficial de la Secretaría de
            Energía.
          </p>
        </div>
      </div>
    </div>
  );
}
