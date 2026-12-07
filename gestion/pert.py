import json, datetime as dt
# id, nombre, O, M, P, predecesores, hito, horas_reales, avance(R0,R1,R2,E) en %
W = [
 ("1.1","Acta de constitución e interesados",2,3,5,[],"Revisión 0"),
 ("2.1","Análisis del procedimiento y reglas",3,4,6,[],"Revisión 0"),
 ("1.2","Requisitos MoSCoW, criterios y EDT",2,4,6,["1.1","2.1"],"Revisión 1"),
 ("1.3","Estimación PERT, ruta crítica y presupuestos",3,4,7,["1.2"],"Revisión 1"),
 ("1.4","Investigación de herramientas y arquitectura",3,5,8,["1.2"],"Revisión 1"),
 ("2.2","Diseño de datos de entrada y salida",2,3,5,["1.2"],"Revisión 1"),
 ("2.3","Diagrama del flujo en Mermaid",1,2,3,["2.2","1.4"],"Revisión 1"),
 ("3.5","Orquestación y disparadores en GitHub Actions",2,3,6,["1.4","2.2"],"Revisión 1"),
 ("3.1","Proceso 1: Inscripción",4,6,8,["2.3","3.5"],"Revisión 2"),
 ("1.5","Registro de riesgos",2,3,5,["1.3","1.4"],"Revisión 2"),
 ("1.6","Tablero y valor ganado",1,2,4,["1.3"],"Revisión 2"),
 ("3.2","Proceso 2: Horas y reportes",4,6,8,["3.1"],"Entrega"),
 ("3.3","Proceso 3: Cierre, liberación y constancia",3,5,8,["3.2"],"Entrega"),
 ("3.4","Avisos y reportes por interesado",3,4,6,["3.3"],"Entrega"),
 ("4.1","Datos de prueba con errores y restricciones",2,3,4,["2.2"],"Entrega"),
 ("4.2","Pruebas automatizadas por requisito",3,5,7,["3.4","4.1"],"Entrega"),
 ("5.1","Video de 3 minutos",1,2,3,["4.2"],"Entrega"),
 ("5.2","Indicadores, ROI, lecciones y acta de aceptación",2,3,5,["4.2"],"Entrega"),
]
E = {w[0]: round((w[2]+4*w[3]+w[4])/6,2) for w in W}
var = {w[0]: ((w[4]-w[2])/6)**2 for w in W}
pred = {w[0]: w[5] for w in W}
order = [w[0] for w in W]
ES, EF = {}, {}
for i in order:
    ES[i] = max([EF[p] for p in pred[i]], default=0); EF[i] = ES[i]+E[i]
T = max(EF.values())
LF, LS = {}, {}
succ = {i:[j for j in order if i in pred[j]] for i in order}
for i in reversed(order):
    LF[i] = min([LS[s] for s in succ[i]], default=T); LS[i] = LF[i]-E[i]
crit = [i for i in order if abs(LS[i]-ES[i])<1e-6]
print("Duración ruta crítica (h):", round(T,2), "Ruta:", " → ".join(crit))
print("BAC (h):", round(sum(E.values()),2))
import math; print("Desv. estándar ruta crítica:", round(math.sqrt(sum(var[i] for i in crit)),2))
for w in W:
    i=w[0]; print(f"| {i} | {w[1]} | {w[2]} | {w[3]} | {w[4]} | {E[i]:.2f} | {', '.join(pred[i]) or '—'} | {ES[i]:.2f} | {EF[i]:.2f} | {LS[i]-ES[i]:.2f} | {'Sí' if i in crit else 'No'} |")
json.dump({"E":E,"ES":ES,"EF":EF,"crit":crit,"T":T,"W":[list(w) for w in W]}, open("plan.json","w"), ensure_ascii=False)
