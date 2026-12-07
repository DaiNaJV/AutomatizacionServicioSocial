# Misión 1. Acta de constitución e interesados

## Acta de constitución

| Campo | Contenido |
|---|---|
| **Proyecto** | Automatización del Servicio Social, TecNM Campus Matehuala |
| **Consultora** | Daina Jahaveth Vega Coronado (consultora independiente) |
| **Cliente** | Departamento de Gestión Tecnológica y Vinculación, Oficina de Servicio Social |
| **Propósito** | Que el servicio social avance solo, de la solicitud a la constancia, y que la oficina intervenga únicamente en los casos que las reglas no pueden decidir. |
| **Procesos encadenados** | 1) Inscripción: solicitud validada contra el kárdex y asignación de programa. 2) Horas: reportes bimestrales confirmados por la dependencia o en forma tácita. 3) Liberación: cierre, evaluación y constancia con folio. La salida de cada uno es la entrada del siguiente. |
| **Objetivos medibles** | 1. 100 % de las solicitudes validadas contra el kárdex el mismo día en que llegan. 2. Ningún estudiante con menos de 70 % de créditos inicia. 3. Ningún reporte queda más de 5 días sin decisión (10 días si es atípico). 4. La oficina interviene en menos del 30 % de los expedientes. 5. Constancia emitida el mismo día en que llega una evaluación satisfactoria. 6. Costo de operación de $0 a $500 MXN al mes. |
| **Alcance general** | Flujo en la nube (GitHub Actions + Python) que lee los datos del día en CSV, aplica las reglas del procedimiento, genera constancias en PDF y entrega un reporte a cada interesado. |
| **Fuera del alcance** | Interfaz web (el prototipo web previo del repositorio no forma parte de este producto), conexión real al SII o al correo institucional, firma electrónica avanzada (e.firma), datos reales de estudiantes. |
| **Supuestos** | El kárdex, los programas y las respuestas de las dependencias llegan como CSV; el cliente acepta la confirmación tácita; volumen de 300 solicitudes al año (25 al mes) y unos 100 reportes al mes en temporada alta; todos los datos son inventados. |
| **Restricciones** | 1) Solo inicia quien tiene 70 % o más de créditos. 2) Se libera con 500 horas en un periodo de al menos 6 meses (máximo 24). Sin páginas web; corre en la nube; todo vive en GitHub. |
| **Presupuesto** | Construcción: $10,854 MXN (72.36 h × $150/h, ver 3-cronograma.md). Operación: hasta $500 MXN al mes; costo real $0. |
| **Fecha límite** | Lunes 7 de diciembre de 2026, 7:00 a.m. |
| **Criterio de éxito** | En la prueba de aceptación, con datos que la consultora no ha visto, el flujo corre solo de la solicitud a la constancia, cumple las dos restricciones y el cliente firma el acta de aceptación. |
| **Patrocinador** | Jefatura del Departamento de Gestión Tecnológica y Vinculación |

## Interesados

```mermaid
quadrantChart
    title Matriz de poder e interés
    x-axis Interés bajo --> Interés alto
    y-axis Poder bajo --> Poder alto
    quadrant-1 Gestionar de cerca
    quadrant-2 Mantener satisfecho
    quadrant-3 Monitorear
    quadrant-4 Mantener informado
    Jefa de la Oficina: [0.85, 0.9]
    Dependencias receptoras: [0.35, 0.7]
    Estudiantes: [0.9, 0.25]
```

| Interesado | Poder | Interés | Qué quiere | Qué cede | Estrategia |
|---|---|---|---|---|---|
| Jefa de la Oficina de Servicio Social | Alto | Alto | Control: que nadie se libere sin cumplir el reglamento y que cada hora esté respaldada. | Ya no revisa ni sella cada documento: acepta la confirmación tácita de reportes normales y la aceptación tácita de estudiantes. | Gestionar de cerca: reporte diario solo con excepciones, bitácora completa de cada decisión automática y reglas que puede cambiar en `parametros.csv`. |
| Dependencias receptoras (Ayuntamiento, INEA, DIF, Sistemas) | Alto (pueden dejar de recibir estudiantes) | Bajo | Recibir estudiantes sin papeleo: no firmar cartas ni sellar reportes cada dos meses. | Aceptan que su silencio cuenta como "sí" (3 días para aceptar, 5 para confirmar) y que los reportes atípicos de más de 200 h sí requieren su confirmación expresa. | Mantener satisfechas: un solo aviso con sus pendientes y la fecha en que se resuelven solos; nada de formatos. |
| Estudiantes | Bajo | Alto | Iniciar rápido, saber siempre en qué van y liberar sin filas. | No pueden reportar más de 250 h por bimestre; los reportes atípicos esperan a la dependencia; el cierre no se abre antes de 6 meses aunque tengan las 500 h. | Mantener informados: aviso en cada paso (aceptación, inicio, reporte confirmado o rechazado, recordatorios, constancia). |

## Conflicto principal y cómo se resuelve

**El conflicto:** la jefa de la oficina quiere revisar todo para no perder el control; las dependencias no quieren responder a cada trámite; los estudiantes quieren que nadie los detenga. Si se revisa todo, las dependencias y los estudiantes pierden; si no se revisa nada, la oficina pierde el control.

**La decisión:** confirmación tácita con excepciones.

- Lo normal se resuelve solo: si la dependencia no responde, el estudiante se acepta a los 3 días y un reporte normal se confirma a los 5.
- Lo anormal no se resuelve solo: un reporte de más de 200 h no se confirma por silencio; una evaluación baja, una evaluación que no llega, un posible abandono o un estudiante sin lugar pasan a la oficina.
- Todo queda registrado: cada decisión automática aparece en los resultados versionados en GitHub, con fecha y regla aplicada.

**Lo que cede cada uno:**

| Interesado | Cede |
|---|---|
| Jefa de la Oficina | La revisión documento por documento. A cambio recibe solo los casos dudosos y una bitácora auditable. |
| Dependencias | El derecho a "no contestar sin consecuencias": su silencio confirma. A cambio, cero papeleo y una sola lista de pendientes. |
| Estudiantes | La rapidez sin límites: tope de 250 h por bimestre, atípicos en espera y cierre no antes de 6 meses. A cambio, inicio en 3 días como máximo y liberación el mismo día de la evaluación. |
