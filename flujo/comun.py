"""Funciones comunes del flujo: reglas, fechas, lectura/escritura de CSV, errores y avisos.

Solo usa la biblioteca estándar de Python 3.12 (no hay que instalar nada en la nube).
"""
from __future__ import annotations

import csv
import os
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path

try:
    from zoneinfo import ZoneInfo
except ImportError:  # pragma: no cover
    ZoneInfo = None

# ---------------------------------------------------------------- Reglas
# Valores por omisión; se pueden cambiar en entrada/parametros.csv (clave,valor) sin tocar el código.
REGLAS_BASE = {
    "creditos_minimos": 70.0,          # restricción 1: % de créditos para iniciar
    "horas_requeridas": 500.0,         # restricción 2: horas de servicio social
    "meses_minimos": 6,                # restricción 2: periodo mínimo
    "meses_maximos": 24,               # periodo máximo
    "dias_aceptacion_tacita": 3,       # la dependencia no responde → se acepta sola
    "dias_confirmacion_tacita": 5,     # la dependencia no confirma un reporte normal → se confirma solo
    "horas_max_reporte": 250.0,        # más horas en un bimestre = dato inválido
    "horas_atipicas": 200.0,           # más horas = requiere confirmación expresa
    "dias_escalar_atipico": 10,        # reporte atípico sin confirmar → oficina
    "dias_sin_reporte_abandono": 75,   # 61 días del bimestre + 14 de gracia
    "dias_escalar_evaluacion": 7,      # cierre sin evaluación → oficina
    "calificacion_minima": 2.0,        # promedio mínimo de la evaluación (escala 1 a 4)
}
ESCALA = {4: "Excelente", 3: "Notable", 2: "Suficiente", 1: "Insuficiente"}


def nivel(promedio: float) -> str:
    """1.6 es Insuficiente (no llega a 2); 3.8 es Notable (no llega a 4)."""
    return ESCALA[max(1, min(4, int(promedio + 1e-9)))]
CRITERIOS = ["puntualidad", "calidad", "iniciativa", "equipo", "responsabilidad"]


@dataclass
class Contexto:
    """Todo lo que comparte una ejecución: carpetas, fecha de corte, reglas, errores y avisos."""
    entrada: Path
    salida: Path
    corte: date
    reglas: dict
    errores: list = field(default_factory=list)
    avisos: list = field(default_factory=list)

    def error(self, proceso: str, archivo: str, fila: int | str, dato: str, problema: str):
        self.errores.append({"proceso": proceso, "archivo": archivo, "fila": fila, "dato": dato, "problema": problema})

    def aviso(self, proceso: str, para: str, destinatario: str, correo: str, asunto: str, mensaje: str, excepcion: bool = False, evento=None):
        """para: estudiante | dependencia | oficina. excepcion=True si la oficina debe decidir.
        evento: fecha en que ocurrió algo ya resuelto (se reporta solo esa semana); sin fecha = pendiente (se reporta siempre)."""
        self.avisos.append({"proceso": proceso, "para": para, "destinatario": destinatario, "correo": correo,
                            "asunto": asunto, "mensaje": mensaje, "excepcion": "si" if excepcion else "no",
                            "fecha": self.corte.isoformat(), "evento": evento.isoformat() if evento else ""})


# ---------------------------------------------------------------- Fechas
def hoy_mexico() -> date:
    if ZoneInfo is not None:
        try:
            return datetime.now(ZoneInfo("America/Mexico_City")).date()
        except Exception:  # sin base de zonas horarias
            pass
    return (datetime.utcnow() - timedelta(hours=6)).date()


def leer_fecha(texto: str) -> date | None:
    texto = (texto or "").strip()
    for formato in ("%Y-%m-%d", "%d/%m/%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(texto, formato).date()
        except ValueError:
            continue
    return None


def sumar_meses(d: date, meses: int) -> date:
    mes = d.month - 1 + meses
    anio = d.year + mes // 12
    mes = mes % 12 + 1
    dias_mes = [31, 29 if (anio % 4 == 0 and (anio % 100 != 0 or anio % 400 == 0)) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1]
    return date(anio, mes, min(d.day, dias_mes))


def fmt(d: date | str | None) -> str:
    if not d:
        return ""
    if isinstance(d, str):
        d = leer_fecha(d)
    meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
    return f"{d.day} {meses[d.month - 1]} {d.year}"


def leer_numero(texto: str) -> float | None:
    try:
        return float(str(texto).strip().replace("%", "").replace(",", "."))
    except (TypeError, ValueError):
        return None


# ---------------------------------------------------------------- CSV
def leer_csv(ruta: Path) -> list[dict]:
    """Lee un CSV (UTF-8, con o sin BOM). Normaliza encabezados a minúsculas y quita espacios."""
    if not ruta.exists():
        return []
    with open(ruta, encoding="utf-8-sig", newline="") as f:
        filas = []
        for fila in csv.DictReader(f):
            filas.append({(k or "").strip().lower(): (v or "").strip() for k, v in fila.items()})
        return filas


def escribir_csv(ruta: Path, filas: list[dict], columnas: list[str]):
    ruta.parent.mkdir(parents=True, exist_ok=True)
    with open(ruta, "w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=columnas, extrasaction="ignore")
        w.writeheader()
        for fila in filas:
            w.writerow({c: fila.get(c, "") for c in columnas})


def normalizar_control(texto: str) -> str:
    return (texto or "").strip().upper().replace(" ", "")


# ---------------------------------------------------------------- Contexto
def crear_contexto(entrada: str | Path, salida: str | Path, corte: str | None = None) -> Contexto:
    entrada, salida = Path(entrada), Path(salida)
    reglas = dict(REGLAS_BASE)
    fecha_param = None
    for fila in leer_csv(entrada / "parametros.csv"):
        clave, valor = fila.get("clave", ""), fila.get("valor", "")
        if clave == "fecha_corte":
            fecha_param = leer_fecha(valor)
        elif clave in reglas and leer_numero(valor) is not None:
            reglas[clave] = type(reglas[clave])(leer_numero(valor))
    fecha = leer_fecha(corte or os.environ.get("FECHA_CORTE", "")) or fecha_param or hoy_mexico()
    return Contexto(entrada=entrada, salida=salida, corte=fecha, reglas=reglas)


COLUMNAS_ERRORES = ["proceso", "archivo", "fila", "dato", "problema"]
COLUMNAS_AVISOS = ["fecha", "evento", "proceso", "para", "destinatario", "correo", "asunto", "mensaje", "excepcion"]
DIAS_REPORTE = 7  # los avisos de hechos ya resueltos aparecen en los reportes durante una semana


def guardar_bitacora(ctx: Contexto, carpeta: str):
    """Cada proceso deja sus errores y avisos en su carpeta para que el paso final los junte."""
    escribir_csv(ctx.salida / carpeta / "errores.csv", ctx.errores, COLUMNAS_ERRORES)
    escribir_csv(ctx.salida / carpeta / "avisos.csv", ctx.avisos, COLUMNAS_AVISOS)
