# Guion del video (3 minutos)

Regla del video: se muestra cada disparo y **no se toca nada** después de disparar.

| Tiempo | Qué se muestra | Qué se dice |
|---|---|---|
| 0:00–0:20 | README del repositorio | "Somos una consultora contratada por la Oficina de Servicio Social del TecNM Matehuala. Automatizamos 3 procesos encadenados: inscripción, horas y liberación. Corren solos en GitHub Actions." |
| 0:20–0:45 | `flujo/diagrama.md` | "La salida de la inscripción (`expedientes.csv`) es la entrada de horas, y la salida de horas (`horas.csv`) es la entrada de liberación. La oficina solo recibe excepciones." |
| 0:45–1:05 | Disparo 1: editar `flujo/entrada/solicitudes.csv` en GitHub, agregar `2026-12-07,22010210` y hacer commit | "Disparo por datos nuevos: llega una solicitud. Desde aquí ya no toco nada." |
| 1:05–1:35 | Pestaña **Actions**: la corrida avanza sola por Pruebas → Proceso 1 → Proceso 2 → Proceso 3 → Avisos | "Primero corren 16 pruebas; luego cada proceso en su propio trabajo, pasando su salida al siguiente." |
| 1:35–1:50 | El disparo programado: `.github/workflows/flujo.yml` línea del `cron` y una corrida con evento *schedule* | "Disparo por horario: todos los días a las 7:00 corre solo, aunque nadie suba nada, para que avancen los plazos tácitos." |
| 1:50–2:15 | **Oficina:** issue "Reporte de la Oficina…" | "La oficina solo ve lo que necesita decidir: estudiantes sin lugar, posible abandono, evaluación baja. Todo lo demás lo decidió el flujo." |
| 2:15–2:35 | **Dependencias:** `flujo/salida/reportes/dependencias/h-ayuntamiento-de-matehuala.md` | "Cada dependencia recibe sus pendientes y la fecha en que se resuelven solos si no responde." |
| 2:35–2:50 | **Estudiantes:** `flujo/salida/reportes/estudiantes.md` (fila de Daniela aceptada o en espera) y la constancia `CL-2026-0001.pdf` | "Cada estudiante recibe su aviso; quien termina recibe su constancia con folio y código de verificación." |
| 2:50–3:00 | `flujo/salida/errores.csv` | "Los datos con errores no detienen el flujo: se reportan a la oficina. Fin." |
