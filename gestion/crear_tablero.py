"""Crea en GitHub los hitos y un issue por paquete de la EDT (gestion/tablero.csv).

Lo ejecuta el flujo .github/workflows/tablero.yml (botón "Run workflow" en la pestaña Actions).
Es seguro correrlo varias veces: no duplica hitos ni issues; actualiza horas y estado.
"""
import csv
import json
import os
import urllib.request
from pathlib import Path

API = f"https://api.github.com/repos/{os.environ['GITHUB_REPOSITORY']}"
CAB = {"Authorization": f"Bearer {os.environ['GITHUB_TOKEN']}", "Accept": "application/vnd.github+json", "User-Agent": "tablero"}
HITOS = {"Revisión 0": "2026-11-30T23:59:00Z", "Revisión 1": "2026-12-02T23:59:00Z", "Revisión 2": "2026-12-04T23:59:00Z", "Entrega": "2026-12-07T13:00:00Z"}


def api(metodo, ruta, datos=None):
    req = urllib.request.Request(API + ruta, method=metodo, headers=CAB, data=json.dumps(datos).encode() if datos else None)
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read() or b"null")


def main():
    for nombre, color in (("paquete-edt", "1B396A"), ("gestion", "5B677D"), ("producto", "1D7348")):
        try:
            api("POST", "/labels", {"name": nombre, "color": color})
        except Exception:
            pass
    hitos = {m["title"]: m["number"] for m in api("GET", "/milestones?state=all&per_page=100")}
    for titulo, fecha in HITOS.items():
        if titulo not in hitos:
            hitos[titulo] = api("POST", "/milestones", {"title": titulo, "due_on": fecha})["number"]
    existentes = {}
    pagina = 1
    while True:
        lote = api("GET", f"/issues?state=all&labels=paquete-edt&per_page=100&page={pagina}")
        if not lote:
            break
        existentes.update({i["title"]: i["number"] for i in lote})
        pagina += 1
    ruta = Path(__file__).with_name("tablero.csv")
    for fila in csv.DictReader(open(ruta, encoding="utf-8")):
        titulo = f"{fila['paquete']} {fila['titulo']}"
        cuerpo = (f"**Paquete de la EDT:** {fila['paquete']}\n\n| Campo | Valor |\n|---|---|\n"
                  f"| Responsable | Daina Jahaveth Vega Coronado |\n| Estimación PERT | {fila['estimacion_h']} h |\n"
                  f"| Horas reales | {fila['horas_reales']} h |\n| Hito | {fila['hito']} |\n| Requisitos / evidencia | {fila['requisitos']} |\n")
        etiquetas = ["paquete-edt", "gestion" if fila["paquete"].startswith(("1.", "5.")) else "producto"]
        datos = {"title": titulo, "body": cuerpo, "milestone": hitos[fila["hito"]], "labels": etiquetas,
                 "assignees": [os.environ.get("GITHUB_REPOSITORY_OWNER", "")], "state": "closed" if fila["estado"] == "cerrado" else "open"}
        if titulo in existentes:
            api("PATCH", f"/issues/{existentes[titulo]}", datos)
            print("Actualizado:", titulo)
        else:
            estado = datos.pop("state")
            nuevo = api("POST", "/issues", datos)
            if estado == "closed":
                api("PATCH", f"/issues/{nuevo['number']}", {"state": "closed"})
            print("Creado:", titulo)


if __name__ == "__main__":
    main()
