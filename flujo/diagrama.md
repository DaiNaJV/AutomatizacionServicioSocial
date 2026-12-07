# Diagrama del flujo

Los 3 procesos corren en GitHub Actions, uno después de otro. La salida de cada uno es la entrada del siguiente.

```mermaid
flowchart TD
    T1([Todos los días 07:00 CDMX]) --> PR
    T2([Llegan datos nuevos a flujo/entrada]) --> PR
    PR[Pruebas de aceptación<br/>16 pruebas] --> P1

    subgraph P1 [Proceso 1. Inscripción]
        A1[Leer solicitudes.csv + kardex.csv + programas.csv] --> A2{¿Está en el kárdex<br/>y no es repetida?}
        A2 -- No --> AE[Registrar error de datos]
        A2 -- Sí --> A3{¿Créditos ≥ 70 %?}
        A3 -- No --> AR[Rechazar y avisar cuánto le falta]
        A3 -- Sí --> A4{¿Programa de su carrera<br/>con lugar?}
        A4 -- No --> AX[Excepción a la oficina: sin cupo]
        A4 -- Sí --> A5[Asignar el más afín y avisar a la dependencia]
        A5 --> A6{¿Respuesta de la dependencia?}
        A6 -- Rechaza --> A4
        A6 -- Acepta --> A7[Inicia el servicio]
        A6 -- 3 días sin respuesta --> A7
        A7 --> A8[Calcular inicio, término mínimo 6 meses y máximo 24]
    end

    A8 -- expedientes.csv --> P2

    subgraph P2 [Proceso 2. Horas y reportes]
        B1[Leer expedientes.csv + reportes.csv + confirmaciones.csv] --> B2{¿Reporte válido?<br/>activo, fecha, 1 a 250 h, sin duplicar}
        B2 -- No --> BE[Error de datos y aviso al estudiante]
        B2 -- Sí --> B3{¿Más de 200 h?}
        B3 -- Sí --> B4{¿La dependencia lo confirmó<br/>o ajustó?}
        B4 -- No, 10 días --> BX[Excepción a la oficina: atípico]
        B3 -- No --> B5{¿Respuesta en 5 días?}
        B5 -- No --> B6[Confirmación tácita]
        B5 -- Sí --> B7[Confirmar, ajustar o rechazar]
        B4 -- Sí --> B7
        B6 --> B8[Sumar horas por estudiante]
        B7 --> B8
        B8 --> B9{¿75 días sin reportar?}
        B9 -- Sí --> BY[Excepción a la oficina: posible abandono]
    end

    B8 -- horas.csv --> P3

    subgraph P3 [Proceso 3. Cierre y liberación]
        C1[Leer horas.csv + evaluaciones.csv] --> C2{¿500 h y 6 meses?}
        C2 -- No --> C0[Sigue en servicio]
        C2 -- Sí --> C3{¿Evaluación de la dependencia?}
        C3 -- No, 7 días --> CX[Excepción a la oficina: sin evaluación]
        C3 -- Promedio < 2 --> CY[Excepción a la oficina: evaluación baja]
        C3 -- Promedio ≥ 2 --> C4[Liberar y generar constancia PDF con folio]
    end

    C4 --> AV
    subgraph AV [Avisos]
        D1[Oficina: issue en GitHub y correo<br/>solo excepciones y resumen]
        D2[Cada dependencia: sus pendientes]
        D3[Cada estudiante: su aviso]
    end
    AV --> G[(Repositorio: flujo/salida<br/>versionado con commit)]
```

## Qué recibe cada interesado

| Interesado | Qué recibe | Dónde |
|---|---|---|
| Oficina de Servicio Social | Solo los casos que necesitan una decisión (sin cupo, atípicos, posible abandono, evaluación baja o ausente, plazo vencido), el resumen del día, las constancias emitidas y los datos con errores | Issue diario en GitHub (GitHub lo envía por correo) y `salida/reportes/oficina.md` |
| Dependencias | Estudiantes por aceptar, reportes por confirmar con la fecha en que se confirman solos, evaluaciones pendientes | `salida/reportes/dependencias/<dependencia>.md` y correo |
| Estudiantes | Solicitud aceptada o rechazada (con lo que falta), inicio del servicio, reporte confirmado o rechazado, recordatorios, constancia | `salida/reportes/estudiantes.md` y correo |
