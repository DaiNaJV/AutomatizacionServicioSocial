"""Proceso 1. Inscripción.

Entrada:  entrada/solicitudes.csv, entrada/kardex.csv, entrada/programas.csv, entrada/respuestas_dependencias.csv
Salida:   salida/1_inscripcion/expedientes.csv  →  es la ENTRADA del proceso 2

Qué hace, sin que nadie intervenga:
  1. Valida cada solicitud contra el kárdex (existe, no está repetida, tiene el 70 % de créditos).
  2. Asigna un programa de su carrera con lugar libre (el más afín a su carrera y, en empate, el de más lugares).
  3. Avisa a la dependencia. Si la dependencia acepta, el servicio inicia ese día; si rechaza, se reasigna;
     si no responde en 3 días, se acepta sola (aceptación tácita).
  4. Calcula fecha de inicio, fecha mínima de término (6 meses) y máxima (24 meses).
"""
from __future__ import annotations

from datetime import timedelta

from comun import (Contexto, escribir_csv, guardar_bitacora, leer_csv, leer_fecha, leer_numero,
                   normalizar_control, sumar_meses, fmt)

CARPETA = "1_inscripcion"
COLUMNAS = ["control", "nombre", "carrera", "creditos", "correo", "fecha_solicitud", "estado", "motivo",
            "programa_id", "programa", "dependencia", "correo_dependencia", "fecha_asignacion",
            "forma_aceptacion", "fecha_inicio", "fecha_minima_fin", "fecha_maxima_fin"]


def cargar_programas(ctx: Contexto) -> list[dict]:
    programas = []
    for i, p in enumerate(leer_csv(ctx.entrada / "programas.csv"), start=2):
        cupo = leer_numero(p.get("cupo"))
        if not p.get("id") or cupo is None or cupo < 0:
            ctx.error("1", "programas.csv", i, p.get("id", ""), "Programa sin id o con cupo inválido; se ignora.")
            continue
        carreras = [c.strip().lower() for c in p.get("carreras", "").split(";") if c.strip()]
        programas.append({**p, "cupo": int(cupo), "carreras_lista": carreras, "ocupados": 0})
    return programas


def candidatos(programas: list[dict], carrera: str, excluir: set) -> list[dict]:
    carrera = carrera.strip().lower()
    libres = [p for p in programas if p["id"] not in excluir and p["ocupados"] < p["cupo"]
              and (not p["carreras_lista"] or carrera in p["carreras_lista"])]
    # 1) El programa más afín a su carrera (el que admite menos carreras), 2) el que tenga más lugares libres,
    # 3) en empate, el id menor. Así el resultado siempre es el mismo con los mismos datos.
    return sorted(libres, key=lambda p: (len(p["carreras_lista"]) or 99, -(p["cupo"] - p["ocupados"]), p["id"]))


def ejecutar(ctx: Contexto) -> list[dict]:
    r = ctx.reglas
    kardex = {}
    for i, k in enumerate(leer_csv(ctx.entrada / "kardex.csv"), start=2):
        control = normalizar_control(k.get("control"))
        creditos = leer_numero(k.get("creditos"))
        if not control or creditos is None or not (0 <= creditos <= 100):
            ctx.error("1", "kardex.csv", i, control or "(vacío)", "Fila del kárdex sin número de control o con créditos inválidos.")
            continue
        kardex[control] = {**k, "control": control, "creditos": creditos}
    programas = cargar_programas(ctx)
    prog_por_id = {p["id"]: p for p in programas}

    # Respuestas de las dependencias: la más reciente por estudiante y programa
    respuestas = {}
    for i, fila in enumerate(leer_csv(ctx.entrada / "respuestas_dependencias.csv"), start=2):
        control, fecha = normalizar_control(fila.get("control")), leer_fecha(fila.get("fecha"))
        decision = fila.get("decision", "").lower()
        if not control or not fecha or decision not in ("acepta", "rechaza"):
            ctx.error("1", "respuestas_dependencias.csv", i, control, "Respuesta incompleta: se requiere fecha, control y decisión acepta/rechaza.")
            continue
        if fecha > ctx.corte:
            continue  # todavía no ocurre
        respuestas.setdefault(control, []).append({"fecha": fecha, "programa_id": fila.get("programa_id", ""), "decision": decision, "motivo": fila.get("motivo", "")})

    solicitudes = []
    for i, s in enumerate(leer_csv(ctx.entrada / "solicitudes.csv"), start=2):
        control, fecha = normalizar_control(s.get("control")), leer_fecha(s.get("fecha"))
        if not control or not fecha:
            ctx.error("1", "solicitudes.csv", i, control or "(vacío)", "Solicitud sin número de control o con fecha inválida.")
            continue
        if fecha > ctx.corte:
            continue
        solicitudes.append((fecha, i, control))
    solicitudes.sort()

    expedientes, vistos = [], set()
    for fecha, fila, control in solicitudes:
        if control in vistos:
            ctx.error("1", "solicitudes.csv", fila, control, "Solicitud repetida; se conserva la primera.")
            continue
        vistos.add(control)
        k = kardex.get(control)
        if not k:
            ctx.error("1", "solicitudes.csv", fila, control, "El número de control no está en el kárdex.")
            continue
        exp = {"control": control, "nombre": k.get("nombre", ""), "carrera": k.get("carrera", ""), "creditos": f"{k['creditos']:g}",
               "correo": k.get("correo", ""), "fecha_solicitud": fecha.isoformat()}
        if k["creditos"] < r["creditos_minimos"]:
            falta = r["creditos_minimos"] - k["creditos"]
            exp.update(estado="rechazada", motivo=f"Tiene {k['creditos']:g} % de créditos; le faltan {falta:g} %.")
            ctx.aviso("1", "estudiante", exp["nombre"], exp["correo"], "Tu solicitud de servicio social no procede todavía",
                      f"Tu kárdex registra {k['creditos']:g} % de créditos y se requiere {r['creditos_minimos']:g} %. Podrás solicitarlo cuando completes el mínimo.", evento=fecha)
            expedientes.append(exp)
            continue

        # Asignación y respuesta de la dependencia (puede repetirse si una dependencia rechaza)
        excluir, fecha_asig = set(), fecha
        while True:
            opciones = candidatos(programas, exp["carrera"], excluir)
            if not opciones:
                exp.update(estado="sin_cupo", motivo="No hay programas con lugar para su carrera.", programa_id="", programa="", dependencia="", correo_dependencia="", fecha_asignacion="")
                ctx.aviso("1", "oficina", "Oficina de Servicio Social", "", f"Sin programa disponible: {exp['nombre']}",
                          f"{exp['nombre']} ({control}, {exp['carrera']}) cumple requisitos pero no hay lugares. Abra lugares o registre un programa.", excepcion=True)
                ctx.aviso("1", "estudiante", exp["nombre"], exp["correo"], "Tu solicitud está en espera de lugar",
                          "Cumples los requisitos, pero por ahora no hay lugares para tu carrera. La oficina ya fue avisada.")
                break
            p = opciones[0]
            p["ocupados"] += 1
            exp.update(programa_id=p["id"], programa=p.get("programa", ""), dependencia=p.get("dependencia", ""),
                       correo_dependencia=p.get("correo_responsable", ""), fecha_asignacion=fecha_asig.isoformat())
            resp = sorted([x for x in respuestas.get(control, []) if x["programa_id"] in ("", p["id"]) and x["fecha"] >= fecha_asig], key=lambda x: x["fecha"])
            if resp and resp[0]["decision"] == "rechaza":
                p["ocupados"] -= 1
                excluir.add(p["id"])
                ctx.aviso("1", "oficina", "Oficina de Servicio Social", "", f"Reasignación automática: {exp['nombre']}",
                          f"{p.get('dependencia')} no pudo recibir a {exp['nombre']} ({resp[0]['motivo'] or 'sin motivo'}); el sistema lo reasignó solo.", evento=resp[0]["fecha"])
                fecha_asig = resp[0]["fecha"]
                respuestas[control] = [x for x in respuestas.get(control, []) if x is not resp[0]]
                continue
            limite = fecha_asig + timedelta(days=int(r["dias_aceptacion_tacita"]))
            if resp and resp[0]["fecha"] <= limite:
                inicio, forma = resp[0]["fecha"], "expresa"
            elif ctx.corte >= limite:
                inicio, forma = limite, "tacita"
            else:
                exp.update(estado="esperando_aceptacion", motivo=f"Se acepta sola el {fmt(limite)} si la dependencia no responde.")
                ctx.aviso("1", "dependencia", p.get("dependencia", ""), p.get("correo_responsable", ""), f"Nuevo estudiante por aceptar: {exp['nombre']}",
                          f"{exp['nombre']} ({exp['carrera']}, {exp['creditos']} % de créditos) fue asignado a {p.get('programa')}. Si no responde, se acepta automáticamente el {fmt(limite)}.")
                break
            fin_min, fin_max = sumar_meses(inicio, int(r["meses_minimos"])), sumar_meses(inicio, int(r["meses_maximos"]))
            exp.update(estado="en_servicio", motivo="", forma_aceptacion=forma, fecha_inicio=inicio.isoformat(),
                       fecha_minima_fin=fin_min.isoformat(), fecha_maxima_fin=fin_max.isoformat())
            ctx.aviso("1", "estudiante", exp["nombre"], exp["correo"], "Tu servicio social inició",
                      f"Programa: {p.get('programa')} ({p.get('dependencia')}). Inicio: {fmt(inicio)}. Término mínimo: {fmt(fin_min)}. Envía tu reporte de horas cada dos meses.", evento=inicio)
            if forma == "tacita":
                ctx.aviso("1", "dependencia", p.get("dependencia", ""), p.get("correo_responsable", ""), f"{exp['nombre']} quedó aceptado",
                          f"Como no hubo respuesta en {int(r['dias_aceptacion_tacita'])} días, {exp['nombre']} quedó aceptado automáticamente y empezó el {fmt(inicio)}.", evento=inicio)
            break
        expedientes.append(exp)

    escribir_csv(ctx.salida / CARPETA / "expedientes.csv", expedientes, COLUMNAS)
    escribir_csv(ctx.salida / CARPETA / "ocupacion_programas.csv",
                 [{"programa_id": p["id"], "programa": p.get("programa"), "dependencia": p.get("dependencia"), "cupo": p["cupo"], "ocupados": p["ocupados"]} for p in programas],
                 ["programa_id", "programa", "dependencia", "cupo", "ocupados"])
    guardar_bitacora(ctx, CARPETA)
    return expedientes
