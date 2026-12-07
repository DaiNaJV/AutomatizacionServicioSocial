"""Proceso 2. Horas y reportes bimestrales.

Entrada:  salida/1_inscripcion/expedientes.csv (salida del proceso 1),
          entrada/reportes.csv, entrada/confirmaciones.csv
Salida:   salida/2_horas/horas.csv  →  es la ENTRADA del proceso 3

Qué hace, sin que nadie intervenga:
  1. Valida cada reporte (estudiante en servicio, fecha, periodo, horas entre 1 y 250, sin duplicados).
  2. Aplica la respuesta de la dependencia (confirma, ajusta o rechaza).
  3. Si la dependencia no responde en 5 días, confirma el reporte solo (confirmación tácita).
     Si el reporte tiene más de 200 horas es atípico: no se confirma solo y a los 10 días pasa a la oficina.
  4. Suma horas por estudiante y detecta posible abandono (75 días sin reportar).
"""
from __future__ import annotations

from datetime import timedelta

from comun import Contexto, escribir_csv, fmt, guardar_bitacora, leer_csv, leer_fecha, leer_numero, normalizar_control

CARPETA = "2_horas"
COLUMNAS_HORAS = ["control", "nombre", "correo", "carrera", "programa", "dependencia", "correo_dependencia", "fecha_inicio",
                  "fecha_minima_fin", "fecha_maxima_fin", "horas_confirmadas", "horas_pendientes", "reportes_confirmados",
                  "fecha_ultimo_reporte", "fecha_meta_horas", "estado"]
COLUMNAS_REPORTES = ["control", "periodo", "fecha", "horas", "horas_confirmadas", "estado", "forma", "fecha_decision", "nota"]


def ejecutar(ctx: Contexto, expedientes: list[dict] | None = None) -> list[dict]:
    r = ctx.reglas
    if expedientes is None:  # en la nube cada proceso es un trabajo aparte: lee la salida del anterior
        expedientes = leer_csv(ctx.salida / "1_inscripcion" / "expedientes.csv")
    activos = {e["control"]: e for e in expedientes if e.get("estado") == "en_servicio"}

    confirmaciones = {}
    for i, c in enumerate(leer_csv(ctx.entrada / "confirmaciones.csv"), start=2):
        control, fecha, periodo = normalizar_control(c.get("control")), leer_fecha(c.get("fecha")), leer_numero(c.get("periodo"))
        decision = c.get("decision", "").lower()
        if not control or not fecha or periodo is None or decision not in ("confirma", "ajusta", "rechaza"):
            ctx.error("2", "confirmaciones.csv", i, control, "Confirmación incompleta: se requiere fecha, control, periodo y decisión confirma/ajusta/rechaza.")
            continue
        if fecha <= ctx.corte:
            confirmaciones[(control, int(periodo))] = {"fecha": fecha, "decision": decision, "horas": leer_numero(c.get("horas_confirmadas")), "nota": c.get("nota", "")}

    reportes, vistos = [], {}
    filas = []
    for i, rep in enumerate(leer_csv(ctx.entrada / "reportes.csv"), start=2):
        filas.append((leer_fecha(rep.get("fecha")) or ctx.corte, i, rep))
    for fecha_orden, i, rep in sorted(filas, key=lambda x: (x[0], x[1])):
        control, fecha = normalizar_control(rep.get("control")), leer_fecha(rep.get("fecha"))
        periodo, horas = leer_numero(rep.get("periodo")), leer_numero(rep.get("horas"))
        if not fecha:
            ctx.error("2", "reportes.csv", i, control, "Fecha inválida.")
            continue
        if fecha > ctx.corte:
            continue
        exp = activos.get(control)
        if not exp:
            ctx.error("2", "reportes.csv", i, control, "El estudiante no tiene un servicio social activo.")
            continue
        if fecha < leer_fecha(exp["fecha_inicio"]):
            ctx.error("2", "reportes.csv", i, control, f"El reporte es anterior al inicio del servicio ({fmt(exp['fecha_inicio'])}).")
            continue
        if periodo is None or periodo < 1 or periodo != int(periodo):
            ctx.error("2", "reportes.csv", i, control, "Periodo inválido (debe ser 1, 2, 3...).")
            continue
        if horas is None or horas <= 0 or horas > r["horas_max_reporte"]:
            ctx.error("2", "reportes.csv", i, control, f"Horas inválidas ({rep.get('horas')}): deben estar entre 1 y {r['horas_max_reporte']:g}.")
            ctx.aviso("2", "estudiante", exp["nombre"], exp["correo"], "Tu reporte de horas no se pudo registrar",
                      f"El reporte del periodo {int(periodo)} trae {rep.get('horas')} horas; deben estar entre 1 y {r['horas_max_reporte']:g}. Envíalo de nuevo.", evento=fecha)
            continue
        clave = (control, int(periodo))
        if clave in vistos and vistos[clave]["estado"] != "rechazado":
            ctx.error("2", "reportes.csv", i, control, f"Reporte duplicado del periodo {int(periodo)}; se conserva el primero.")
            continue
        atipico = horas > r["horas_atipicas"]
        item = {"control": control, "periodo": int(periodo), "fecha": fecha.isoformat(), "horas": f"{horas:g}", "horas_confirmadas": "0",
                "estado": "por_confirmar", "forma": "", "fecha_decision": "", "nota": "atípico" if atipico else ""}
        conf = confirmaciones.get(clave)
        if conf and conf["fecha"] >= fecha:
            item["fecha_decision"] = conf["fecha"].isoformat()
            if conf["decision"] == "confirma":
                item.update(estado="confirmado", forma="expresa", horas_confirmadas=f"{horas:g}")
            elif conf["decision"] == "ajusta" and conf["horas"] is not None and 0 <= conf["horas"] <= r["horas_max_reporte"]:
                item.update(estado="confirmado", forma="ajustada", horas_confirmadas=f"{conf['horas']:g}", nota=conf["nota"] or f"Reportó {horas:g} h")
            else:
                item.update(estado="rechazado", forma="expresa", nota=conf["nota"] or "Rechazado por la dependencia")
                ctx.aviso("2", "estudiante", exp["nombre"], exp["correo"], f"Tu reporte {int(periodo)} fue rechazado",
                          f"La dependencia rechazó tu reporte del periodo {int(periodo)}: {item['nota']}. Envíalo de nuevo.", evento=conf["fecha"])
        elif not atipico and ctx.corte >= fecha + timedelta(days=int(r["dias_confirmacion_tacita"])):
            dia = fecha + timedelta(days=int(r["dias_confirmacion_tacita"]))
            item.update(estado="confirmado", forma="tacita", horas_confirmadas=f"{horas:g}", fecha_decision=dia.isoformat())
        elif atipico and ctx.corte >= fecha + timedelta(days=int(r["dias_escalar_atipico"])):
            ctx.aviso("2", "oficina", "Oficina de Servicio Social", "", f"Reporte atípico sin confirmar: {exp['nombre']}",
                      f"{exp['nombre']} reportó {horas:g} h en el periodo {int(periodo)} (más de {r['horas_atipicas']:g}) y {exp['dependencia']} no lo ha confirmado en {(ctx.corte - fecha).days} días.", excepcion=True)
        else:
            limite = fecha + timedelta(days=int(r["dias_escalar_atipico" if atipico else "dias_confirmacion_tacita"]))
            ctx.aviso("2", "dependencia", exp["dependencia"], exp["correo_dependencia"], f"Reporte por confirmar: {exp['nombre']}",
                      f"{exp['nombre']} reportó {horas:g} h del periodo {int(periodo)}. " +
                      (f"Son más horas de lo normal: confírmelas o ajústelas antes del {fmt(limite)}." if atipico else f"Si no responde, se confirma solo el {fmt(limite)}."))
        if item["estado"] == "confirmado":
            ctx.aviso("2", "estudiante", exp["nombre"], exp["correo"], f"Tu reporte {int(periodo)} quedó confirmado",
                      f"Se sumaron {item['horas_confirmadas']} horas" + (" (la dependencia no respondió en el plazo y se confirmó solo)." if item["forma"] == "tacita" else "."), evento=leer_fecha(item["fecha_decision"]))
        vistos[clave] = item
        reportes.append(item)

    horas_por_estudiante = []
    for control, exp in activos.items():
        propios = sorted([x for x in reportes if x["control"] == control], key=lambda x: x["fecha"])
        confirmadas = sum(float(x["horas_confirmadas"]) for x in propios if x["estado"] == "confirmado")
        pendientes = sum(float(x["horas"]) for x in propios if x["estado"] == "por_confirmar")
        ultimo = max([leer_fecha(x["fecha"]) for x in propios] + [leer_fecha(exp["fecha_inicio"])])
        # Día en que alcanzó la meta: fecha de decisión del reporte que completó las horas
        acumulado, meta = 0.0, ""
        for x in sorted([x for x in propios if x["estado"] == "confirmado"], key=lambda x: x["fecha_decision"]):
            acumulado += float(x["horas_confirmadas"])
            if acumulado >= r["horas_requeridas"] and not meta:
                meta = x["fecha_decision"]
        if confirmadas >= r["horas_requeridas"]:
            estado = "horas_completas"
        elif (ctx.corte - ultimo).days >= int(r["dias_sin_reporte_abandono"]):
            estado = "posible_abandono"
            ctx.aviso("2", "oficina", "Oficina de Servicio Social", "", f"Posible abandono: {exp['nombre']}",
                      f"{exp['nombre']} ({exp['dependencia']}) no ha enviado reportes desde el {fmt(ultimo)} ({(ctx.corte - ultimo).days} días). Lleva {confirmadas:g} h.", excepcion=True)
            ctx.aviso("2", "estudiante", exp["nombre"], exp["correo"], "No hemos recibido tu reporte de horas",
                      f"Tu último reporte fue el {fmt(ultimo)}. Envía tu reporte pendiente; la oficina ya fue avisada.")
        else:
            estado = "en_servicio"
            proximo = ultimo + timedelta(days=61)
            if 0 <= (proximo - ctx.corte).days <= 7:
                ctx.aviso("2", "estudiante", exp["nombre"], exp["correo"], "Se acerca tu reporte de horas",
                          f"Tu siguiente reporte bimestral vence alrededor del {fmt(proximo)}. Llevas {confirmadas:g} de {r['horas_requeridas']:g} horas.")
        horas_por_estudiante.append({**{k: exp.get(k, "") for k in COLUMNAS_HORAS}, "horas_confirmadas": f"{confirmadas:g}", "horas_pendientes": f"{pendientes:g}",
                                     "reportes_confirmados": sum(1 for x in propios if x["estado"] == "confirmado"),
                                     "fecha_ultimo_reporte": ultimo.isoformat(), "fecha_meta_horas": meta, "estado": estado})

    escribir_csv(ctx.salida / CARPETA / "reportes.csv", reportes, COLUMNAS_REPORTES)
    escribir_csv(ctx.salida / CARPETA / "horas.csv", horas_por_estudiante, COLUMNAS_HORAS)
    guardar_bitacora(ctx, CARPETA)
    return horas_por_estudiante
