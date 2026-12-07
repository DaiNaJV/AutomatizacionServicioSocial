"""Proceso 3. Cierre y liberación.

Entrada:  salida/2_horas/horas.csv (salida del proceso 2), entrada/evaluaciones.csv
Salida:   salida/3_liberacion/liberacion.csv y salida/3_liberacion/constancias/<folio>.pdf

Qué hace, sin que nadie intervenga:
  1. Abre el cierre cuando el estudiante tiene 500 horas Y ya pasaron 6 meses desde su inicio.
  2. Toma la evaluación de la dependencia (5 criterios de 1 a 4). Con promedio de 2 o más, libera.
  3. Genera la constancia en PDF con folio y código de verificación.
  4. Pasa a la oficina solo: evaluación baja, evaluación que no llega en 7 días o plazo máximo vencido.
"""
from __future__ import annotations

from datetime import timedelta

from comun import (CRITERIOS, Contexto, nivel, escribir_csv, fmt, guardar_bitacora, leer_csv, leer_fecha,
                   leer_numero, normalizar_control)
from pdf import codigo_verificacion, constancia

CARPETA = "3_liberacion"
COLUMNAS = ["control", "nombre", "programa", "dependencia", "horas_confirmadas", "fecha_inicio", "fecha_minima_fin",
            "fecha_cierre", "promedio_evaluacion", "estado", "folio", "codigo_verificacion", "motivo"]


def ejecutar(ctx: Contexto, horas: list[dict] | None = None) -> list[dict]:
    r = ctx.reglas
    if horas is None:
        horas = leer_csv(ctx.salida / "2_horas" / "horas.csv")

    evaluaciones = {}
    for i, ev in enumerate(leer_csv(ctx.entrada / "evaluaciones.csv"), start=2):
        control, fecha = normalizar_control(ev.get("control")), leer_fecha(ev.get("fecha"))
        notas = [leer_numero(ev.get(c)) for c in CRITERIOS]
        if not control or not fecha or any(n is None or n not in (1, 2, 3, 4) for n in notas):
            ctx.error("3", "evaluaciones.csv", i, control, "Evaluación incompleta: fecha, control y los 5 criterios con valor 1, 2, 3 o 4.")
            continue
        if fecha <= ctx.corte:
            evaluaciones[control] = {"fecha": fecha, "promedio": sum(notas) / len(notas), "comentario": ev.get("comentario", "")}

    carpeta_pdf = ctx.salida / CARPETA / "constancias"
    carpeta_pdf.mkdir(parents=True, exist_ok=True)
    resultado, consecutivo = [], 0
    for h in sorted(horas, key=lambda x: x["control"]):
        control, total = h["control"], float(h["horas_confirmadas"] or 0)
        inicio, fin_min, fin_max = leer_fecha(h["fecha_inicio"]), leer_fecha(h["fecha_minima_fin"]), leer_fecha(h["fecha_maxima_fin"])
        fila = {k: h.get(k, "") for k in COLUMNAS}
        if total < r["horas_requeridas"]:
            if fin_max and ctx.corte > fin_max:
                fila.update(estado="plazo_vencido", motivo=f"Venció el plazo máximo ({fmt(fin_max)}) con {total:g} h.")
                ctx.aviso("3", "oficina", "Oficina de Servicio Social", "", f"Plazo máximo vencido: {h['nombre']}", fila["motivo"], excepcion=True)
            else:
                fila.update(estado="en_servicio", motivo=f"Lleva {total:g} de {r['horas_requeridas']:g} h.")
            resultado.append(fila)
            continue
        meta = leer_fecha(h.get("fecha_meta_horas")) or ctx.corte
        apertura = max(meta, fin_min)
        if ctx.corte < fin_min:
            fila.update(estado="horas_completas", motivo=f"Completó las horas; el cierre se abre el {fmt(fin_min)} al cumplir el periodo mínimo.")
            resultado.append(fila)
            continue
        fila["fecha_cierre"] = apertura.isoformat()
        ev = evaluaciones.get(control)
        if not ev:
            dias = (ctx.corte - apertura).days
            if dias >= int(r["dias_escalar_evaluacion"]):
                fila.update(estado="evaluacion_pendiente", motivo=f"La dependencia no ha evaluado en {dias} días.")
                ctx.aviso("3", "oficina", "Oficina de Servicio Social", "", f"Evaluación sin respuesta: {h['nombre']}",
                          f"{h['dependencia']} no ha evaluado a {h['nombre']} en {dias} días. Registre la evaluación en su nombre.", excepcion=True)
            else:
                fila.update(estado="esperando_evaluacion", motivo=f"Si no llega, pasa a la oficina el {fmt(apertura + timedelta(days=int(r['dias_escalar_evaluacion'])))}.")
            ctx.aviso("3", "dependencia", h["dependencia"], h["correo_dependencia"], f"Evalúe a {h['nombre']}",
                      f"{h['nombre']} completó {total:g} horas y su periodo mínimo. Envíe su evaluación (5 criterios de 1 a 4) para liberar su servicio.")
            resultado.append(fila)
            continue
        fila["promedio_evaluacion"] = f"{ev['promedio']:.1f}"
        if ev["promedio"] < r["calificacion_minima"]:
            fila.update(estado="evaluacion_baja", motivo=f"Promedio {ev['promedio']:.1f} ({nivel(ev['promedio'])}). {ev['comentario']}")
            ctx.aviso("3", "oficina", "Oficina de Servicio Social", "", f"Evaluación no satisfactoria: {h['nombre']}",
                      f"{h['dependencia']} evaluó a {h['nombre']} con {ev['promedio']:.1f} de 4. Decida si se acredita.", excepcion=True)
            resultado.append(fila)
            continue
        consecutivo += 1
        folio = f"CL-{ctx.corte.year}-{consecutivo:04d}"
        codigo = codigo_verificacion(folio, control, ctx.corte.isoformat())
        (carpeta_pdf / f"{folio}.pdf").write_bytes(constancia({
            "folio": folio, "nombre": h["nombre"], "control": control, "carrera": h["carrera"], "programa": h["programa"],
            "dependencia": h["dependencia"], "periodo": f"{fmt(inicio)} al {fmt(max(ev['fecha'], apertura))}", "horas": f"{total:g}",
            "promedio": f"{ev['promedio']:.1f}", "fecha": fmt(ctx.corte), "codigo": codigo}))
        fila.update(estado="liberado", folio=folio, codigo_verificacion=codigo, motivo="")
        ctx.aviso("3", "estudiante", h["nombre"], h["correo"], "Tu servicio social quedó liberado",
                  f"Felicidades. Tu constancia {folio} (código {codigo}) está lista con {total:g} horas acreditadas.", evento=ctx.corte if ev["fecha"] >= ctx.corte - timedelta(days=7) else ev["fecha"])
        ctx.aviso("3", "dependencia", h["dependencia"], h["correo_dependencia"], f"{h['nombre']} concluyó su servicio social",
                  f"Gracias por su evaluación. Constancia emitida: {folio}.", evento=ev["fecha"])
        resultado.append(fila)

    escribir_csv(ctx.salida / CARPETA / "liberacion.csv", resultado, COLUMNAS)
    guardar_bitacora(ctx, CARPETA)
    return resultado
