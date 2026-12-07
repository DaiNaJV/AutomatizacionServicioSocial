"""Generador mínimo de PDF (una página, Helvetica) sin librerías externas, para la constancia de liberación."""
from __future__ import annotations

import hashlib


def _texto(s: str) -> str:
    s = str(s).replace("“", '"').replace("”", '"').replace("–", "-").replace("—", "-")
    s = s.encode("latin-1", "replace").decode("latin-1")
    return "(" + s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)") + ")"


def _partir(s: str, ancho: int) -> list[str]:
    lineas, linea = [], ""
    for palabra in str(s).split():
        if len(linea) + len(palabra) + 1 > ancho and linea:
            lineas.append(linea)
            linea = palabra
        else:
            linea = (linea + " " + palabra).strip()
    if linea:
        lineas.append(linea)
    return lineas


def constancia(datos: dict) -> bytes:
    """datos: folio, nombre, control, carrera, programa, dependencia, periodo, horas, promedio, fecha, codigo."""
    ops = []

    def t(x, y, tam, negrita, s, color="0.08 0.13 0.24"):
        ops.append(f"BT {color} rg /{'F2' if negrita else 'F1'} {tam} Tf {x} {y} Td {_texto(s)} Tj ET")

    ops.append("0.106 0.224 0.416 rg 0 742 612 50 re f")
    t(54, 770, 10, True, "Tecnológico Nacional de México, Campus Matehuala", "1 1 1")
    t(54, 755, 9, False, "Departamento de Gestión Tecnológica y Vinculación, Servicio Social", "0.85 0.89 0.95")
    t(54, 700, 19, True, "Constancia de liberación de servicio social")
    y = 664
    filas = [("Folio", datos["folio"]), ("Estudiante", datos["nombre"]), ("Número de control", datos["control"]),
             ("Carrera", datos["carrera"]), ("Programa", datos["programa"]), ("Dependencia", datos["dependencia"]),
             ("Periodo", datos["periodo"]), ("Horas acreditadas", f"{datos['horas']} horas"),
             ("Evaluación de la dependencia", f"{datos['promedio']} de 4")]
    for k, v in filas:
        t(54, y, 9, False, k, "0.36 0.41 0.5")
        t(210, y, 10.5, True, v)
        ops.append(f"0.86 0.89 0.93 RG 0.5 w 54 {y - 8} m 558 {y - 8} l S")
        y -= 24
    y -= 8
    for linea in _partir(f"Se hace constar que {datos['nombre']} concluyó su servicio social cumpliendo con las horas, "
                         f"el periodo mínimo y la evaluación satisfactoria de la dependencia receptora.", 92):
        t(54, y, 10, False, linea)
        y -= 14
    ops.append("q 0.99 -0.12 0.12 0.99 390 150 cm 0.12 0.48 0.31 RG 2.5 w 0 0 120 38 re S BT 0.12 0.48 0.31 rg /F2 15 Tf 15 13 Td (LIBERADO) Tj ET Q")
    ops.append("0.08 0.13 0.24 RG 0.7 w 54 142 m 300 142 l S")
    t(54, 128, 10, True, "Oficina de Servicio Social")
    t(54, 115, 8, False, f"Emitida automáticamente el {datos['fecha']}. Código de verificación {datos['codigo']}", "0.36 0.41 0.5")
    ops.append("0.86 0.89 0.93 RG 0.5 w 54 66 m 558 66 l S")
    t(54, 54, 7.5, False, "Documento generado por el flujo automático de Servicio Social. Prototipo académico sin validez oficial.", "0.45 0.5 0.58")
    stream = "\n".join(ops).encode("latin-1")
    objetos = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
               b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>",
               b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
               b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
               b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"]
    salida, posiciones = b"%PDF-1.4\n", []
    for i, obj in enumerate(objetos, start=1):
        posiciones.append(len(salida))
        salida += f"{i} 0 obj\n".encode() + obj + b"\nendobj\n"
    xref = len(salida)
    salida += f"xref\n0 {len(objetos) + 1}\n0000000000 65535 f \n".encode()
    salida += b"".join(f"{p:010d} 00000 n \n".encode() for p in posiciones)
    salida += f"trailer\n<< /Size {len(objetos) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode()
    return salida


def codigo_verificacion(*partes: str) -> str:
    return hashlib.sha256("|".join(partes).encode()).hexdigest()[:12].upper()
