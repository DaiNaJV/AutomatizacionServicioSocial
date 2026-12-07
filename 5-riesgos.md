# Misión 5. Riesgos

Probabilidad (P) e impacto (I) del 1 al 5. Exposición = P × I. Ordenados de mayor a menor exposición. Responsable de todos: Daina Jahaveth Vega Coronado (única integrante).

## Registro de riesgos

| ID | Riesgo | Tipo | P | I | P × I | Señal de alerta | Respuesta | Responsable |
|---|---|---|---|---|---|---|---|---|
| R1 | Los datos de prueba del cliente llegan con otro formato (otros encabezados, fechas DD/MM/AAAA, porcentajes con "%", filas incompletas) y el flujo se detiene o los ignora. | Datos | 4 | 4 | **16** | La corrida termina con muchos "Datos con errores" o con 0 solicitudes procesadas. | **Mitigar:** lectura tolerante (encabezados sin mayúsculas ni espacios, dos formatos de fecha, "%" opcional), un error por fila sin detener el flujo, y el formato publicado en `flujo/README.md` antes de la prueba. | Daina |
| R3 | Calendario: una sola integrante, entregas de otras materias y una restricción ("sin páginas web") detectada tarde que obligó a construir el flujo desde cero. | Calendario | 4 | 4 | **16** | SPI menor a 0.8 en una revisión. | **Mitigar:** priorizar los requisitos *Debe*, reutilizar las reglas ya analizadas en el prototipo y recortar primero lo *Podría* (correo). | Daina |
| R2 | Una dependencia que nunca responde deja confirmar por silencio horas infladas. | Interesados y datos | 3 | 5 | **15** | Reportes cercanos a 200 h confirmados tácitamente de la misma dependencia. | **Mitigar:** más de 200 h es atípico y nunca se confirma solo; más de 250 h es inválido; los atípicos escalan a la oficina a los 10 días. | Daina |
| R4 | GitHub retrasa o desactiva el cron (en repositorios públicos los flujos programados se desactivan tras 60 días sin actividad) y los plazos tácitos no avanzan. | Proveedor | 3 | 4 | **12** | No aparece el commit "Resultados del flujo" del día ni el issue diario. | **Mitigar:** el flujo también corre al llegar datos nuevos y se puede lanzar a mano; cada corrida calcula los plazos con la fecha real, así que una corrida tardía alcanza el mismo resultado. | Daina |
| R5 | Desfase de zona horaria: después de las 18:00 en México la fecha UTC ya es el día siguiente y los plazos se cuentan mal por un día. | Técnico | 3 | 4 | **12** | Una confirmación tácita ocurre un día antes o después de lo esperado. | **Evitar:** la fecha de corte se calcula en `America/Mexico_City` y las pruebas usan fechas fijas. *(Se activó; ver abajo.)* | Daina |
| R6 | La jefa de la oficina no acepta la confirmación tácita porque siente que pierde el control. | Interesados | 3 | 4 | **12** | Pide revisar todos los reportes o desactivar las reglas tácitas. | **Mitigar:** reporte diario con lo que decidió el sistema, bitácora versionada y reglas ajustables en `parametros.csv` (puede subir los plazos sin tocar código). | Daina |
| R7 | Datos personales expuestos en el repositorio público (nombres, números de control, correos). | Datos | 2 | 5 | 10 | Aparece un dato real en `flujo/entrada/`. | **Evitar:** solo datos inventados; para producción, repositorio privado (cabe en los 2,000 minutos gratuitos) y contraseñas solo en secretos. | Daina |
| R8 | El cupo de un programa se captura mal y deja estudiantes sin lugar. | Datos | 2 | 3 | 6 | Excepciones "sin programa disponible" con programas que sí tienen espacio. | **Aceptar:** el caso llega a la oficina como excepción el mismo día y se corrige en `programas.csv`. | Daina |
| R9 | El servidor de correo bloquea el envío o los avisos llegan a spam. | Proveedor | 3 | 2 | 6 | Errores SMTP en el registro de la corrida. | **Transferir/aceptar:** el canal principal es el issue diario de GitHub; el correo es *Podría*. | Daina |
| R10 | El TecNM cambia una regla (horas, créditos, periodo). | Interesados | 2 | 3 | 6 | Nuevo lineamiento publicado. | **Aceptar:** las reglas están en `parametros.csv`; se cambia un valor sin tocar el código. | Daina |

## Los 4 riesgos más altos

| ID | P × I | Respuesta | Señal que avisa | Responsable |
|---|---|---|---|---|
| R1 | 16 | Mitigar: lectura tolerante, errores por fila y formato publicado | Muchos errores de datos o 0 solicitudes procesadas | Daina |
| R3 | 16 | Mitigar: primero los *Debe*, reutilizar el análisis, recortar lo *Podría* | SPI < 0.8 | Daina |
| R2 | 15 | Mitigar: umbral de 200 h sin confirmación tácita y escalamiento a 10 días | Reportes de casi 200 h confirmados por silencio | Daina |
| R4 / R5 / R6 | 12 | Ver registro | Ver registro | Daina |

## Riesgos que se activaron

| Fecha | Riesgo | Qué pasó | Respuesta aplicada | Costo |
|---|---|---|---|---|
| 6 dic 2026 | **R5 Desfase de zona horaria** | Al probar el sistema después de las 18:00, una confirmación tácita que debía ocurrir a los 5 días ocurrió a los 6: la fecha se tomaba en UTC, que ya era el día siguiente. | Se cambió el cálculo de fecha a hora de la Ciudad de México y se agregaron pruebas con fechas fijas (RF09). | 1 h |
| 6 dic 2026 | **R3 Calendario** | La restricción "sin páginas web ni HTML" se revisó a fondo hasta el final: el trabajo previo era una página web y no cumplía. | Se construyó el flujo en GitHub Actions reutilizando las reglas ya analizadas; se recortó el correo a *Podría*. | 6 h |
| *(fecha)* | *(riesgo que activó el docente)* | *(qué pasó)* | *(qué respuesta del registro se aplicó)* | *(horas)* |
