import useEscapeToClose from '../hooks/useEscapeToClose';

// Contenido basado en el documento "Marco Legal del Fracking y Protección
// Ambiental en Argentina" (Valentina, 6/10/2026). A pedido de Valentina se
// sacaron las afirmaciones que el documento original marcaba como no
// verificadas (provincias sin norma confirmada, vigencia incierta de
// ordenanzas, texto de la sentencia de 2026, cumplimiento del Decreto
// 1.483/2012, etc.), excepto lo referido a reformas legislativas en curso
// (la reforma 2026 de la Ley de Glaciares), que por tratarse de un proceso
// todavia abierto se mantiene aclarada como pendiente de promulgacion.

const LEYES_NACIONALES = [
  {
    numero: 'Ley 17.319',
    nombre: 'Hidrocarburos (1967)',
    anio: 1967,
    establece:
      'Régimen general de permisos y concesiones de hidrocarburos. Su art. 1 fue reformado por las leyes 24.145 y 26.197.',
    relevancia: 'Marco base de toda actividad petrolera.',
  },
  {
    numero: 'Ley 26.197',
    nombre: 'Transferencia de hidrocarburos a las provincias',
    anio: 2007,
    url: 'https://atm.mendoza.gov.ar/wp-content/uploads/2022/08/Ley_26197.pdf',
    establece:
      'Transfiere a las provincias los permisos y concesiones en su territorio, los cánones y la documentación técnica, legal y ambiental de las áreas. La Nación conserva el transporte interjurisdiccional o de exportación y la política energética federal.',
    relevancia: 'Explica por qué cada provincia controla el fracking en su territorio.',
  },
  {
    numero: 'Ley 27.007',
    nombre: 'Modificación de la Ley de Hidrocarburos',
    anio: 2014,
    url: 'https://www.marval.com/publicacion/el-congreso-nacional-sanciono-la-ley-que-modifica-la-ley-de-hidrocarburos-11875',
    establece:
      'Crea por ley la Concesión de Explotación No Convencional (35 años, incluye plan piloto de 5) y fija regalías generales de 12%.',
    relevancia: 'Es la única norma nacional que reconoce al no convencional; no contiene presupuestos mínimos ambientales propios.',
  },
  {
    numero: 'Ley 25.688',
    nombre: 'Aguas',
    anio: 2002,
    establece: 'Presupuestos mínimos para la gestión ambiental de aguas; cuencas como unidad de gestión.',
    relevancia: 'Relevante por el alto consumo de agua del fracking.',
  },
  {
    numero: 'Leyes 24.051 y 25.612',
    nombre: 'Residuos peligrosos e industriales',
    anio: 2002,
    establece: 'Régimen de residuos peligrosos (1991) e industriales (2002).',
    relevancia: 'Tratamiento del agua de retorno y de lodos de perforación.',
  },
  {
    numero: 'Ley 26.639',
    nombre: 'Glaciares, art. 6',
    anio: 2010,
    url: 'https://www.argentina.gob.ar/normativa/nacional/174117/texto',
    establece:
      'Prohíbe en glaciares y ambiente periglacial la exploración y explotación minera e hidrocarburífera, y la liberación de contaminantes.',
    relevancia: 'Protege cabeceras de cuenca andinas. Reformada en 2026 (ver abajo).',
  },
];
// Se sacaron de esta lista las leyes ambientales GENERALES que no son
// especificas de hidrocarburos/cuencas/fracking (25.675 General del
// Ambiente, 26.331 Bosques Nativos, 25.831/27.275 info publica, 27.566
// Escazu) -> pedido de Valentina, dejar solo lo directamente relacionado.
// Se mantienen Aguas (25.688) y Residuos (24.051/25.612) a pedido de
// Valentina por su relacion directa con el agua de retorno y los lodos de
// perforacion del fracking. Las de informacion publica (25.831, 27.275,
// Escazu) siguen mencionadas donde SI son especificas al tema: el parrafo
// "Normas invocadas" de la caja de Fallos mas abajo, que es sobre un fallo
// puntual de sismicidad del fracking, no una referencia general.

const NEUQUEN = [
  {
    numero: 'Decreto 1.483/2012',
    url: 'https://chequeado.com/ultimas-noticias/sapag-nosotros-tenemos-la-legislacion-ambiental-petrolera-mas-exigente-de-la-republica/',
    establece:
      'Normas y procedimientos para exploración y explotación de reservorios no convencionales: exige licencia ambiental previa, prohíbe usar aguas subterráneas potables, pide análisis físico-químicos del agua en 72 horas y obliga a tratar y reutilizar el agua de retorno.',
  },
  {
    numero: 'Ley 2.600 (29/8/2008)',
    url: 'https://aldiaargentina.microjuris.com/2017/07/05/ambiental-hidrocarburos-provincia-del-neuquen-medidas-de-resguardo-y-proteccion-ambiental-empresas-certificado-de-aptitud-ambiental-de-la-actividad-hidrocarburifera-obligatoriedad/',
    establece:
      'Crea el certificado de aptitud ambiental de la actividad hidrocarburífera, obligatorio para exploración, perforación, explotación, almacenamiento y transporte; se renueva cada año con inspección favorable. Modificada después por la Ley 3.067.',
  },
  {
    numero: 'Ley 1.875 y Decreto 2.656/99 (Anexo VII)',
    establece: 'Estándares ambientales y procedimientos de monitoreo para la actividad petrolera.',
  },
  {
    numero: 'Ley 899',
    establece: 'Código de Aguas provincial; regula el uso de agua en actividades extractivas.',
  },
];

const PROVINCIAS = [
  {
    provincia: 'Entre Ríos',
    situacion:
      'Ley 10.477 (sancionada el 26/4/2017) prohíbe la prospección, exploración y explotación de hidrocarburos por métodos no convencionales, incluida la fractura hidráulica. Además, 37 municipios se declararon libres de fracking entre 2013 y 2017.',
    estado: 'Vigente según Redalyc.',
    url: 'https://www.redalyc.org/journal/522/52272567005/52272567005.pdf',
    destacada: true,
  },
];

const FUENTES = [
  { texto: "Marval O'Farrell Mairal, sobre la Ley 27.007", url: 'https://www.marval.com/publicacion/el-congreso-nacional-sanciono-la-ley-que-modifica-la-ley-de-hidrocarburos-11875' },
  { texto: 'Ley 26.197 (texto, ATM Mendoza)', url: 'https://atm.mendoza.gov.ar/wp-content/uploads/2022/08/Ley_26197.pdf' },
  { texto: 'Ley 26.639 (Argentina.gob.ar)', url: 'https://www.argentina.gob.ar/normativa/nacional/174117/texto' },
  { texto: 'LM Neuquén, reforma de la Ley de Glaciares', url: 'https://mase.lmneuquen.com/mineria/argentina-reformo-la-ley-glaciares-137-votos-favor-abren-el-ambiente-periglacial-la-mineria-n1234460' },
  { texto: 'Chequeado, normativa ambiental de Neuquén', url: 'https://chequeado.com/ultimas-noticias/sapag-nosotros-tenemos-la-legislacion-ambiental-petrolera-mas-exigente-de-la-republica/' },
  { texto: 'Al Día Argentina, Ley 2.600 de Neuquén', url: 'https://aldiaargentina.microjuris.com/2017/07/05/ambiental-hidrocarburos-provincia-del-neuquen-medidas-de-resguardo-y-proteccion-ambiental-empresas-certificado-de-aptitud-ambiental-de-la-actividad-hidrocarburifera-obligatoriedad/' },
  { texto: 'Redalyc, prohibiciones provinciales y municipales', url: 'https://www.redalyc.org/journal/522/52272567005/52272567005.pdf' },
  { texto: 'Tiempo Argentino, fallo FARN contra INPRES y SEGEMAR', url: 'https://www.tiempoar.com.ar/ta_article/vaca-muerta-la-justicia-le-ordeno-al-estado-publicar-informacion-sobre-los-sismos-relacionados-con-el-fracking/' },
];

function Enlace({ href, children }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="text-terra-accent underline underline-offset-2 hover:no-underline"
    >
      {children}
    </a>
  );
}

// Modal de "Leyes" del modulo Hidrocarburos: linea de tiempo de la normativa
// nacional + un repaso provincia por provincia, misma estructura visual que
// LeyesModal.jsx (Deforestacion) y FuentesModalHidrocarburos.jsx (secciones
// con <h3>, cards y cajas ambar para salvedades).
export default function LeyesModalHidrocarburos({ abierto, onCerrar }) {
  useEscapeToClose(abierto, onCerrar);

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/60 px-4" onClick={onCerrar}>
      <div
        className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-xl border border-terra-border bg-terra-panel px-6 py-5 text-terra-text shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-base font-semibold">Leyes y normativa de hidrocarburos</h2>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="shrink-0 flex h-7 w-7 items-center justify-center rounded-full border border-terra-border text-terra-muted hover:border-terra-accent hover:text-terra-accent transition-colors"
          >
            ✕
          </button>
        </div>

        <p className="text-[13px] text-terra-muted mt-4 leading-snug">
          Argentina no tiene una ley nacional específica sobre fracking: lo regulan la ley de hidrocarburos (con la
          Ley 27.007 de 2014 que habilita el no convencional), las provincias dueñas del recurso (Ley 26.197) y los
          presupuestos mínimos ambientales de la Nación.
        </p>

        <h3 className="text-sm font-semibold mt-5">Leyes nacionales</h3>
        <p className="text-[12px] text-terra-muted mt-1 leading-snug">
          La Nación fija los presupuestos mínimos ambientales y la ley marco de hidrocarburos; las provincias, dueñas
          de los recursos, otorgan concesiones y controlan el ambiente en su territorio. No existe una ley nacional
          específica sobre fractura hidráulica.
        </p>
        <div className="flex flex-col gap-3 mt-3">
          {LEYES_NACIONALES.map((ley) => (
            <div key={ley.numero} className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[14px] font-semibold text-terra-accent">
                  {ley.url ? <Enlace href={ley.url}>{ley.numero}</Enlace> : ley.numero}
                </p>
                {ley.anio && <p className="text-[12px] text-terra-muted shrink-0">{ley.anio}</p>}
              </div>
              <p className="text-[13px] font-medium text-terra-text mt-0.5 leading-snug">{ley.nombre}</p>
              <p className="text-[12px] text-terra-muted mt-1.5 leading-snug">{ley.establece}</p>
              <p className="text-[12px] text-terra-muted/80 mt-1 leading-snug italic">{ley.relevancia}</p>
            </div>
          ))}
        </div>

        <div className="rounded-lg border border-amber-500/40 bg-terra-card px-3.5 py-3 mt-3">
          <p className="text-[13px] font-medium text-terra-text">Reforma de la Ley de Glaciares (2026)</p>
          <p className="text-[12px] text-terra-muted mt-1.5 leading-snug">
            El Senado aprobó la reforma el 27/2/2026 (40 votos a favor, 31 en contra) y Diputados el 9/4/2026 (137 a
            favor, 111 en contra, 3 abstenciones). Reemplaza las prohibiciones generales por evaluación caso por
            caso, traslada el control a las autoridades provinciales y protege solo glaciares con "funciones
            hídricas específicas" (<Enlace href="https://mase.lmneuquen.com/mineria/argentina-reformo-la-ley-glaciares-137-votos-favor-abren-el-ambiente-periglacial-la-mineria-n1234460">LM Neuquén</Enlace>
            ).
          </p>
        </div>

        <h3 className="text-sm font-semibold mt-5">Neuquén (Vaca Muerta)</h3>
        <p className="text-[12px] text-terra-muted mt-1 leading-snug">
          Neuquén regula el no convencional con un decreto propio de 2012 y una ley de certificación ambiental anual
          de 2008, sobre una base de normas hidrocarburíferas y de aguas más antiguas.
        </p>
        <div className="flex flex-col gap-3 mt-3">
          {NEUQUEN.map((norma) => (
            <div key={norma.numero} className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3">
              <p className="text-[14px] font-semibold text-terra-accent">
                {norma.url ? <Enlace href={norma.url}>{norma.numero}</Enlace> : norma.numero}
              </p>
              <p className="text-[12px] text-terra-muted mt-1.5 leading-snug">{norma.establece}</p>
            </div>
          ))}
        </div>
        <p className="text-[12px] text-terra-muted mt-2 leading-snug">
          Chequeado calificó como verdadera la afirmación del entonces gobernador Sapag de que Neuquén tiene una
          legislación ambiental petrolera más exigente que otras provincias australes; esa comparación es de 2013 y
          no mide el cumplimiento efectivo.
        </p>
        <div className="rounded-lg border border-amber-500/40 bg-terra-card px-3.5 py-3 mt-3">
          <p className="text-[13px] font-medium text-terra-text">Restricciones locales</p>
          <p className="text-[12px] text-terra-muted mt-1.5 leading-snug">
            La ordenanza 783/16 de Vista Alegre, que prohibía el fracking, fue anulada por el Tribunal Superior de
            Justicia provincial. Las ordenanzas de Junín de los Andes, Aluminé y Zapala (2015) tienen carácter
            simbólico y preventivo (
            <Enlace href="https://www.redalyc.org/journal/522/52272567005/52272567005.pdf">Redalyc</Enlace>).
          </p>
        </div>

        <h3 className="text-sm font-semibold mt-5">Otras provincias: prohibiciones y vacíos</h3>
        <p className="text-[12px] text-terra-muted mt-1 leading-snug">
          Entre Ríos es, por ahora, la única provincia con una prohibición de fractura hidráulica confirmada por ley.
          En el resto de las provincias con actividad rige su propia ley provincial de hidrocarburos y ambiente, más
          los presupuestos mínimos nacionales.
        </p>
        <div className="flex flex-col gap-3 mt-3">
          {PROVINCIAS.map((p) => (
            <div
              key={p.provincia}
              className={`rounded-lg border px-3.5 py-3 ${
                p.destacada ? 'border-terra-accent/50 bg-terra-card' : 'border-terra-border bg-terra-card'
              }`}
            >
              <p className="text-[14px] font-semibold text-terra-accent">{p.provincia}</p>
              <p className="text-[12px] text-terra-muted mt-1.5 leading-snug">{p.situacion}</p>
              <p className="text-[12px] text-terra-muted/80 mt-1 leading-snug italic">
                {p.url ? <Enlace href={p.url}>{p.estado}</Enlace> : p.estado}
              </p>
            </div>
          ))}
        </div>

        <h3 className="text-sm font-semibold mt-5">Fallos y acceso a la información</h3>
        <div className="rounded-lg border border-terra-border bg-terra-card px-3.5 py-3 mt-2">
          <p className="text-[12px] text-terra-muted leading-snug">
            El 5 de junio de 2026 la Sala II de la Cámara de Apelaciones en lo Contencioso Administrativo Federal
            ordenó al INPRES y al SEGEMAR publicar la información sísmica de la cuenca neuquina, en una demanda de la
            Fundación Ambiente y Recursos Naturales (FARN) (
            <Enlace href="https://www.tiempoar.com.ar/ta_article/vaca-muerta-la-justicia-le-ordeno-al-estado-publicar-informacion-sobre-los-sismos-relacionados-con-el-fracking/">
              Tiempo Argentino
            </Enlace>
            ).
          </p>
          <p className="text-[12px] text-terra-muted mt-2 leading-snug">
            <strong className="text-terra-text font-medium">Qué deben entregar:</strong> los registros completos de
            sismómetros desde 2012, los datos de todas las estaciones a menos de 100 km del límite de la cuenca
            neuquina y el catálogo con latitud, longitud, profundidad, hora y magnitud.
          </p>
          <p className="text-[12px] text-terra-muted mt-2 leading-snug">
            <strong className="text-terra-text font-medium">Normas invocadas:</strong> Ley 25.831 (información
            pública ambiental), Ley 27.275 (acceso a la información pública), Acuerdo de Escazú, Declaración
            Americana de Derechos y Deberes del Hombre, Convención Americana sobre Derechos Humanos y jurisprudencia
            de la Corte Suprema y de la Corte Interamericana.
          </p>
          <p className="text-[12px] text-terra-muted mt-2 leading-snug">
            <strong className="text-terra-text font-medium">Contexto que cita la nota:</strong> más de 644 eventos
            sísmicos desde que empezó el fracking en 2013 y 37 sismos a mediados de 2026, el doble del año anterior.
            Son cifras periodísticas y no coinciden con el conteo de este mapa (EMSC), que es un piso conservador.
          </p>
          <p className="text-[12px] text-terra-muted mt-2 leading-snug">
            Para el mapa, el fallo implica que el catálogo oficial hoy inaccesible podría publicarse y permitir
            contrastar los datos de EMSC.
          </p>
        </div>

        <h3 className="text-sm font-semibold mt-5">Fuentes</h3>
        <div className="flex flex-col gap-2 mt-2">
          {FUENTES.map((f, i) => (
            <p key={i} className="text-[13px] text-terra-muted leading-snug pl-4 -indent-4">
              <Enlace href={f.url}>{f.texto}</Enlace>
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}
