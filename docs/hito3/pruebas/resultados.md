# Resultados de las pruebas con usuarios — TutorHub (Hito 3)

## Tabla de resultados

| Persona | Fecha | Perfil | Consentimiento | No es del curso | Tarea 1 | Tarea 2 | Tarea 3 | Tarea 4 | Dónde se trabó | SUS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1 | 06/12/2026 | Probó como Creador · externo a la carrera | Sí | Sí | Sí · ≈ 1 min | Sí · ≈ 4 min | Sí · ≈ 3 min | Sí · ≈ 3 min | Al crear la cuenta se perdió y no sabía que debía revisar su correo para confirmar e iniciar sesión. | 60 |
| P2 | 06/12/2026 | Probó como Creador · externo a la carrera | Sí | Sí | Sí · ≈ 2 min | Sí · ≈ 5 min | Con ayuda · ≈ 8 min | Sí · ≈ 6 min | En el celular solo aparecía un signo de más y no identificó que ese botón servía para crear un tutorial. | 60 |
| P3 | 06/12/2026 | Probó como Creador · externo a la carrera | Sí | Sí | Sí · ≈ 2 min | Sí · ≈ 7 min | Sí · ≈ 6 min | Sí · ≈ 5 min | Al crear la cuenta esperaba iniciar sesión directamente o llegar automáticamente a la pantalla de acceso. | 87,5 |
| P4 | 06/12/2026 | Probó como Creador · externo a la carrera | Sí | Sí | Sí · ≈ 2 min | Sí · ≈ 7 min | Sí · ≈ 7 min | Sí · ≈ 7 min | Sin observaciones reportadas. No recibió ayuda. | 72,5 |
| P5 | 06/12/2026 | Probó como Creador · externo a la carrera | Sí | Sí | Sí · ≈ 1 min | Sí · ≈ 4 min | Sí · ≈ 3 min | Con ayuda · ≈ 5 min | No encontró el tutorial que tenía el paquete de práctica. También le faltó una indicación sobre qué hacer después de crear la cuenta y cómo confirmar el correo. | 67,5 |

> Los minutos marcados con «≈» son estimaciones retrospectivas. Se repartió la duración total informada priorizando las tareas en que se observó mayor demora. «Sí» significa que la persona completó la tarea sin ayuda. «Con ayuda» indica que la completó con intervención del equipo.

Duración total informada por sesión: P1 **11 min** (sin ayuda), P2 **21 min**, P3 **20 min**, P4 **23 min** (sin ayuda), P5 **13 min**. **Promedio de las cinco sesiones: 17 min 36 s** (88 minutos entre cinco sesiones). No se cronometraron las tareas por separado.

Según la observación del equipo, en la mayoría de las sesiones la demora se concentró en crear la cuenta, confirmar el correo e iniciar sesión (tarea 2); preparar el borrador y añadir pasos e imágenes (tarea 3); y encontrar el tutorial que incluía el paquete para probar el módulo de pago (tarea 4). Durante las pruebas se detectó el límite de envío de correos de Supabase. El equipo configuró SMTP y verificó posteriormente que se podían recibir confirmaciones.

---

## Tabla del SUS

| Persona | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | Puntaje |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1 | 3 | 1 | 5 | 1 | 5 | 1 | 3 | 5 | 1 | 5 | 60 |
| P2 | 2 | 2 | 2 | 5 | 3 | 1 | 3 | 1 | 4 | 1 | 60 |
| P3 | 3 | 1 | 3 | 1 | 5 | 1 | 4 | 1 | 5 | 1 | 87,5 |
| P4 | 4 | 3 | 3 | 4 | 5 | 1 | 4 | 1 | 5 | 3 | 72,5 |
| P5 | 3 | 2 | 3 | 2 | 3 | 2 | 3 | 2 | 4 | 1 | 67,5 |

---

## Tabla de problemas

> Cada problema debe copiar **tal cual** el texto de «Dónde se trabó» de al menos una de las personas de «Lo vieron», referenciar un commit subido después de la fecha de esa prueba que modifique archivos fuera de `docs/`, e incluir capturas en `docs/hito3/pruebas/`.

| Problema | Lo vieron | Qué cambiamos | Commit | Antes / después |
| --- | --- | --- | --- | --- |
| Al crear la cuenta se perdió y no sabía que debía revisar su correo para confirmar e iniciar sesión. | P1, P3, P5 | El registro muestra instrucciones y un enlace a Iniciar sesión. Si la confirmación inicia la sesión, TutorHub vuelve a Inicio y muestra «Correo verificado correctamente». | [e849753](https://github.com/uleam-web-2026-2/webIB-Espinoza-Solorzano/commit/e849753b765a5b137aaa36a5155fdf9fb82b321e) | [Antes](registro_antes.png) / [Después](registro_despues.png) |
| En el celular solo aparecía un signo de más y no identificó que ese botón servía para crear un tutorial. | P2 | En móvil, el menú de navegación incluye la opción «Crear tutorial» con icono y nombre completo para el rol Creador. | [e849753](https://github.com/uleam-web-2026-2/webIB-Espinoza-Solorzano/commit/e849753b765a5b137aaa36a5155fdf9fb82b321e) | [Antes](crear_movil_antes.png) / [Después](crear_movil_despues.png) |
| No encontró el tutorial que tenía el paquete de práctica. También le faltó una indicación sobre qué hacer después de crear la cuenta y cómo confirmar el correo. | P5 | La Biblioteca identifica los tutoriales con recursos descargables y permite encontrarlos con el filtro «Solo con recursos descargables». La primera fila documenta la corrección de la confirmación del correo. | [e849753](https://github.com/uleam-web-2026-2/webIB-Espinoza-Solorzano/commit/e849753b765a5b137aaa36a5155fdf9fb82b321e) | [Antes](paquete_biblioteca_antes.png) / [Después](paquete_biblioteca_despues.png) |

Para cada escenario, toma el antes en la versión usada durante las pruebas y el después en la versión corregida. Usa el mismo dispositivo y encuadre en cada par, y oculta correos y otros datos personales.
