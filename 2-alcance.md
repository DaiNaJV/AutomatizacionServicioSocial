# Misión 2. Alcance

Prioridad MoSCoW: **Debe**, **Debería**, **Podría**, **No esta vez**. Las dos restricciones del proyecto son requisitos *Debe* (RF02 y RF10). Cada criterio "se cumple si…" tiene una prueba automática en `flujo/pruebas/test_flujo.py` con el mismo identificador.

## Requisitos funcionales

| ID | Requisito | Prioridad | Se cumple si… | Paquete de la EDT |
|---|---|---|---|---|
| RF01 | Validar cada solicitud contra el kárdex y apartar los datos con errores sin detener el flujo. | Debe | Con un control inexistente, uno repetido y una fila de kárdex con créditos "setenta", los tres aparecen en "Datos con errores" y el resto se procesa. | 3.1 |
| RF02 | **Restricción 1:** rechazar automáticamente a quien tiene menos de 70 % de créditos y decirle cuánto le falta. | Debe | Un estudiante con 69.9 % queda "rechazada" con el motivo "le faltan 0.1 %". | 3.1 |
| RF03 | Enviar cada aviso por correo una sola vez. | Podría | Con los secretos SMTP configurados, cada aviso llega una vez (queda en `enviados.csv`); sin secretos, el flujo termina sin error. | 3.4 |
| RF04 | Asignar el programa más afín a la carrera que tenga lugar. | Debe | Un estudiante de Sistemas va al programa exclusivo de Sistemas; el siguiente, al llenarse ese cupo, va a uno general. | 3.1 |
| RF05 | Si no hay lugar para su carrera, pasar el caso a la oficina y avisar al estudiante. | Debe | Un estudiante de una carrera sin programas queda "sin_cupo" y aparece como excepción en el reporte de la oficina. | 3.1 |
| RF06 | Reasignar solo si la dependencia rechaza al estudiante. | Debería | Si la dependencia S rechaza el 2 de diciembre y la G acepta el 3, el estudiante queda en G e inicia el 3. | 3.1 |
| RF07 | Aceptación tácita a los 3 días y cálculo de fechas (inicio, término mínimo a 6 meses y máximo a 24). | Debe | Asignado el 1 de diciembre sin respuesta: el 3 sigue esperando; el 4 inicia, con término mínimo el 4 de junio de 2027 y máximo el 4 de diciembre de 2028. | 3.1 |
| RF08 | Validar reportes: estudiante activo, fecha no anterior al inicio, periodo entero, horas de 1 a 250 y sin duplicados. | Debe | De 7 reportes (6 con un error distinto cada uno y 1 válido), solo cuenta el válido y se registran 6 errores. | 3.2 |
| RF09 | Confirmar solo un reporte normal a los 5 días si la dependencia no responde. | Debe | Reporte del 6 de marzo: el 10 tiene 0 h confirmadas; el 11, 150 h. | 3.2 |
| RF10 | **Restricción 2:** abrir el cierre solo con 500 horas confirmadas **y** 6 meses desde el inicio. | Debe | Con 510 h el 30 de mayo (5 meses) queda "horas_completas"; el 6 de julio pasa a "esperando_evaluacion". | 3.3 |
| RF11 | Reporte atípico (más de 200 h): no se confirma solo, la dependencia puede ajustarlo y a los 10 días pasa a la oficina. | Debería | 220 h: a los 9 días sigue en 0 h y sin excepción; a los 10 aparece la excepción; con ajuste a 180 h cuenta 180. | 3.2 |
| RF12 | Liberar con evaluación de 2 o más y generar la constancia PDF con folio y código de verificación. | Debe | Con promedio 2.8 queda "liberado", folio CL-2026-0001, PDF válido y código de 12 caracteres. | 3.3 |
| RF13 | Pasar a la oficina: evaluación baja, evaluación que no llega en 7 días y posible abandono (75 días sin reportar). | Debe | Promedio 1.6 → "evaluacion_baja"; sin evaluación 7 días → "evaluacion_pendiente"; 75 días sin reporte → "posible_abandono". | 3.3, 3.2 |
| RF14 | Entregar a cada interesado su reporte: oficina (solo excepciones y resumen), cada dependencia (sus pendientes) y estudiantes (su aviso). | Debe | Con los datos de ejemplo se generan `oficina.md` con "casos necesitan a la oficina", un archivo por dependencia y la tabla de estudiantes; el issue diario se publica en GitHub. | 3.4 |

## Requisitos no funcionales

| ID | Requisito | Prioridad | Se cumple si… | Paquete de la EDT |
|---|---|---|---|---|
| RNF01 | Corre en la nube sin intervención: diario a las 07:00 y al llegar datos nuevos. | Debe | La corrida programada y la disparada por un commit en `flujo/entrada/` terminan con éxito en GitHub Actions sin que nadie presione nada. | 3.5 |
| RNF02 | Costo de operación dentro del presupuesto. | Debe | El costo mensual calculado con el volumen del cliente es menor o igual a $500 MXN. | 1.3 |
| RNF03 | Rendimiento: 1,000 solicitudes y 1,000 reportes en menos de 1 minuto. | Debería | La prueba con 1,000 registros termina en menos de 60 segundos. | 4.2 |
| RNF04 | Reproducible, trazable y seguro: mismos datos dan el mismo resultado, cada corrida queda en un commit, contraseñas solo en los secretos de GitHub y solo datos inventados. | Debe | Dos corridas con los mismos datos producen archivos idénticos; no hay contraseñas en el código. | 3.5, 4.2 |

## No esta vez

- Interfaz web o aplicación (el proyecto no lleva páginas web; el prototipo web previo queda fuera).
- Conexión real al SII, al correo institucional o a cuentas reales.
- Firma electrónica avanzada (e.firma) en las constancias.
- Liberar lugares de un programa a mitad del periodo cuando un estudiante termina (el cupo se maneja por periodo).

## EDT (estructura de desglose del trabajo)

Paquetes de máximo 8 horas (estimación pesimista). El paquete 4.3 se agregó al aprobarse la solicitud de cambio SC-01 (ver 6-control.md).

```mermaid
flowchart TD
    P[Automatización del Servicio Social] --> G[1. Gestión]
    P --> D[2. Análisis y diseño]
    P --> C[3. Construcción]
    P --> Q[4. Calidad]
    P --> X[5. Cierre]
    G --> G1[1.1 Acta e interesados]
    G --> G2[1.2 Requisitos, criterios y EDT]
    G --> G3[1.3 PERT, ruta crítica y presupuestos]
    G --> G4[1.4 Herramientas y arquitectura]
    G --> G5[1.5 Registro de riesgos]
    G --> G6[1.6 Tablero y valor ganado]
    D --> D1[2.1 Análisis del procedimiento y reglas]
    D --> D2[2.2 Diseño de datos de entrada y salida]
    D --> D3[2.3 Diagrama del flujo]
    C --> C1[3.1 Proceso 1: Inscripción]
    C --> C2[3.2 Proceso 2: Horas y reportes]
    C --> C3[3.3 Proceso 3: Cierre y liberación]
    C --> C4[3.4 Avisos por interesado]
    C --> C5[3.5 Orquestación en GitHub Actions]
    Q --> Q1[4.1 Datos de prueba con errores]
    Q --> Q2[4.2 Pruebas automatizadas]
    Q --> Q3[4.3 Cambio SC-01: solicitud por número de control]
    X --> X1[5.1 Video de 3 minutos]
    X --> X2[5.2 Indicadores, ROI y acta de aceptación]
```
