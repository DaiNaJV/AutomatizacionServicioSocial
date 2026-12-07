# Misión 8. Calidad y cierre

## Pruebas por requisito

Las pruebas automáticas están en `flujo/pruebas/test_flujo.py` (una por requisito) y corren en la nube antes de cada ejecución del flujo. Resultado del 6 de diciembre de 2026: **16 de 16 pasan** en la nube y en local.

| Prueba | Requisito | Datos de entrada | Esperado | Obtenido | Pasa |
|---|---|---|---|---|---|
| test_RF01 | RF01 Validar contra el kárdex | Control ZZ9 inexistente; kárdex con créditos "setenta" | Ambos en errores; ZZ9 no procesado | 2 errores registrados; ZZ9 fuera | Sí |
| test_RF01b | RF01 Duplicados | A1 solicita el 1 y el 2 de diciembre | Una sola solicitud y error "repetida" | 1 expediente, 1 error | Sí |
| test_RF02 | RF02 Restricción 1 (70 %) | B2 con 69.9 % | "rechazada", "le faltan 0.1 %" | rechazada, motivo con 0.1 % | Sí |
| — | RF03 Correo | Requiere secretos SMTP | Cada aviso se envía una vez | No probado: no hay secretos SMTP configurados; sin ellos el flujo termina sin error (comprobado en la nube) | Parcial |
| test_RF04 | RF04 Programa afín con cupo | A1 y C3 de Sistemas; programa S con cupo 1 | A1 → S; C3 → G | A1 → S; C3 → G | Sí |
| test_RF05 | RF05 Sin cupo | D4 de Logística, sin programas | "sin_cupo" y excepción a la oficina | sin_cupo; excepción presente | Sí |
| test_RF06 | RF06 Reasignación | S rechaza el 2 de diciembre; G acepta el 3 | G, en_servicio, inicio el 3 de diciembre | G, en_servicio, 2026-12-03 | Sí |
| test_RF07 | RF07 Aceptación tácita y fechas | Asignado el 1 de diciembre, sin respuesta | Día 3: esperando. Día 4: inicio, fin mínimo 4 jun 2027, máximo 4 dic 2028 | Igual al esperado | Sí |
| test_RF08 | RF08 Validar reportes | 7 reportes (6 con error distinto) | 6 errores; 150 h válidas | 6 errores; 150 h | Sí |
| test_RF09 | RF09 Confirmación tácita | Reporte del 6 de marzo, sin respuesta | 10 mar: 0 h; 11 mar: 150 h | 0 h; 150 h | Sí |
| test_RF10 | RF10 Restricción 2 (500 h y 6 meses) | 510 h; inicio el 6 de enero | 30 may: horas_completas; 6 jul: esperando_evaluacion | Igual al esperado | Sí |
| test_RF11 | RF11 Atípico | 220 h; ajuste a 180 h | Día 9 sin confirmar ni excepción; día 10 excepción; con ajuste, 180 h | Igual al esperado | Sí |
| test_RF12 | RF12 Liberación y constancia | Evaluación con promedio 2.8 | liberado, CL-2026-0001, PDF válido, código de 12 | Igual al esperado | Sí |
| test_RF13 | RF13 Casos para la oficina | Promedio 1.6; sin evaluación 7 días; 75 días sin reporte | evaluacion_baja; evaluacion_pendiente; posible_abandono | Igual al esperado | Sí |
| test_RF14 | RF14 Reporte por interesado | Datos de ejemplo de `flujo/entrada` | oficina.md, un archivo por dependencia, estudiantes.md | 3 tipos de reporte; 1 liberado | Sí |
| Evidencia | RNF01 Corre solo en la nube | Commit con el flujo (push) | Corrida exitosa sin intervención | Corrida 47734961270: 5 trabajos exitosos en 61 s; commit "Resultados del flujo" e issue #1 publicados solos | Sí |
| Cálculo | RNF02 Costo ≤ $500 | 50 corridas al mes | ≤ $500 MXN | $0 (repositorio público) | Sí |
| test_RNF03 | RNF03 Rendimiento | 1,000 solicitudes y 1,000 reportes | < 60 s | 0.17 s | Sí |
| test_RNF04 | RNF04 Reproducible | Mismos datos dos veces | Archivos idénticos | Idénticos | Sí |

**Prueba con los datos de ejemplo (corrida del 7 de diciembre de 2026):** 15 solicitudes procesadas; 2 rechazadas por créditos (64 % y 69.5 %); 10 en servicio; 1 esperando aceptación; 13 reportes confirmados (6 en forma tácita); 2,120 horas confirmadas; 1 constancia (CL-2026-0001); 8 filas con errores detectadas; **4 excepciones para la oficina** (dos estudiantes sin cupo, un posible abandono y una evaluación no satisfactoria); 23 decisiones automáticas.

## Indicadores antes y después

**Antes:** el procedimiento manual (tomado del procedimiento del TecNM Campus Morelia, adaptado a Matehuala). No hay mediciones reales del cliente, así que los tiempos de "antes" son una estimación por actividad. **Después:** medido con el flujo y los datos de ejemplo.

Tiempo de la oficina por expediente con el proceso manual (estimado):

| Actividad | Minutos |
|---|---|
| Revisar la solicitud y el kárdex | 15 |
| Asignar el programa y elaborar el oficio de presentación | 20 |
| Recibir y archivar la carta de aceptación | 10 |
| Recibir, revisar y sellar 3 reportes bimestrales (3 × 15) | 45 |
| Capturar horas, dar seguimiento y mandar recordatorios | 30 |
| Recibir evaluación y carta de terminación, elaborar la constancia | 35 |
| **Total** | **155** |

| Indicador | Antes | Después | Cómo se midió |
|---|---|---|---|
| **Tiempo por operación:** minutos de la oficina por expediente | 155 min (estimado) | 4 min en promedio: 0 en el 73 % de los expedientes y unos 15 min en cada excepción (4 excepciones × 15 min ÷ 15 expedientes) | Excepciones de la corrida del 7 de diciembre |
| **Errores:** datos inválidos detectados antes de afectar un expediente | Dependía de la revisión manual; no había registro | 8 de 8 filas con errores detectadas y reportadas; 0 estudiantes con menos de 70 % iniciaron | `salida/errores.csv` y pruebas RF01, RF02 y RF08 |
| **Oficina:** expedientes que necesitan intervención | 100 % (todo documento pasa por la oficina) | 27 % (4 de 15) | `resumen.json` |
| **Dependencias:** trámites obligatorios por estudiante | 6 (carta de aceptación, 3 reportes sellados, carta de terminación y evaluación) | 1 (evaluación final); aceptación y reportes normales se resuelven por silencio | Reglas RF07 y RF09 |
| **Estudiantes:** días de la solicitud al inicio | 10 días hábiles (estimado: oficio impreso y respuesta en papel) | 1.8 días en promedio, 3 como máximo | `expedientes.csv` (10 estudiantes que iniciaron) |
| **Costo mensual de operar** | $5,271 MXN en tiempo de oficina (155 min × 25 expedientes × $81.60/h) | $0 en servicios en la nube + $136 MXN en tiempo de oficina por excepciones (4 min × 25 × $81.60/h) | 3-cronograma.md |

## Retorno de la inversión

- **Costo por hora de la oficina:** un auxiliar administrativo gana en promedio $10,472 MXN al mes (Indeed México, actualizado el 8 de noviembre de 2026; consultado el 6 de diciembre de 2026: https://mx.indeed.com/salaries/Auxiliar-Administrativo-Salaries). $10,472 ÷ 173.3 h = $60.43/h; con cuotas y prestaciones (× 1.35) son **$81.60/h**.
- **Ahorro de un año:** (155 − 4) min × 300 expedientes = 45,300 min = **755 h** × $81.60 = **$61,608 MXN**.
- **Inversión de un año:** construcción $10,854 + operación 12 × $0 = **$10,854 MXN**. Con la reserva de contingencia completa: $11,939.

| Concepto | MXN |
|---|---|
| Ahorro anual | $61,608 |
| Costo de construir y operar un año | $10,854 |
| Beneficio neto del primer año | $50,754 |
| **ROI** = (61,608 − 10,854) ÷ 10,854 | **468 %** |
| **Recuperación** = 10,854 ÷ (61,608 ÷ 12) | **2.1 meses** |

Aun si el ahorro real fuera la mitad de lo estimado (por ejemplo, porque el manual tomaba menos tiempo), la inversión se recuperaría en 4.2 meses.

## Lecciones aprendidas

- **Qué estimé mal y por qué.** Las estimaciones suponían trabajo manual, pero se reutilizó el análisis de reglas del prototipo y se programó con asistencia de IA. Por eso el costo real fue mucho menor (CPI de 3.91). En cambio, subestimé el tiempo que tarda empezar: entre el 24 de noviembre y el 2 de diciembre no hubo avance y el SPI cayó a 0.15. La próxima vez estimaría por bloques de trabajo con fecha comprometida, no solo por horas.
- **Qué riesgo no vi venir.** La restricción "sin páginas web ni HTML". Había trabajado un prototipo web y no revisé a tiempo que el producto debía ser un flujo en la nube; tuve que construirlo al final. También el desfase de zona horaria, que solo apareció al probar de noche.
- **Qué haría distinto.** Leer las restricciones del cliente antes de elegir la tecnología, construir primero el disparador en la nube (aunque haga poco) y escribir las pruebas al mismo tiempo que cada proceso: las pruebas con fechas fijas fueron las que encontraron los errores de plazos.
- **Qué funcionó.** Resolver el conflicto de interesados con reglas tácitas más excepciones dejó a la oficina con el 27 % de los casos. Separar los 3 procesos en trabajos distintos facilitó ver dónde estaba cada error.

## Acta de aceptación

| Campo | Contenido |
|---|---|
| **Proyecto** | Automatización del Servicio Social, TecNM Campus Matehuala |
| **Consultora** | Daina Jahaveth Vega Coronado |
| **Cliente** | Oficina de Servicio Social (representada por el docente) |
| **Entregado** | 3 procesos encadenados en GitHub Actions (`flujo/`, `.github/workflows/flujo.yml`); ejecución diaria a las 07:00 y al llegar datos; constancias PDF con folio y código; reportes para la oficina (issue diario), las dependencias y los estudiantes; 16 pruebas automáticas; documentos de las misiones 1 a 8; tablero de issues. |
| **Pendiente** | Video de 3 minutos (paquete 5.1). Configurar los secretos SMTP si el cliente quiere avisos por correo (RF03, *Podría*). Registrar el riesgo que active el docente en 5-riesgos.md. |
| **Criterios cumplidos** | RF01, RF02, RF04 a RF14, RNF01 a RNF04 (ver la tabla de pruebas). RF03 parcial. |
| **Prueba de aceptación** | Fecha: ________. Datos del cliente cargados en `flujo/entrada/` con el commit ________. Corrida de GitHub Actions: ________. Resultado: ☐ llegó solo hasta el final y es correcto ☐ requiere ajustes: ________ |

| | Nombre | Firma | Fecha |
|---|---|---|---|
| Cliente | | | |
| Consultora | Daina Jahaveth Vega Coronado | | |
