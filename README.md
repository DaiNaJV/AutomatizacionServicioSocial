# Servicio Social en Línea · TecNM Campus Matehuala

Prototipo académico de la práctica **"Automatiza tu Tec" (SCC-1007)**. Automatiza el servicio social de principio a fin: de la inscripción a la constancia **sin papeles, sin filas y con la menor intervención humana posible**.

**Página publicada:** https://dainajv.github.io/AutomatizacionServicioSocial/

> Es un prototipo: no es una plataforma oficial del TecNM, no consulta el SII y sus documentos no tienen validez oficial. Todos los datos son ficticios.

## La idea

En el proceso tradicional la oficina de Servicio Social recibe, revisa, sella y archiva cada documento de cada estudiante. En este sistema:

- **El sistema genera los documentos** (solicitud, carta compromiso, carta de aceptación, plan, reportes, carta de terminación y constancia) con folio y firma electrónica. Nadie imprime ni escanea.
- **La dependencia** (Ayuntamiento, INEA, DIF…) solo acepta estudiantes, confirma horas y evalúa, cada cosa con un clic.
- **La oficina solo atiende excepciones**, es decir, los casos que las reglas no pueden decidir solas. El panel muestra qué porcentaje de las decisiones tomó el sistema sin intervención.

## Ruta del estudiante (9 pasos)

| Paso | Qué hace el estudiante | Qué automatiza el sistema |
|---|---|---|
| 1. Registro | Crea su cuenta con su número de control y créditos | Revisa el mínimo de 70 % de créditos; si no lo cumple, manda el caso a la oficina |
| 2. Inducción | Lee las reglas y responde 5 preguntas | Califica al instante (aprueba con 4 de 5) |
| 3. Programa | Elige un programa | Solo le muestra los de su carrera con lugares libres y controla el cupo |
| 4. Solicitud | Firma escribiendo su nombre | Genera la solicitud y la carta compromiso con folio y las envía a la dependencia |
| 5. Aceptación | Espera | Recordatorio a la dependencia a los 2 días; a los 5 días el caso pasa a la oficina |
| 6. Plan de trabajo | Captura objetivo, actividades y horario | Lo valida, calcula fechas de reportes y término mínimo |
| 7. Servicio y reportes | Cada 2 meses captura sus horas | Abre y recuerda cada reporte; si la dependencia no responde en 5 días, **lo confirma solo**; si las horas exceden lo planeado, pide confirmación expresa; si pasan 30 días de atraso, marca posible abandono |
| 8. Cierre | Escribe su reporte final | Se abre solo al cumplir 500 horas y 6 meses; pide la evaluación a la dependencia |
| 9. Liberación | Descarga su constancia | **Libera automáticamente** y emite la constancia con folio verificable en línea |

## Perfiles

- **Estudiante:** ve siempre una sola cosa por hacer, su avance de horas y sus documentos.
- **Dependencia:** una lista de pendientes de un clic: aceptar o rechazar estudiantes, confirmar, ajustar o rechazar horas y evaluar.
- **Oficina de Servicio Social:** panel, excepciones, expedientes, programas, usuarios, bitácora y modo presentación.
- **Cualquier persona:** puede verificar una constancia con su folio (`#/verificar`).

## Excepciones (lo único que llega a la oficina)

| Excepción | Cuándo ocurre | Cómo se resuelve |
|---|---|---|
| Créditos por verificar | El estudiante registró menos de 70 % | La oficina captura los créditos del kárdex |
| Dependencia sin responder | 5 días sin aceptar una solicitud | Aceptar en su nombre o cambiar de programa |
| Horas fuera de lo normal | Reporte atípico sin confirmar en 10 días | Confirmar, ajustar o rechazar |
| Evaluación sin respuesta | 7 días sin evaluación final | Registrar la evaluación en nombre de la dependencia |
| Evaluación no satisfactoria | Promedio menor a "Suficiente" | Autorizar la liberación o no acreditar |
| Posible abandono | 30 días de atraso en un reporte | Dar 15 días más o dar de baja |
| Sin programa disponible | No hay lugares para su carrera | Abrir lugares o registrar un programa |

Muchas se **cierran solas** cuando la situación cambia (por ejemplo, si la dependencia responde tarde).

## Cuentas de demostración

Contraseña de todas: `password`. En la pantalla de acceso se pueden tocar para llenar el formulario.

| Correo | Perfil | Situación |
|---|---|---|
| `pedro@demo.local` | Estudiante | Recién registrado: puede recorrer la ruta desde la inducción |
| `alumno@demo.local` | Estudiante | Ana, a la mitad: puede enviar su reporte 2 |
| `jorge@demo.local` | Estudiante | Terminó horas y reporte final; espera su evaluación |
| `mariana@demo.local` | Estudiante | Liberada, con constancia verificable |
| `ayuntamiento@demo.local` | Dependencia | Tiene una solicitud, un reporte y una evaluación pendientes |
| `inea@demo.local` | Dependencia | Tiene un reporte con horas fuera de lo normal |
| `oficina@demo.local` | Oficina | Tres excepciones abiertas |

## Modo presentación

El servicio social dura meses. En **Oficina → Presentación** se puede **adelantar la fecha** (+1 día, +1 semana, +1 mes…) para mostrar en vivo cómo el sistema confirma reportes, manda recordatorios, escala casos y libera estudiantes. La página muestra la lista de **lo que el sistema hará solo** en los próximos días y un guion sugerido.

## Tecnología

- Página estática (HTML, CSS y JavaScript sin dependencias) publicada en **GitHub Pages**.
- Datos compartidos en **Supabase** (tabla `app_state`), con control de versiones para que dos personas que guardan al mismo tiempo no se sobrescriban. Cada pantalla se actualiza sola cada 3 segundos.
- Los PDF se generan en el navegador; no se guardan archivos.
- Si `assets/config.js` está vacío, funciona en modo local (datos solo en ese navegador).
- La página se actualiza sola cuando se publica una versión nueva.

### Configurar Supabase (una sola vez)

1. Crear un proyecto en https://supabase.com.
2. En **SQL Editor → New query**, pegar `supabase/setup.sql` y presionar **Run**.
3. Copiar la **Project URL** y la llave **publishable** (o **anon**) en `assets/config.js`.

### Publicar cambios

Desde la terminal de Visual Studio Code: **Ctrl + Shift + B** (ejecuta `publicar.ps1`, que actualiza la versión y sube los cambios).

## Reglas configurables

Todas están al inicio de `assets/app.js` en el objeto `RULES`: horas (500), créditos mínimos (70 %), periodo mínimo (6 meses), días para confirmación tácita (5), días para escalar a la oficina (5, 7 y 10), días para posible abandono (30), máximo de horas por bimestre (250), entre otras.

## Limitaciones

- La llave pública de Supabase permite leer y escribir la tabla, y los permisos por perfil se aplican en la página. Para producción haría falta Supabase Auth con reglas por usuario (RLS) o un servidor propio.
- No se conecta al SII: los créditos los declara el estudiante y la oficina los verifica solo cuando no alcanzan el mínimo.
- La carpeta `version-php/` es la primera versión del proyecto (PHP + MySQL) y ya no corresponde a este diseño.
