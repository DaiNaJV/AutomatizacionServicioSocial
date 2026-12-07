# Automatización del Servicio Social · TecNM Campus Matehuala

**Consultora:** Daina Jahaveth Vega Coronado · **Cliente:** Oficina de Servicio Social (Departamento de Gestión Tecnológica y Vinculación) · **Integrante:** Daina Jahaveth Vega Coronado

Flujo en la nube (GitHub Actions + Python) que lleva el servicio social de la solicitud a la constancia sin que nadie lo toque. Corre solo todos los días a las 07:00 y cada vez que llegan datos nuevos a `flujo/entrada/`.

| Proceso | En una línea |
|---|---|
| 1. Inscripción | Valida cada solicitud contra el kárdex (70 % de créditos), asigna el programa más afín con lugar y acepta solo si la dependencia no responde en 3 días. |
| 2. Horas y reportes | Valida los reportes bimestrales, los confirma solos a los 5 días si la dependencia no responde y manda a la oficina los atípicos y los posibles abandonos. |
| 3. Cierre y liberación | Con 500 horas, 6 meses y evaluación satisfactoria, libera y genera la constancia en PDF con folio. |

**Video (3 min):** *[liga pendiente]* · **Reporte diario de la oficina:** [issues con la etiqueta `reporte-oficina`](../../issues?q=label%3Areporte-oficina) · **Corridas:** [pestaña Actions](../../actions)

| Misión | Documento |
|---|---|
| 1. Acta e interesados | [1-acta.md](1-acta.md) |
| 2. Alcance | [2-alcance.md](2-alcance.md) |
| 3. Cronograma y costos | [3-cronograma.md](3-cronograma.md) |
| 4. Herramientas y arquitectura | [4-herramientas.md](4-herramientas.md) |
| 5. Riesgos | [5-riesgos.md](5-riesgos.md) |
| 6. Control y cambios | [6-control.md](6-control.md) |
| 7. Producto | [flujo/](flujo/) (diagrama, código, datos, pruebas y versiones) |
| 8. Calidad y cierre | [8-cierre.md](8-cierre.md) |

*Prototipo académico con datos inventados. El prototipo web anterior está descrito en [docs/prototipo-web.md](docs/prototipo-web.md) y no forma parte de este producto.*
