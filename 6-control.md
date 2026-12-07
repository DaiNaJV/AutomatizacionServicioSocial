# Misión 6. Control y cambios

## Tablero

El trabajo está organizado en GitHub: **un issue por paquete de la EDT** (19 en total) con responsable, estimación PERT, horas reales, requisitos que cubre e hito (*Revisión 0*, *Revisión 1*, *Revisión 2* y *Entrega*). Los issues se crean y actualizan desde `gestion/tablero.csv` con el flujo **Tablero del proyecto** (pestaña Actions). El tablero de GitHub Projects agrupa esos issues por hito y por estado.

## Valor ganado

- **VP (valor planeado):** horas de los paquetes que según la línea base debían estar terminados en esa fecha.
- **VG (valor ganado):** horas presupuestadas de lo realmente terminado (porcentaje de avance × estimación).
- **CR (costo real):** horas reales registradas en los issues.
- Presupuesto al terminar (BAC): 69.19 h en la línea base; **72.36 h** después de aprobar SC-01.
- En pesos, multiplicar por la tarifa de $150/h (por ejemplo, BAC = $10,854).

| Fecha | VP (h) | VG (h) | CR (h) | SPI = VG / VP | CPI = VG / CR | Qué hacemos |
|---|---|---|---|---|---|---|
| Revisión 0, 30 nov | 7.34 | 5.75 | 6.0 | 0.78 | 0.96 | Atraso leve: el análisis del procedimiento (2.1) estaba completo, pero el acta (1.1) solo a la mitad. Terminar el acta antes de empezar el alcance. |
| Revisión 1, 2 dic | 29.34 | 5.75 | 6.0 | **0.20** | 0.96 | Atraso grave: entre el 24 de noviembre y el 2 de diciembre no hubo avance (otras materias, riesgo R3). Se activa la respuesta de R3: se reprograma la construcción como bloque continuo y se recorta el correo a *Podría*. |
| Revisión 2, 4 dic | 43.68 | 6.70 | 9.0 | **0.15** | 0.74 | El tiempo del 3 de diciembre se fue en la versión web (fuera del alcance), así que el costo subió sin avance en la EDT. Decisión: congelar la versión web y construir el flujo sin HTML, que es lo que pide el cliente. |
| Entrega, 6 dic (antes del video) | 72.36 | 70.36 | 18.0 | 0.97 | **3.91** | Solo falta el video (5.1). El CPI tan alto se explica porque se reutilizó el análisis de reglas del prototipo y se programó con asistencia de IA: las estimaciones suponían trabajo manual (ver lecciones aprendidas en 8-cierre.md). |

*Las horas reales salen del historial de commits del repositorio y del registro de cada issue.*

```mermaid
xychart-beta
    title "Valor ganado (horas acumuladas)"
    x-axis ["R0 30 nov", "R1 2 dic", "R2 4 dic", "Entrega 6 dic"]
    y-axis "Horas" 0 --> 75
    line [7.34, 29.34, 43.68, 72.36]
    line [5.75, 5.75, 6.70, 70.36]
    line [6.0, 6.0, 9.0, 18.0]
```

*Líneas, de arriba hacia abajo en la entrega: VP (planeado), VG (ganado) y CR (costo real).*

## Solicitud de cambio SC-01

| Campo | Contenido |
|---|---|
| **Fecha** | 6 de diciembre de 2026 |
| **Solicitante** | Cliente: Oficina de Servicio Social |
| **Qué se pide** | Los estudiantes no deben crear cuentas libremente. El estudiante **solicita su servicio con su número de control** y el sistema decide, con su kárdex, si cumple el 70 % de créditos. La oficina no da de alta a nadie a mano; solo define el periodo de solicitudes. |
| **Impacto en alcance** | Cambian RF01 y RF02: la entrada `solicitudes.csv` solo lleva fecha y número de control. Nombre, carrera, créditos y correo se toman del kárdex (`kardex.csv`), que pasa a ser la única fuente. Se agrega el paquete 4.3. |
| **Impacto en horas** | +3.17 h (PERT: O 2, M 3, P 5). BAC de 69.19 a 72.36 h. La ruta crítica no cambia (4.3 tiene holgura). |
| **Impacto en costo de construcción** | +$475.50 MXN (3.17 h × $150). Total de construcción de $10,378.50 a $10,854.00. |
| **Impacto en costo de operación** | Ninguno: misma cantidad de corridas; sigue en $0 al mes. |
| **Impacto en riesgos** | Aumenta R1 (formato del kárdex del cliente); aparece un riesgo nuevo, *kárdex desactualizado* (un estudiante que ya cumple aparece con créditos viejos), con respuesta *aceptar*: se rechaza con el motivo y puede volver a solicitar cuando se actualice. Disminuye la carga de la oficina. |
| **Alternativas** | **A.** Alta manual por la oficina: más control, pero mucha intervención humana (contradice el objetivo 4). **B.** Registro libre con créditos declarados por el estudiante: rápido, pero permite datos falsos. **C.** Solicitud por número de control validada contra el kárdex: sin intervención y sin datos inventados por el estudiante. |
| **Recomendación** | **Alternativa C.** Cumple la restricción 1 con un dato oficial y mantiene a la oficina fuera del camino normal. |
| **Decisión** | Aprobada por el cliente el 6 de diciembre de 2026. Se actualizaron la EDT (paquete 4.3), el cronograma (3-cronograma.md), el presupuesto y el tablero. Implementada en la versión 1.1 del flujo (`flujo/VERSIONES.md`). |
