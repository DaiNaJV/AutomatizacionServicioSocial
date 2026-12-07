"""Punto de entrada del flujo.

    python flujo/ejecutar.py todo                # los 3 procesos encadenados y los avisos
    python flujo/ejecutar.py 1                   # solo el proceso 1 (así corre en la nube, un trabajo por proceso)
    python flujo/ejecutar.py todo --fecha 2027-03-01 --entrada otra/carpeta --salida otra/salida

La fecha de corte es hoy (hora de la Ciudad de México), salvo que se indique con --fecha,
con la variable FECHA_CORTE o con fecha_corte en entrada/parametros.csv.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import avisos  # noqa: E402
import proceso1_inscripcion  # noqa: E402
import proceso2_horas  # noqa: E402
import proceso3_liberacion  # noqa: E402
from comun import crear_contexto  # noqa: E402

AQUI = Path(__file__).resolve().parent


def main(argv=None):
    ap = argparse.ArgumentParser(description="Flujo automático de Servicio Social (3 procesos encadenados)")
    ap.add_argument("paso", choices=["1", "2", "3", "avisos", "todo"])
    ap.add_argument("--entrada", default=str(AQUI / "entrada"))
    ap.add_argument("--salida", default=str(AQUI / "salida"))
    ap.add_argument("--fecha", default=None, help="Fecha de corte AAAA-MM-DD (por omisión, hoy)")
    a = ap.parse_args(argv)

    def ctx():
        return crear_contexto(a.entrada, a.salida, a.fecha)

    if a.paso in ("1", "todo"):
        c = ctx()
        exps = proceso1_inscripcion.ejecutar(c)
        print(f"[{c.corte}] Proceso 1: {len(exps)} solicitudes procesadas, {sum(e['estado'] == 'en_servicio' for e in exps)} en servicio, {len(c.errores)} errores de datos.")
    if a.paso in ("2", "todo"):
        c = ctx()
        hs = proceso2_horas.ejecutar(c)
        print(f"[{c.corte}] Proceso 2: {len(hs)} estudiantes en servicio, {sum(float(h['horas_confirmadas']) for h in hs):g} horas confirmadas, {len(c.errores)} errores de datos.")
    if a.paso in ("3", "todo"):
        c = ctx()
        lib = proceso3_liberacion.ejecutar(c)
        print(f"[{c.corte}] Proceso 3: {sum(x['estado'] == 'liberado' for x in lib)} liberados.")
    if a.paso in ("avisos", "todo"):
        c = ctx()
        resumen = avisos.generar_reportes(c)
        print(f"[{c.corte}] Avisos: {resumen['excepciones_para_la_oficina']} excepciones para la oficina, {resumen['decisiones_automaticas']} decisiones automáticas.")
        avisos.enviar_correos(c)
        avisos.publicar_issue(c)


if __name__ == "__main__":
    main()
