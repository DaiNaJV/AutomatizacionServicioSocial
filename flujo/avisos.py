"""Paso final: junta lo que produjeron los 3 procesos y entrega a cada interesado lo suyo.

  - Oficina de Servicio Social: salida/reportes/oficina.md (solo excepciones y resumen) + issue en GitHub.
  - Cada dependencia:           salida/reportes/dependencias/<dependencia>.md (sus pendientes).
  - Estudiantes:                salida/reportes/estudiantes.md (aviso individual de cada uno).
  - Correo (opcional):          si existen los secretos SMTP_*, se envía cada aviso por correo una sola vez.
"""
from __future__ import annotations

import json
import os
import re
import smtplib
import urllib.request
from email.message import EmailMessage
from pathlib import Path

from datetime import timedelta

from comun import COLUMNAS_AVISOS, COLUMNAS_ERRORES, DIAS_REPORTE, Contexto, escribir_csv, fmt, leer_csv, leer_fecha

CARPETAS = ["1_inscripcion", "2_horas", "3_liberacion"]


def _slug(texto: str) -> str:
    texto = texto.lower()
    for a, b in zip("áéíóúñü", "aeiounu"):
        texto = texto.replace(a, b)
    return re.sub(r"[^a-z0-9]+", "-", texto).strip("-")[:60] or "sin-nombre"


def _tabla(filas: list[dict], columnas: list[tuple[str, str]]) -> str:
    if not filas:
        return "_Sin registros._\n"
    enc = "| " + " | ".join(t for _, t in columnas) + " |\n|" + "---|" * len(columnas) + "\n"
    return enc + "".join("| " + " | ".join(str(f.get(c, "")).replace("|", "/") for c, _ in columnas) + " |\n" for f in filas)


def generar_reportes(ctx: Contexto) -> dict:
    avisos, errores = [], []
    for c in CARPETAS:
        avisos += leer_csv(ctx.salida / c / "avisos.csv")
        errores += leer_csv(ctx.salida / c / "errores.csv")
    # Solo lo pendiente y lo que pasó en la última semana (no se repiten avisos viejos cada día)
    desde = ctx.corte - timedelta(days=DIAS_REPORTE)
    avisos = [a for a in avisos if not a.get("evento") or (leer_fecha(a["evento"]) or ctx.corte) >= desde]
    escribir_csv(ctx.salida / "avisos.csv", avisos, COLUMNAS_AVISOS)
    escribir_csv(ctx.salida / "errores.csv", errores, COLUMNAS_ERRORES)

    expedientes = leer_csv(ctx.salida / "1_inscripcion" / "expedientes.csv")
    horas = leer_csv(ctx.salida / "2_horas" / "horas.csv")
    reportes = leer_csv(ctx.salida / "2_horas" / "reportes.csv")
    liberacion = leer_csv(ctx.salida / "3_liberacion" / "liberacion.csv")
    excepciones = [a for a in avisos if a["excepcion"] == "si"]
    decisiones_auto = (sum(1 for e in expedientes if e.get("estado") in ("en_servicio", "rechazada", "esperando_aceptacion")) +
                       sum(1 for r in reportes if r.get("forma") == "tacita") +
                       sum(1 for e in expedientes if e.get("forma_aceptacion") == "tacita") +
                       sum(1 for l in liberacion if l.get("estado") == "liberado"))
    resumen = {
        "fecha_corte": ctx.corte.isoformat(),
        "solicitudes_procesadas": len(expedientes),
        "solicitudes_rechazadas": sum(1 for e in expedientes if e.get("estado") == "rechazada"),
        "en_servicio": sum(1 for e in expedientes if e.get("estado") == "en_servicio"),
        "esperando_aceptacion": sum(1 for e in expedientes if e.get("estado") == "esperando_aceptacion"),
        "reportes_confirmados": sum(1 for r in reportes if r.get("estado") == "confirmado"),
        "reportes_confirmados_tacitamente": sum(1 for r in reportes if r.get("forma") == "tacita"),
        "horas_confirmadas": sum(float(h.get("horas_confirmadas") or 0) for h in horas),
        "liberados": sum(1 for l in liberacion if l.get("estado") == "liberado"),
        "excepciones_para_la_oficina": len(excepciones),
        "decisiones_automaticas": decisiones_auto,
        "errores_de_datos": len(errores),
    }
    (ctx.salida / "resumen.json").write_text(json.dumps(resumen, ensure_ascii=False, indent=2), encoding="utf-8")

    rep = ctx.salida / "reportes"
    (rep / "dependencias").mkdir(parents=True, exist_ok=True)
    for viejo in (rep / "dependencias").glob("*.md"):
        viejo.unlink()

    # Oficina: solo lo que necesita una decisión humana
    oficina = [f"# Reporte de la Oficina de Servicio Social, {fmt(ctx.corte)}\n",
               f"**{len(excepciones)} casos necesitan a la oficina.** Todo lo demás lo resolvió el flujo: "
               f"{decisiones_auto} decisiones automáticas en esta corrida.\n",
               "## Excepciones por atender\n",
               _tabla(excepciones, [("asunto", "Caso"), ("mensaje", "Detalle")]),
               "## Resumen\n",
               _tabla([{"k": "Solicitudes procesadas", "v": resumen["solicitudes_procesadas"]},
                       {"k": "Rechazadas por créditos", "v": resumen["solicitudes_rechazadas"]},
                       {"k": "En servicio", "v": resumen["en_servicio"]},
                       {"k": "Esperando aceptación de la dependencia", "v": resumen["esperando_aceptacion"]},
                       {"k": "Reportes confirmados (tácitos)", "v": f"{resumen['reportes_confirmados']} ({resumen['reportes_confirmados_tacitamente']})"},
                       {"k": "Horas confirmadas", "v": f"{resumen['horas_confirmadas']:g}"},
                       {"k": "Liberados con constancia", "v": resumen["liberados"]}], [("k", "Indicador"), ("v", "Valor")]),
               "## Constancias emitidas\n",
               _tabla([l for l in liberacion if l.get("estado") == "liberado"], [("folio", "Folio"), ("nombre", "Estudiante"), ("horas_confirmadas", "Horas"), ("promedio_evaluacion", "Evaluación"), ("codigo_verificacion", "Código")]),
               "## Datos con errores (no se procesaron)\n",
               _tabla(errores, [("archivo", "Archivo"), ("fila", "Fila"), ("dato", "Dato"), ("problema", "Problema")])]
    (rep / "oficina.md").write_text("\n".join(oficina), encoding="utf-8")

    # Dependencias: un archivo por dependencia con sus pendientes
    por_dep = {}
    for a in avisos:
        if a["para"] == "dependencia":
            por_dep.setdefault(a["destinatario"], []).append(a)
    for dep, lista in por_dep.items():
        texto = [f"# Pendientes de {dep}, {fmt(ctx.corte)}\n", "Responda por correo o en el archivo de respuestas; si no responde, el sistema aplica la regla indicada en cada aviso.\n",
                 _tabla(lista, [("asunto", "Aviso"), ("mensaje", "Detalle")])]
        (rep / "dependencias" / f"{_slug(dep)}.md").write_text("\n".join(texto), encoding="utf-8")

    # Estudiantes: un aviso por fila
    est = [a for a in avisos if a["para"] == "estudiante"]
    (rep / "estudiantes.md").write_text(f"# Avisos a estudiantes, {fmt(ctx.corte)}\n\n" +
                                        _tabla(est, [("destinatario", "Estudiante"), ("asunto", "Asunto"), ("mensaje", "Mensaje")]), encoding="utf-8")
    return resumen


def enviar_correos(ctx: Contexto) -> int:
    """Envía cada aviso una vez (se recuerdan en salida/enviados.csv). Sin secretos SMTP no hace nada."""
    host, usuario, clave = os.environ.get("SMTP_HOST"), os.environ.get("SMTP_USER"), os.environ.get("SMTP_PASSWORD")
    if not (host and usuario and clave):
        print("Correo: sin secretos SMTP configurados; los avisos quedan en salida/reportes.")
        return 0
    redirigir = os.environ.get("SMTP_REDIRIGIR_A", "")  # modo prueba: todo llega a un solo buzón
    oficina = os.environ.get("CORREO_OFICINA", usuario)
    ruta = ctx.salida / "enviados.csv"
    enviados = {f["clave"] for f in leer_csv(ruta)}
    nuevos = []
    with smtplib.SMTP(host, int(os.environ.get("SMTP_PORT", "587")), timeout=30) as s:
        s.starttls()
        s.login(usuario, clave)
        for a in leer_csv(ctx.salida / "avisos.csv"):
            destino = a["correo"] or (oficina if a["para"] == "oficina" else "")
            clave_aviso = f"{a['para']}|{a['destinatario']}|{a['asunto']}"
            if not destino or clave_aviso in enviados:
                continue
            m = EmailMessage()
            m["From"], m["To"] = usuario, redirigir or destino
            m["Subject"] = f"[Servicio Social] {a['asunto']}"
            m.set_content(f"{a['mensaje']}\n\n— Flujo automático de Servicio Social, TecNM Campus Matehuala"
                          + (f"\n\n(Modo prueba: destinatario real {destino})" if redirigir else ""))
            s.send_message(m)
            enviados.add(clave_aviso)
            nuevos.append({"clave": clave_aviso, "fecha": ctx.corte.isoformat()})
    escribir_csv(ruta, leer_csv(ruta) + nuevos, ["clave", "fecha"])
    print(f"Correo: {len(nuevos)} avisos enviados.")
    return len(nuevos)


def publicar_issue(ctx: Contexto) -> str:
    """Publica el reporte de la oficina como issue de GitHub (GitHub lo manda por correo a quien vigila el repo)."""
    token, repo = os.environ.get("GITHUB_TOKEN"), os.environ.get("GITHUB_REPOSITORY")
    if not (token and repo and os.environ.get("PUBLICAR_ISSUE") == "1"):
        return ""
    api = f"https://api.github.com/repos/{repo}"
    cab = {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json", "User-Agent": "flujo-servicio-social"}

    def llamar(metodo, url, datos=None):
        req = urllib.request.Request(url, method=metodo, headers=cab, data=json.dumps(datos).encode() if datos else None)
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.loads(r.read() or b"null")

    for viejo in llamar("GET", f"{api}/issues?state=open&labels=reporte-oficina&per_page=50") or []:
        llamar("PATCH", f"{api}/issues/{viejo['number']}", {"state": "closed"})
    cuerpo = (ctx.salida / "reportes" / "oficina.md").read_text(encoding="utf-8")
    nuevo = llamar("POST", f"{api}/issues", {"title": f"Reporte de la Oficina de Servicio Social, {fmt(ctx.corte)}", "body": cuerpo[:60000], "labels": ["reporte-oficina"]})
    print(f"Issue publicado: {nuevo.get('html_url')}")
    return nuevo.get("html_url", "")
