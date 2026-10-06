import { useEffect } from 'react';

// Referencias en formato APA (fuentes_APA.docx). Los links van con target
// _blank para no perder el estado de la app al abrir la fuente.
const REFERENCIAS = [
  <>
    Hansen, M. C., Potapov, P. V., Moore, R., Hancher, M., Turubanova, S. A., Tyukavina, A., Thau, D., Stehman, S.
    V., Goetz, S. J., Loveland, T. R., Kommareddy, A., Egorov, A., Chini, L., Justice, C. O., & Townshend, J. R. G.
    (2013). High-resolution global maps of 21st-century forest cover change. <em>Science, 342</em>(6160), 850–853.{' '}
    <a
      href="https://doi.org/10.1126/science.1244693"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline"
    >
      https://doi.org/10.1126/science.1244693
    </a>
  </>,
  <>
    Laboratorio de Análisis Regional y Teledetección (LART-FAUBA), Instituto Nacional de Tecnología Agropecuaria
    (INTA), & Red Agroforestal Chaco Argentina (Redaf). (2024). <em>Colección 13.0: Desmontes en el Chaco Seco
    argentino (1976–2024)</em> [Conjunto de datos]. Monitoreo de Deforestación.{' '}
    <a
      href="https://www.monitoreodesmonte.com.ar/"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline"
    >
      https://www.monitoreodesmonte.com.ar/
    </a>
  </>,
  <>
    Ministerio de Ambiente y Desarrollo Sostenible de la Nación. (s.f.). <em>Monitoreo de la superficie de
    bosques</em>. Argentina.gob.ar.{' '}
    <a
      href="https://www.argentina.gob.ar/jefatura/turismo-y-ambiente/ambiente/recursos-naturales/monitoreo-de-la-superficie-de-bosques"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline break-all"
    >
      argentina.gob.ar/.../monitoreo-de-la-superficie-de-bosques
    </a>
  </>,
  <>
    NASA Langley Research Center, Prediction of Worldwide Energy Resources (POWER) Project. (s.f.). <em>POWER Data
    Access Viewer</em> [Conjunto de datos]. NASA.{' '}
    <a
      href="https://power.larc.nasa.gov/data-access-viewer/"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline"
    >
      https://power.larc.nasa.gov/data-access-viewer/
    </a>
  </>,
  <>
    Ministerio de Ambiente y Desarrollo Sostenible de la Nación, Dirección de Bosques. (2019, 2 de octubre).{' '}
    <em>Monitoreo de la superficie de bosque nativo: Región Bosque Andino Patagónico (BAP)</em> [Informe].
    Argentina.gob.ar.{' '}
    <a
      href="https://www.argentina.gob.ar/sites/default/files/monitoreo_de_la_superficie_de_bosque_nativo_bap_2_de_octubre_2019.pdf"
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline break-all"
    >
      argentina.gob.ar/.../monitoreo_de_la_superficie_de_bosque_nativo_bap_2_de_octubre_2019.pdf
    </a>
  </>,
];

// Modal de "Fuentes": referencias APA + el credito visual que exige la
// licencia CC BY 4.0 de Hansen/UMD/Google/USGS/NASA (no alcanza con la cita
// bibliografica - tiene que estar tambien en la interfaz, por eso el mismo
// credito corto se repite ademas sobre el mapa, en MapView) + el detalle de
// las transformaciones aplicadas al dato original, tambien exigido por la
// licencia al transformar el material.
export default function FuentesModal({ abierto, onCerrar }) {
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

        <div className="rounded-lg border border-terra-accent/50 bg-terra-card px-3.5 py-3 mt-4">
          <p className="text-[13px] font-semibold text-terra-accent">Source: Hansen/UMD/Google/USGS/NASA</p>
          <p className="text-[11px] text-terra-muted mt-1.5 leading-snug">
            Los datos de deforestación se basan en el dataset Global Forest Change (Hansen/UMD/Google/USGS/NASA),
            distribuido bajo licencia Creative Commons Attribution 4.0 International (CC BY 4.0). Este crédito se
            muestra también sobre el mapa. El dato original fue transformado antes de mostrarse acá — el detalle
            completo está más abajo, tal como exige la licencia al transformar el material.
          </p>
        </div>

        <h3 className="text-sm font-semibold mt-4">Referencias</h3>
        <div className="flex flex-col gap-3 mt-2">
          {REFERENCIAS.map((texto, i) => (
            <p key={i} className="text-[12px] text-terra-muted leading-snug pl-4 -indent-4">
              {texto}
            </p>
          ))}
        </div>

        <h3 className="text-sm font-semibold mt-5">Estimaciones regionales (Patagonia) en el dato oficial</h3>
        <p className="text-[12px] text-terra-muted mt-2 leading-snug">
          Chubut, Neuquén, Río Negro, Santa Cruz y Tierra del Fuego no tienen dato propio de UMSEF en 2007-2017 (ni
          anual ni en los totales únicos "2007-2011"/"2011-2013"). Para completarlas se usó el informe de monitoreo
          de la Región Bosque Andino Patagónico (BAP, 2019, ver Referencias), que publica un total único cada ~4
          años (2001-2005, 2005-2009, 2009-2013, 2013-2017) en vez de una cifra anual: ese total se repartió en
          partes iguales entre los años de cada período para estimar un valor por año. Son estimaciones, no
          mediciones anuales exactas — el sidebar lo aclara cada vez que una cifra oficial mostrada las incluye.
          Mendoza sigue sin dato en ese rango: ese informe no la incluye.
        </p>

        <h3 className="text-sm font-semibold mt-5">Procesamiento de las capas de Hansen/GFC (2024, v1.12)</h3>
        <p className="text-[12px] text-terra-muted mt-2 leading-snug">
          Se utilizaron tres capas ráster del dataset Global Forest Change, descargadas por mosaico geográfico
          (tiles de 10°×10°) desde storage.googleapis.com/earthenginepartners-hansen, con resolución nativa de 30
          metros por píxel:
        </p>
        <ul className="mt-2 flex flex-col gap-2 text-[12px] text-terra-muted leading-snug list-disc pl-4">
          <li>
            <strong className="text-terra-text">treecover2000:</strong> cobertura arbórea de referencia para el año
            2000 (0–100%). Se usó como línea base para filtrar falsos positivos: solo se consideró pérdida real en
            píxeles donde la cobertura original superaba el 30%.
          </li>
          <li>
            <strong className="text-terra-text">lossyear:</strong> año de detección de pérdida de cobertura arbórea,
            codificado como número entero (1 = 2001 … 24 = 2024). Es la capa principal de la que se deriva la
            deforestación anual mostrada en el mapa.
          </li>
          <li>
            <strong className="text-terra-text">datamask:</strong> máscara de tierra/agua/sin datos, usada para
            excluir cuerpos de agua y zonas sin información antes del cálculo final.
          </li>
        </ul>

        <p className="text-[12px] text-terra-muted mt-3 leading-snug">Procesamiento aplicado (QGIS + Python/GDAL):</p>
        <ul className="mt-2 flex flex-col gap-2 text-[12px] text-terra-muted leading-snug list-disc pl-4">
          <li>
            Recorte de cada tile a la provincia o grupo de provincias de interés, usando los límites administrativos
            del Instituto Geográfico Nacional (IGN) como máscara.
          </li>
          <li>
            Filtrado de falsos positivos: lossyear × (treecover2000 &gt; 30), para conservar solo pérdida detectada
            en zonas con cobertura arbórea real de base.
          </li>
          <li>
            Aplicación de la máscara de datos válidos: resultado anterior × (datamask = 1), para descartar agua y
            zonas sin datos.
          </li>
          <li>
            Agregación por unidad administrativa: para cada año y departamento, se contaron los píxeles de pérdida
            dentro de su contorno (estadísticas de zona) y se convirtieron a hectáreas (900 m² por píxel = 0,09 ha),
            usando Python (rasterio, rasterstats, geopandas).
          </li>
        </ul>

        <div className="rounded-lg border border-amber-500/40 bg-terra-card px-3.5 py-3 mt-4">
          <p className="text-[12px] text-terra-muted leading-snug">
            En Misiones y Corrientes, donde existe forestación comercial (pino/eucalipto) a gran escala, el dataset
            no distingue entre desmonte de bosque nativo y cosecha de plantación forestal, por lo que los totales
            de esas dos provincias son más altos que los reportados oficialmente por UMSEF (que mide exclusivamente
            bosque nativo bajo la Ley 26.331). Esta limitación aplica a los datos de ambas provincias.
          </p>
        </div>
      </div>
    </div>
  );
}
