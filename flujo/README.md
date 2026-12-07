# Flujo automático de Servicio Social

Tres procesos encadenados que corren solos en GitHub Actions (`.github/workflows/flujo.yml`), sin páginas web y sin que nadie presione nada.

| Proceso | Entrada | Salida (entrada del siguiente) |
|---|---|---|
| 1. Inscripción | `solicitudes.csv`, `kardex.csv`, `programas.csv`, `respuestas_dependencias.csv` | `salida/1_inscripcion/expedientes.csv` |
| 2. Horas y reportes | `expedientes.csv` + `reportes.csv`, `confirmaciones.csv` | `salida/2_horas/horas.csv` |
| 3. Cierre y liberación | `horas.csv` + `evaluaciones.csv` | `salida/3_liberacion/liberacion.csv` y constancias PDF |
| Avisos | Todo lo anterior | `salida/reportes/` (oficina, dependencias, estudiantes), issue diario y correo |

Diagrama: [`diagrama.md`](diagrama.md) · Versiones: [`VERSIONES.md`](VERSIONES.md) · Pruebas: [`pruebas/test_flujo.py`](pruebas/test_flujo.py)

## Cómo se dispara

- **Solo, todos los días a las 07:00** (hora de la Ciudad de México): avanza plazos aunque nadie suba nada (aceptaciones y confirmaciones tácitas, escalamientos).
- **Al subir datos nuevos** a `flujo/entrada/` con un commit. Para la prueba de aceptación: se reemplazan los CSV con los datos del cliente, se hace commit y push, y no se toca nada más.

## Formato de los datos de entrada (CSV, UTF-8, con encabezado)

| Archivo | Columnas |
|---|---|
| `kardex.csv` | `control, nombre, carrera, semestre, creditos, correo` |
| `programas.csv` | `id, programa, dependencia, responsable, correo_responsable, cupo, carreras` (carreras separadas por `;`; vacío = todas) |
| `solicitudes.csv` | `fecha, control` |
| `respuestas_dependencias.csv` | `fecha, control, programa_id, decision` (`acepta` o `rechaza`)`, motivo` |
| `reportes.csv` | `fecha, control, periodo, horas, actividades` |
| `confirmaciones.csv` | `fecha, control, periodo, decision` (`confirma`, `ajusta` o `rechaza`)`, horas_confirmadas, nota` |
| `evaluaciones.csv` | `fecha, control, puntualidad, calidad, iniciativa, equipo, responsabilidad` (1 a 4 cada uno)`, comentario` |
| `parametros.csv` (opcional) | `clave, valor`: cambia las reglas sin tocar el código. `fecha_corte` fija la fecha de la corrida |

Fechas en formato `AAAA-MM-DD` (también acepta `DD/MM/AAAA`). Las filas con errores no detienen el flujo: se reportan a la oficina en "Datos con errores".

## Reglas (restricciones del proyecto)

- **Restricción 1:** solo inicia quien tiene **70 % o más** de créditos en el kárdex.
- **Restricción 2:** se libera con **500 horas** confirmadas **y** al menos **6 meses** desde el inicio (máximo 24 meses).
- Aceptación tácita: 3 días. Confirmación tácita de reportes: 5 días. Reporte atípico: más de 200 h (no se confirma solo; escala a los 10 días). Máximo creíble: 250 h por bimestre. Posible abandono: 75 días sin reportar. Evaluación: promedio mínimo 2 de 4; escala a los 7 días sin evaluación.

## Correr en una computadora (opcional)

```bash
python flujo/ejecutar.py todo                    # fecha de hoy
python flujo/ejecutar.py todo --fecha 2026-12-07 # otra fecha de corte
python -m unittest discover -s flujo/pruebas -v  # pruebas
```

Solo usa la biblioteca estándar de Python 3.12: no hay nada que instalar.

## Correo (opcional)

Sin configurar nada, los avisos quedan en `salida/reportes/` y la oficina recibe el issue diario (GitHub lo manda por correo a quien vigila el repositorio). Para enviar correos se agregan en **Settings → Secrets and variables → Actions**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` (contraseña de aplicación, nunca en el código) y, para pruebas, `SMTP_REDIRIGIR_A` (todos los correos llegan a ese buzón). Cada aviso se envía una sola vez (`salida/enviados.csv`).
