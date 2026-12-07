# Misión 4. Herramientas y arquitectura

## Volumen que debe soportar

Unas 50 corridas al mes (una diaria y unas 20 por datos nuevos), 25 solicitudes, hasta 100 reportes y 25 cierres al mes. En herramientas que cobran por paso, cada registro usa de 3 a 5 pasos: **entre 1,000 y 2,000 tareas al mes**.

## Comparación de 5 opciones (matriz ponderada)

Calificación de 1 (malo) a 5 (excelente). Puntaje = Σ (peso × calificación) ÷ 5, sobre 100.

| Criterio | Peso | GitHub Actions + Python | Google Apps Script + Sheets | n8n Cloud (Starter) | Make (Core) | Zapier (Professional) |
|---|---|---|---|---|---|---|
| Cumple las restricciones (reglas de fechas, tácitas, sin web, corre solo) | 20 | 5 | 4 | 4 | 3 | 2 |
| Disparadores necesarios (horario diario y llegada de datos) | 15 | 5: cron y push | 4: por tiempo y por cambio | 5: horario y webhook | 4: horario y webhook | 4: horario y webhook |
| Corre en la nube | 10 | 5 | 5 | 5 | 5 | 5 |
| Costo mensual con el volumen del cliente | 20 | 5: $0 | 5: $0 | 3: ≈ $440 MXN | 4: ≈ $222 MXN | 2: ≥ $370 MXN y no alcanza |
| Límites del plan gratuito | 10 | 5: sin límite en repositorio público | 3: 90 min/día de disparadores, 100 correos/día | 2: no hay plan gratuito en la nube | 2: 1,000 créditos/mes | 1: 100 tareas/mes |
| Dependencia del proveedor (si sube precio o cierra) | 15 | 4: Python corre en cualquier lado; solo el YAML es de GitHub | 3: código atado a servicios de Google | 3: se puede autoalojar | 2: escenarios solo corren en Make | 2: no se puede llevar a otro lado |
| Se puede exportar a GitHub | 10 | 5: ya vive en GitHub | 4: con `clasp` | 4: exporta JSON | 3: exporta blueprint JSON | 1: no exporta |
| **Puntaje** | **100** | **97** | **81** | **74** | **66** | **48** |

**Fuentes (consultadas el 6 de diciembre de 2026):**

- GitHub Actions: uso de ejecutores estándar gratis en repositorios públicos; 2,000 min/mes en GitHub Free para privados. https://docs.github.com/en/billing/managing-billing-for-github-actions/about-billing-for-github-actions
- Google Apps Script: cuentas gratuitas con 90 min/día de disparadores, 6 min por ejecución y 100 destinatarios de correo al día. https://developers.google.com/apps-script/guides/services/quotas
- n8n Cloud: Starter desde 20 € al mes (pago anual) con 2,500 ejecuciones; sin plan gratuito en la nube. https://n8n.io/pricing
- Make: plan gratuito de 1,000 créditos al mes; Core desde USD 12 al mes (pago anual) por 10,000 créditos. https://www.make.com/en/pricing
- Zapier: plan gratuito de 100 tareas al mes; Professional desde USD 19.99 al mes con 750 tareas (insuficiente para 1,000 a 2,000). https://zapier.com/pricing
- Conversión a pesos con el FIX de Banxico de 18.4930 MXN por dólar: https://www.banxico.org.mx/apps/dao-web/4/52/Fix48.html

**Decisión:** GitHub Actions + Python. Es la única opción con costo $0 sin límites prácticos para este volumen, el código ya vive en GitHub (requisito del proyecto) y las reglas con fechas (aceptación y confirmación tácitas, 6 meses, 75 días) se expresan mejor en código que en módulos visuales. Apps Script quedó segundo; se descartó porque obliga a guardar los datos en Google Sheets y depende de cuotas diarias.

## Ficha del stack

| Pieza | Tipo | Versión | Qué hace | Alternativa descartada |
|---|---|---|---|---|
| Python | Lenguaje de programación | 3.12 (en la nube, la versión 3.12 más reciente que instala `setup-python`); probado también en 3.13.18 | Implementa los 3 procesos y los avisos | JavaScript en Apps Script |
| Biblioteca estándar: `csv`, `datetime`, `zoneinfo`, `hashlib`, `smtplib`, `urllib.request`, `json` | Librería | La de Python 3.12 | Leer y escribir CSV, fechas en hora de la Ciudad de México, códigos de verificación, correo y API de GitHub | `pandas` (demasiado pesado para este volumen y requiere instalación) |
| `unittest` | Librería | La de Python 3.12 | 16 pruebas de aceptación que corren antes de cada ejecución | `pytest` (requiere instalación) |
| GitHub Actions | Servicio | Ejecutor `ubuntu-latest` | Corre el flujo en la nube: diario a las 07:00 y al llegar datos | n8n Cloud |
| `actions/checkout` | Servicio (acción) | v4 | Descarga el repositorio en cada trabajo | — |
| `actions/setup-python` | Servicio (acción) | v5 | Instala Python 3.12 | Imagen de Docker propia |
| `actions/upload-artifact` y `download-artifact` | Servicio (acción) | v4 | Pasan la salida de un proceso al siguiente | Un solo trabajo con los 3 procesos (no se ve la cadena) |
| GitHub REST API (Issues) y `gh` CLI | Servicio o API | API v3 (`application/vnd.github+json`); `gh` preinstalado en el ejecutor | Publica el reporte diario de la oficina como issue y crea su etiqueta | Bot de Telegram (requiere que alguien lo use) |
| SMTP | Servicio | Protocolo con STARTTLS, puerto 587 | Envío opcional de avisos por correo | API de un proveedor de correo de pago |
| CSV UTF-8 | Formato de datos | — | Entrada y salida de cada proceso | Base de datos en Supabase (otra pieza que mantener) |
| Markdown | Formato de datos | GitHub Flavored Markdown | Reportes por interesado | HTML (prohibido en este proyecto) |
| PDF | Formato de datos | 1.4, generado sin librerías | Constancia de liberación | `reportlab` (requiere instalación) |
| YAML | Formato de datos | — | Definición del flujo en GitHub Actions | — |
| Mermaid | Formato de datos | El que interpreta GitHub | Diagramas del flujo, arquitectura, EDT y Gantt | Imágenes exportadas de otra herramienta |

## Arquitectura

```mermaid
flowchart LR
    subgraph Entrada [flujo/entrada · CSV]
        K[kardex.csv]
        PRG[programas.csv]
        S[solicitudes.csv]
        RD[respuestas_dependencias.csv]
        R[reportes.csv]
        CF[confirmaciones.csv]
        EV[evaluaciones.csv]
        PA[parametros.csv]
    end
    subgraph Nube [GitHub Actions · ubuntu-latest]
        T((Cron 07:00 / push)) --> PT[Pruebas]
        PT --> P1[Proceso 1<br/>Inscripción]
        P1 -- artefacto etapa1<br/>expedientes.csv --> P2[Proceso 2<br/>Horas]
        P2 -- artefacto etapa2<br/>horas.csv --> P3[Proceso 3<br/>Liberación]
        P3 -- artefacto etapa3<br/>liberacion.csv + PDF --> AV[Avisos]
    end
    K & PRG & S & RD --> P1
    R & CF --> P2
    EV --> P3
    PA -.reglas.-> P1 & P2 & P3
    AV -- commit --> SAL[(flujo/salida<br/>resultados versionados)]
    AV -- issue diario --> OF[Oficina de Servicio Social]
    AV -- dependencias/*.md + correo --> DEP[Dependencias]
    AV -- estudiantes.md + correo --> EST[Estudiantes]
    SEC[[Secretos de GitHub<br/>SMTP_*]] -.-> AV
```

Los datos se guardan en el propio repositorio: la entrada en `flujo/entrada/` y los resultados de cada corrida en `flujo/salida/`, con un commit por corrida (historial completo con `git log`). Las contraseñas de correo viven solo en los secretos de GitHub.

## Decisiones de diseño

| # | Qué había que decidir | Opciones | Elección | Consecuencia |
|---|---|---|---|---|
| D1 | Dónde corre el flujo | GitHub Actions, Apps Script, n8n, Make, Zapier | GitHub Actions + Python | Costo $0 y todo en GitHub; a cambio, el cron de GitHub puede retrasarse algunos minutos en horas de mucha carga (riesgo R4). |
| D2 | Dónde se guardan los datos | Base de datos (Supabase), Google Sheets, CSV en el repositorio | CSV en el repositorio | Cada corrida queda versionada y auditable sin servicios extra; a cambio, no sirve para miles de registros por día (no es el caso: 25 solicitudes al mes). |
| D3 | Qué pasa cuando la dependencia no responde | Esperar su firma siempre, escalar a la oficina, confirmación tácita | Tácita para lo normal (3 y 5 días) y escalamiento para lo atípico | Resuelve el conflicto de interesados (1-acta.md) y quita a la oficina del camino normal; a cambio, se depende del umbral de 200 h para frenar abusos (riesgo R2). |
| D4 | Cómo encadenar los procesos | Un solo trabajo, tres trabajos con artefactos | Tres trabajos con `needs` y artefactos | La salida de cada proceso es visible y descargable en cada corrida, y un fallo indica en qué proceso ocurrió; a cambio, la corrida tarda unos segundos más. |
| D5 | Cómo recibe la oficina su reporte | Correo, bot, issue de GitHub | Issue diario (GitHub lo envía por correo) y correo opcional | Funciona sin configurar contraseñas; a cambio, la oficina necesita una cuenta de GitHub para verlo en la página. |
| D6 | Cómo generar la constancia | Librería de PDF, plantilla en Word, PDF escrito a mano | PDF 1.4 generado sin librerías | No hay nada que instalar ni versiones que se rompan; a cambio, el diseño es sencillo (una página, Helvetica). |
