# Misión 3. Cronograma y costos

## Estimación de tres puntos (PERT)

Duración esperada E = (O + 4M + P) / 6, en horas. ES y EF son el inicio y el fin más tempranos (horas acumuladas desde el arranque); la holgura es LS − ES. Los cálculos están en el script que acompaña este documento y se pueden repetir.

| Paquete | Trabajo | O | M | P | E | Depende de | ES | EF | Holgura | Ruta crítica |
|---|---|---|---|---|---|---|---|---|---|---|
| 1.1 | Acta de constitución e interesados | 2 | 3 | 5 | 3.17 | — | 0.00 | 3.17 | 1.00 | No |
| 2.1 | Análisis del procedimiento y reglas | 3 | 4 | 6 | 4.17 | — | 0.00 | 4.17 | 0.00 | **Sí** |
| 1.2 | Requisitos MoSCoW, criterios y EDT | 2 | 4 | 6 | 4.00 | 1.1, 2.1 | 4.17 | 8.17 | 0.00 | **Sí** |
| 1.3 | Estimación PERT, ruta crítica y presupuestos | 3 | 4 | 7 | 4.33 | 1.2 | 8.17 | 12.50 | 30.51 | No |
| 1.4 | Investigación de herramientas y arquitectura | 3 | 5 | 8 | 5.17 | 1.2 | 8.17 | 13.34 | 0.00 | **Sí** |
| 2.2 | Diseño de datos de entrada y salida | 2 | 3 | 5 | 3.17 | 1.2 | 8.17 | 11.34 | 2.00 | No |
| 2.3 | Diagrama del flujo en Mermaid | 1 | 2 | 3 | 2.00 | 2.2, 1.4 | 13.34 | 15.34 | 1.33 | No |
| 3.5 | Orquestación y disparadores en GitHub Actions | 2 | 3 | 6 | 3.33 | 1.4, 2.2 | 13.34 | 16.67 | 0.00 | **Sí** |
| 3.1 | Proceso 1: Inscripción | 4 | 6 | 8 | 6.00 | 2.3, 3.5 | 16.67 | 22.67 | 0.00 | **Sí** |
| 1.5 | Registro de riesgos | 2 | 3 | 5 | 3.17 | 1.3, 1.4 | 13.34 | 16.51 | 29.67 | No |
| 1.6 | Tablero y valor ganado | 1 | 2 | 4 | 2.17 | 1.3 | 12.50 | 14.67 | 31.51 | No |
| 3.2 | Proceso 2: Horas y reportes | 4 | 6 | 8 | 6.00 | 3.1 | 22.67 | 28.67 | 0.00 | **Sí** |
| 3.3 | Proceso 3: Cierre, liberación y constancia | 3 | 5 | 8 | 5.17 | 3.2 | 28.67 | 33.84 | 0.00 | **Sí** |
| 3.4 | Avisos y reportes por interesado | 3 | 4 | 6 | 4.17 | 3.3 | 33.84 | 38.01 | 0.00 | **Sí** |
| 4.1 | Datos de prueba con errores y restricciones | 2 | 3 | 4 | 3.00 | 2.2 | 11.34 | 14.34 | 23.67 | No |
| 4.2 | Pruebas automatizadas por requisito | 3 | 5 | 7 | 5.00 | 3.4, 4.1 | 38.01 | 43.01 | 0.00 | **Sí** |
| 5.1 | Video de 3 minutos | 1 | 2 | 3 | 2.00 | 4.2 | 43.01 | 45.01 | 1.17 | No |
| 5.2 | Indicadores, ROI, lecciones y acta de aceptación | 2 | 3 | 5 | 3.17 | 4.2 | 43.01 | 46.18 | 0.00 | **Sí** |
| 4.3 | Cambio SC-01: solicitud por número de control *(agregado con el cambio)* | 2 | 3 | 5 | 3.17 | 3.1 | — | — | — | — |

**Totales de la línea base:** trabajo total (BAC) **69.19 h**; con el cambio SC-01, **72.36 h**.

## Ruta crítica

**2.1 → 1.2 → 1.4 → 3.5 → 3.1 → 3.2 → 3.3 → 3.4 → 4.2 → 5.2**, con duración de **46.18 h**. Desviación estándar de la ruta: 2.09 h, así que con 95 % de probabilidad la ruta dura menos de 46.18 + 1.645 × 2.09 ≈ **49.6 h**.

La ruta crítica es la cadena de los tres procesos: cada uno necesita la salida del anterior, igual que el producto. Como la consultora tiene una sola integrante, en la práctica el trabajo es secuencial: las 69.19 h se reparten en el calendario de abajo, a unas 5 h por día. Los paquetes con holgura (riesgos, tablero, datos de prueba) son los que se acomodan entre los críticos.

## Gantt (línea base)

```mermaid
gantt
    title Automatización del Servicio Social: línea base
    dateFormat YYYY-MM-DD
    axisFormat %d %b
    section Gestión
    1.1 Acta e interesados              :g11, 2026-11-24, 1d
    1.2 Requisitos y EDT                :crit, g12, 2026-11-27, 2d
    1.3 PERT y presupuestos             :g13, 2026-12-01, 1d
    1.4 Herramientas y arquitectura     :crit, g14, 2026-11-29, 2d
    1.5 Riesgos                         :g15, 2026-12-03, 1d
    1.6 Tablero y valor ganado          :g16, 2026-12-04, 1d
    section Análisis y diseño
    2.1 Análisis del procedimiento      :crit, d21, 2026-11-24, 3d
    2.2 Diseño de datos                 :d22, 2026-11-29, 2d
    2.3 Diagrama del flujo              :d23, 2026-12-02, 1d
    section Construcción
    3.5 Orquestación en Actions         :crit, c35, 2026-12-02, 1d
    3.1 Proceso 1 Inscripción           :crit, c31, 2026-12-03, 1d
    3.2 Proceso 2 Horas                 :crit, c32, 2026-12-04, 2d
    3.3 Proceso 3 Liberación            :crit, c33, 2026-12-05, 1d
    3.4 Avisos por interesado           :crit, c34, 2026-12-06, 1d
    section Calidad y cierre
    4.1 Datos de prueba                 :q41, 2026-12-05, 1d
    4.2 Pruebas automatizadas           :crit, q42, 2026-12-06, 1d
    5.1 Video                           :x51, 2026-12-06, 1d
    5.2 Indicadores, ROI y acta         :crit, x52, 2026-12-06, 1d
    section Revisiones
    Revisión 0                          :milestone, 2026-11-30, 0d
    Revisión 1                          :milestone, 2026-12-02, 0d
    Revisión 2                          :milestone, 2026-12-04, 0d
    Entrega                             :milestone, 2026-12-07, 0d
```

## Presupuesto de construcción

**Tarifa: $150 MXN por hora.**

- El sueldo promedio de un desarrollador junior en México es de **$15,336 MXN al mes** (Indeed México, actualizado el 3 de octubre de 2026; consultado el 6 de diciembre de 2026): https://mx.indeed.com/career/junior-developer/salaries
- $15,336 ÷ 173.3 h al mes (40 h × 52 semanas ÷ 12) = **$88.49 por hora** de sueldo.
- Una consultora cobra más que el sueldo: se aplica un factor de 1.7 (cuotas patronales y prestaciones, equipo y servicios, utilidad). $88.49 × 1.7 = $150.43 → **$150/h**.

| Concepto | Horas | Importe (MXN) |
|---|---|---|
| Trabajo de la línea base | 69.19 | $10,378.50 |
| Solicitud de cambio SC-01 (aprobada) | 3.17 | $475.50 |
| **Subtotal** | **72.36** | **$10,854.00** |
| Reserva de contingencia (10 %) | 7.24 | $1,085.40 |
| **Total de construcción** | **79.60** | **$11,939.40** |

## Presupuesto de operación mensual

**Volumen del cliente (supuesto):** 300 solicitudes al año (25 al mes), unos 100 reportes al mes en temporada alta y 25 cierres al mes. Corridas: 30 programadas (una diaria) + unas 20 por datos nuevos = **50 corridas al mes**. Cada corrida tiene 5 trabajos de menos de 1 minuto (la corrida real del 6 de diciembre tardó 61 segundos en total); GitHub redondea cada trabajo al minuto, así que son unos **250 minutos al mes**.

| Servicio | Plan y uso | Precio consultado | Costo al mes |
|---|---|---|---|
| GitHub Actions | Repositorio público, ejecutores estándar | Gratis en repositorios públicos ([docs.github.com](https://docs.github.com/en/billing/managing-billing-for-github-actions/about-billing-for-github-actions), consultado el 6 de diciembre de 2026) | **$0** |
| GitHub Actions (si el repositorio fuera privado) | 250 min de 2,000 incluidos en GitHub Free | 2,000 min/mes incluidos; excedente Linux 2 núcleos a USD 0.008 por minuto ([docs.github.com](https://docs.github.com/en/billing/reference/actions-runner-pricing), consultado el 6 de diciembre de 2026) | $0 |
| Repositorio y almacenamiento de resultados | GitHub Free | Gratis | $0 |
| Correo (opcional) | Cuenta de correo con contraseña de aplicación | Gratis | $0 |
| **Total** | | | **$0 MXN** (presupuesto: $500) |

**Peor caso:** aunque el repositorio fuera privado y se excedieran los minutos incluidos en 1,000 minutos, el costo sería USD 8 ≈ **$148 MXN** (tipo de cambio FIX de Banxico de 18.4930 pesos por dólar, el más reciente publicado en su página al momento de la consulta: https://www.banxico.org.mx/apps/dao-web/4/52/Fix48.html, consultado el 6 de diciembre de 2026). Sigue dentro de los $500.
