import useEscapeToClose from '../hooks/useEscapeToClose';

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
    Secretaría de Energía de la Nación. (2026). <em>Shapefile de pozos</em>.{' '}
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
    Secretaría de Energía de la Nación. (2026). <em>Datos de fractura de pozos de hidrocarburos (Adjunto IV)</em>.{' '}
    <a
      href="https://datos.energia.gob.ar/"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline break-all"
    >
      datos.energia.gob.ar
    </a>
  </>,
  <>
    Secretaría de Energía de la Nación. (2026). <em>Producción de gas promedio diaria por cuenca</em>.{' '}
    <a
      href="https://datos.energia.gob.ar/"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline break-all"
    >
      datos.energia.gob.ar
    </a>
  </>,
  <>
    Secretaría de Energía de la Nación. (2026). <em>Producción de petróleo promedio diaria por yacimiento</em>.{' '}
    <a
      href="https://datos.energia.gob.ar/"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline break-all"
    >
      datos.energia.gob.ar
    </a>
  </>,
  <>
    Secretaría de Energía de la Nación. (2024). <em>Reservas de petróleo y gas al 31 de diciembre de 2024</em>.{' '}
    datos.gob.ar.{' '}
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
    European-Mediterranean Seismological Centre (EMSC). (2026). <em>SeismicPortal: FDSN Event Web Service</em>.{' '}
    <a
      href="https://www.seismicportal.eu/"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline break-all"
    >
      seismicportal.eu
    </a>
  </>,
];

export default function FuentesModalHidrocarburos({ abierto, onCerrar }) {
  useEscapeToClose(abierto, onCerrar);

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
          Secretaría de Energía de la Nación y de catálogos sismológicos internacionales abiertos.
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
        <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3 mt-5">
          <p className="text-[12px] font-medium text-terra-text">Sobre "Perdura aproximadamente hasta"</p>
          <p className="text-[11px] text-terra-muted mt-1.5 leading-snug">
            Es una proyección (reservas ÷ velocidad de producción actual), no un dato oficial. Asume que las
            reservas de petróleo están en miles de m³ y las de gas en millones de m³, y que la producción diaria de
            gas está en miles de m³/día (no millones, pese a que la columna de origen sugiere esa escala). Estas
            unidades no son una suposición sin confirmar: se validaron cruzando dos fuentes externas
            independientes. Para la convención "miles/millones" de las reservas, el seminario del IAE sobre
            categorías de reservas de la Secretaría de Energía usa exactamente esa escala en todos sus cuadros. Para
            la producción diaria de gas, se sumó la producción nacional de esta app en 2025 bajo el supuesto de
            "miles de m³/día" y dio ≈141,36 millones de m³/día, contra los ≈141,35 millones de m³/día que resultan
            del anuario 2025 de IAPG (51.591.018 miles de m³ en el año) — una coincidencia casi exacta; la lectura
            alternativa (millones de m³/día) da una cifra mayor a toda la producción mundial de gas, así que queda
            descartada. La misma verificación con petróleo (≈126.292 m³/día calculado contra ≈128.721 m³/día de
            IAPG) también cierra.
          </p>
        </div>
      </div>
    </div>
  );
}
