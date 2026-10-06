"""
Genera data/totales_oficiales.json a partir del Excel con los totales oficiales
UMSEF (Ministerio de Ambiente) que Valentina fue cargando a mano desde los
informes de monitoreo de bosque nativo.

Correr con: python scripts/build_totales_oficiales.py
(requiere openpyxl: pip install openpyxl)

Entrada esperada: data/fuentes/totales_oficiales_umsef_2007_2024.xlsx
  - Hoja unica, columna B = nombre de provincia, fila 1 = encabezados de
    columna (dos rangos multi-anio: "2007-2011" y "2011-2013", despues anios
    sueltos 2014..2024), ultima fila = "Totales (HA)" (NO se usa para el
    total nacional, ver mas abajo).
  - Puede tener celdas vacias: significa que no se encontro cifra oficial
    para esa provincia en ese periodo/anio (no es 0, es "sin dato").

Decisiones (confirmadas con Valentina):
  - El total nacional de cada anio/periodo SIEMPRE se recalcula sumando las
    provincias con dato de esa columna. No se usa la fila "Totales (HA)" del
    excel tal cual: en el original tenia el valor de 2022 pisado con el de
    2023 (copy-paste), y ademas viene incompleta para 2007-2017.
  - Catamarca 2018 y 2019 tienen el mismo valor exacto en el excel (1783 ha).
    Valentina pidio dejarlo TAL CUAL sin corregir hasta revisarlo ella misma
    contra la fuente -> este script no lo toca, solo lo deja anotado en
    "nota_catamarca_pendiente" de la salida.
  - Los dos periodos multi-anio (2007-2011, 2011-2013) NO se reparten por
    anio (seria inventar un promedio) -> quedan aparte en
    "periodos_historicos", solo como referencia/leyenda, y no se usan en el
    comparador anual de la app (que arranca en 2014 para dato oficial anual;
    para 2008-2013 el propio backend usa el dataset propio en su lugar, ver
    /api/totales-oficiales/rango).
  - El total nacional de un anio con provincias faltantes (2014-2017 les
    faltan 6 provincias patagonicas/centrales chicas en bosque) es una SUMA
    PARCIAL, no el total pais real -> queda marcado en "provincias_sin_dato"
    de ese anio para que la app pueda mostrar el aviso correspondiente.
  - Estimaciones regionales (Patagonia), agregadas para completar 2007-2017:
    ver PERIODOS_PATAGONIA mas abajo. Esas provincias quedan marcadas con
    "estimado": true (en "por_provincia") o listadas en
    "provincias_estimadas" (en "nacional") para que la app las distinga de
    un dato oficial anual exacto.
"""
import json
from pathlib import Path

import openpyxl

RAIZ = Path(__file__).resolve().parent.parent
EXCEL = RAIZ / "data" / "fuentes" / "totales_oficiales_umsef_2007_2024.xlsx"
SALIDA = RAIZ / "data" / "totales_oficiales.json"

# Nombre tal como esta escrito en el excel -> nombre canonico (mismo usado en
# frontend/public/limites-argentina.geojson, para que coincida si en algun
# momento se cruza con ese layer).
CANONICO = {
    "Buenos Aires": "Buenos Aires",
    "Catamarca": "Catamarca",
    "Chaco": "Chaco",
    "Chubut": "Chubut",
    "Córdoba": "Córdoba",
    "Corrientes": "Corrientes",
    "Entre Ríos": "Entre Ríos",
    "Formosa": "Formosa",
    "Jujuy": "Jujuy",
    "La Pampa": "La Pampa",
    "La Rioja": "La Rioja",
    "Mendoza": "Mendoza",
    "Misiones": "Misiones",
    "Neuquén": "Neuquén",
    "Rio Negro": "Río Negro",
    "Salta": "Salta",
    "San Juan": "San Juan",
    "San Luis": "San Luis",
    "Santa Cruz": "Santa Cruz",
    "Santa Fe": "Santa Fe",
    "Santiago de Estero": "Santiago del Estero",  # typo en el excel original (falta "l")
    "Tierra del Fuego": "Tierra del Fuego, Antártida e Islas del Atlántico Sur",
    "Tucumán": "Tucumán",
}

# --- Estimaciones regionales (Patagonia), para completar 2007-2017 --------
# Fuente: Ministerio de Ambiente y Desarrollo Sostenible de la Nacion -
# Direccion de Bosques, "Monitoreo de la superficie de bosque nativo. Region
# Bosque Andino Patagonico (BAP)" (2 de octubre de 2019):
# https://www.argentina.gob.ar/sites/default/files/monitoreo_de_la_superficie_de_bosque_nativo_bap_2_de_octubre_2019.pdf
#
# Ese informe no publica cifra anual: da un total unico cada ~4 anios
# (2001-2005, 2005-2009, 2009-2013, 2013-2017) para 5 provincias patagonicas
# (Chubut, Neuquen, Rio Negro, Santa Cruz, Tierra del Fuego). Hoy esas 5
# provincias no tienen NINGUN dato oficial en 2007-2017 (no estan en el
# excel principal, ni en los anios sueltos ni en los periodos "2007-2011"/
# "2011-2013"). A pedido de Valentina -aclarando ella misma que "no son
# cifras significativas", no reemplazan una medicion anual real- se reparte
# cada total en partes iguales entre los anios del periodo (total / cantidad
# de anios) para completar esas 5 provincias. Mendoza sigue sin dato: este
# informe no la incluye.
#
# El anio de borde compartido entre dos periodos consecutivos (2005, 2009,
# 2013) se asigna SIEMPRE al periodo que EMPIEZA ahi (ej. 2009 usa el
# promedio de "2009-2013", no el de "2005-2009") para no contarlo dos veces
# ni dejarlo afuera.
PERIODOS_PATAGONIA = {
    "2001-2005": {"Neuquén": 1586, "Rio Negro": 2330, "Chubut": 1933, "Santa Cruz": 24, "Tierra del Fuego": 865},
    "2005-2009": {"Neuquén": 689, "Rio Negro": 458, "Chubut": 5492, "Santa Cruz": 316, "Tierra del Fuego": 1231},
    "2009-2013": {"Neuquén": 5924, "Rio Negro": 1082, "Chubut": 3074, "Santa Cruz": 67, "Tierra del Fuego": 6428},
    "2013-2017": {"Neuquén": 2108, "Rio Negro": 70, "Chubut": 42098, "Santa Cruz": 102, "Tierra del Fuego": 346},
}
FUENTE_PATAGONIA = (
    "Ministerio de Ambiente y Desarrollo Sostenible de la Nacion - Direccion de Bosques. "
    "Monitoreo de la superficie de bosque nativo. Region Bosque Andino Patagonico (BAP) (2 de octubre de 2019)."
)
FUENTE_PATAGONIA_URL = (
    "https://www.argentina.gob.ar/sites/default/files/"
    "monitoreo_de_la_superficie_de_bosque_nativo_bap_2_de_octubre_2019.pdf"
)
ANIO_ESTIMACION_DESDE = 2007
ANIO_ESTIMACION_HASTA = 2017


def estimaciones_patagonia():
    """Lista de {anio, provincia, hectareas, periodo_fuente}: reparte cada
    total regional de PERIODOS_PATAGONIA en partes iguales entre los anios
    de su periodo (total / cantidad de anios del periodo), limitado a
    ANIO_ESTIMACION_DESDE..ANIO_ESTIMACION_HASTA. El anio de borde entre dos
    periodos se lo queda el periodo que EMPIEZA ahi (ver comentario arriba
    de PERIODOS_PATAGONIA)."""
    filas = []
    for periodo, provincias in PERIODOS_PATAGONIA.items():
        inicio, fin = (int(x) for x in periodo.split("-"))
        cantidad_anios = fin - inicio
        for anio in range(inicio + 1, fin + 1):
            if not (ANIO_ESTIMACION_DESDE <= anio <= ANIO_ESTIMACION_HASTA):
                continue
            for provincia_raw, total in provincias.items():
                filas.append(
                    {
                        "anio": str(anio),
                        "provincia": CANONICO[provincia_raw],
                        "hectareas": round(total / cantidad_anios, 2),
                        "periodo_fuente": periodo,
                    }
                )
    return filas


def main():
    if not EXCEL.exists():
        raise FileNotFoundError(
            f"No se encontro el excel en {EXCEL}. Poné ahí el archivo con los "
            "totales oficiales (mismo formato: provincia en columna B, "
            "encabezados de anio/periodo en la fila 1)."
        )

    wb = openpyxl.load_workbook(EXCEL, data_only=True)
    ws = wb.active

    filas = list(ws.iter_rows(min_row=1, max_row=ws.max_row, min_col=2, values_only=True))
    encabezado = filas[0][1:]
    datos = {fila[0]: fila[1:] for fila in filas[1:] if fila[0] and fila[0] != "Totales (HA)"}

    sin_mapear = set(datos.keys()) - set(CANONICO.keys())
    if sin_mapear:
        raise ValueError(
            f"Provincias del excel sin nombre canonico definido en CANONICO: {sin_mapear}. "
            "Agregalas al diccionario CANONICO de este script antes de correrlo de nuevo."
        )

    todas_canon = set(CANONICO.values())
    idx_anuales = {str(h): i for i, h in enumerate(encabezado) if isinstance(h, int)}
    idx_rangos = {h: i for i, h in enumerate(encabezado) if isinstance(h, str)}
    anios_anuales = sorted(idx_anuales.keys())

    por_provincia_anio = []
    for nombre_raw, valores in datos.items():
        canon = CANONICO[nombre_raw]
        for anio, idx in idx_anuales.items():
            v = valores[idx]
            if v is not None:
                por_provincia_anio.append({"anio": anio, "provincia": canon, "hectareas": v})

    # Estimaciones regionales (Patagonia, ver PERIODOS_PATAGONIA): para los
    # anios que YA son anuales reales en el excel (hoy 2007 y 2014-2024),
    # completan directamente las provincias que faltan ahi (Chubut, Neuquen,
    # Rio Negro, Santa Cruz, Tierra del Fuego), marcadas "estimado": true.
    # Para los anios que TODAVIA no son anuales (hoy 2008-2013, solo
    # cubiertos por los periodos multi-anio "2007-2011"/"2011-2013") NO se
    # agregan aca como si fueran anio suelto -> eso pisaria el mecanismo de
    # "recortar bordes" de unidadesOficialesResiduales en el backend (que
    # asume que un anio con dato anual reemplaza por completo al periodo, y
    # ahi solo cubriria estas 5 provincias chicas, no el total real del pais
    # de ese anio). Esos anios quedan aparte en
    # "estimaciones_patagonia_multianio" para que el backend los sume DENTRO
    # de la unidad multi-anio correspondiente en vez de como anio propio.
    reales = {(f["anio"], f["provincia"]) for f in por_provincia_anio}
    anios_anuales_set = set(anios_anuales)
    estimaciones_multianio = []
    for fila in estimaciones_patagonia():
        if fila["anio"] in anios_anuales_set:
            if (fila["anio"], fila["provincia"]) not in reales:
                por_provincia_anio.append({**fila, "estimado": True})
        else:
            estimaciones_multianio.append(fila)

    nacional = []
    for anio in anios_anuales:
        filas_anio = [f for f in por_provincia_anio if f["anio"] == anio]
        presentes = {f["provincia"]: f["hectareas"] for f in filas_anio}
        faltan = sorted(todas_canon - presentes.keys())
        estimadas = sorted(f["provincia"] for f in filas_anio if f.get("estimado"))
        nacional.append(
            {
                "anio": anio,
                "hectareas": round(sum(presentes.values()), 2),
                "provincias_sin_dato": faltan,
                "provincias_estimadas": estimadas,
            }
        )

    periodos_historicos = []
    for periodo, idx in idx_rangos.items():
        filas_periodo = [
            {"provincia": CANONICO[p], "hectareas": v[idx]} for p, v in datos.items() if v[idx] is not None
        ]
        faltan = sorted(todas_canon - {f["provincia"] for f in filas_periodo})
        periodos_historicos.append(
            {
                "periodo": periodo,
                "total_estimado": round(sum(f["hectareas"] for f in filas_periodo), 2),
                "por_provincia": filas_periodo,
                "provincias_sin_dato": faltan,
            }
        )

    salida = {
        "fuente": (
            "Datos oficiales UMSEF (Ministerio de Ambiente) cargados a mano por "
            "Valentina desde los informes de monitoreo de la superficie de bosque "
            "nativo, provincia por provincia."
        ),
        "nota_totales": (
            "El total nacional de cada anio es SIEMPRE la suma de las provincias "
            "con dato de ese anio en el excel, no un valor tomado de una fila "
            "aparte -> evita arrastrar errores de tipeo en un total ya cargado a mano."
        ),
        "nota_catamarca_pendiente": (
            "Catamarca 2018 y 2019 tienen el mismo valor exacto (1783 ha) en el "
            "excel fuente. A pedido de Valentina se dejo sin tocar, pendiente de "
            "que ella lo confirme contra el informe UMSEF original."
        ),
        "nota_estimaciones_patagonia": (
            "Chubut, Neuquen, Rio Negro, Santa Cruz y Tierra del Fuego no tienen dato "
            "oficial propio en 2007-2017 (ni anual ni en los periodos 2007-2011/"
            "2011-2013). Se completaron con una estimacion: el total de cada periodo "
            f"de {FUENTE_PATAGONIA} repartido en partes iguales entre sus anios. Son "
            "estimaciones, no mediciones anuales exactas -> quedan marcadas "
            "'estimado': true en por_provincia y listadas en provincias_estimadas de "
            "cada anio (o en estimaciones_patagonia_multianio para 2008-2013, que "
            "todavia no son anio suelto). Mendoza sigue sin dato: esa fuente no la "
            "incluye."
        ),
        "fuente_estimaciones_patagonia": FUENTE_PATAGONIA,
        "fuente_estimaciones_patagonia_url": FUENTE_PATAGONIA_URL,
        "anios_anuales_disponibles": anios_anuales,
        "nacional": nacional,
        "por_provincia": por_provincia_anio,
        "periodos_historicos": periodos_historicos,
        "estimaciones_patagonia_multianio": estimaciones_multianio,
    }

    SALIDA.write_text(json.dumps(salida, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Escrito {SALIDA}")
    print(f"Anios anuales: {len(anios_anuales)} | Filas provincia-anio: {len(por_provincia_anio)}")
    print(f"Periodos historicos (solo referencia): {[p['periodo'] for p in periodos_historicos]}")
    print(f"Estimaciones Patagonia multi-anio (2008-2013 hoy): {len(estimaciones_multianio)} filas")


if __name__ == "__main__":
    main()
