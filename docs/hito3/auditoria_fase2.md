# Auditoría técnica, funcional y de seguridad de TutorHub

Las secciones 1 a 4 conservan el diagnóstico histórico de las fases 2 y 2.1. La sección 5 registra el estado de la fase 2.2 al 30 de noviembre de 2026.

- **Proyecto:** TutorHub (Plataforma web de creación y revisión de tutoriales paso a paso)
- **Rama de trabajo:** `hito3`
- **Referencia base:** `c6ce351` (cierre de `main` / `taller13`) y `e6e1e41` (evidencias iniciales de accesibilidad `antes_*`)

---

## 1. Estado inicial auditado y brechas identificadas

Al auditar el código heredado de los hitos anteriores (`docs/hito1_ficha_negocio.md`, `docs/hito2_hoja.md`, `docs/hito2_esquema.sql` y `src/`) se constató lo siguiente:

1. **Vistas del Hito 2 incompletas (3 de 6 faltantes):**
   - Existían `Mis tutoriales` (`#/`), `Detalle del tutorial` (`#/tutoriales/:id`), `Nuevo tutorial` (`#/nuevo`) y `Acceso` (`#/acceso`).
   - Faltaban por completo `Editor de tutorial` (`#/tutoriales/:id/editar`), `Bandeja de revisión` (`#/revisiones`) y `Revisión del tutorial` (`#/revisiones/:id`).
2. **Brechas en base de datos, RLS y flujo de estados (`docs/hito2_esquema.sql`):**
   - No existían políticas ni privilegios de escritura sobre `public.pasos_tutorial` ni de lectura/registro sobre `public.revisiones`.
   - La política `tutoriales_actualizar_estado` del Taller 10 permitía al rol `Revisor` ejecutar `PATCH` directo sobre `public.tutoriales` para pasar a `publicado` o `borrador` **sin registrar el dictamen ni las observaciones en `public.revisiones`**, rompiendo la trazabilidad del dominio.
   - `GRANT INSERT ON public.tutoriales` era de tabla completa (permitiendo enviar manualmente `id` o `fecha_creacion`).
   - La restricción `UNIQUE (tutorial_id, orden)` en `pasos_tutorial` no era `DEFERRABLE`, impidiendo intercambiar el orden de dos pasos dentro de una misma transacción.
3. **Riesgos de concurrencia, URLs y caché compartida detectados en la revisión crítica (Fase 2.1):**
   - **Condición de carrera pasos ↔ envío a revisión:** bajo aislamiento `READ COMMITTED`, eliminar el último paso de un borrador en una pestaña mientras otra pestaña ejecutaba `UPDATE tutoriales SET estado = 'en_revision'` podía superar `EXISTS (SELECT 1 FROM pasos_tutorial ...)` simultáneamente y dejar un tutorial en revisión con 0 pasos.
   - **Riesgo de esquemas peligrosos en enlaces de pasos:** enlazar `paso.captura_url` sin validación de protocolo al renderizar exponía a `javascript:`, `data:` o rutas relativas de red (`//dominio-externo`) si existieran filas insertadas por API.
   - **Riesgo de exposición entre cuentas en Service Worker y Web Storage:** `public/sw.js` usaba `caches.match(..., { ignoreVary: true })`; si el cierre de sesión se interrumpía o cambiaba de cuenta sin limpiar caché a tiempo, una segunda cuenta autenticada sin red podía recibir respuestas cacheadas de la cuenta anterior, y `sessionStorage` conservaba `tutorhub.borrador`.

---

## 2. Arquitectura funcional implementada (6 vistas del Hito 2)

| # | Vista comprometida | Ruta | Archivo principal | Capacidades implementadas |
| --- | --- | --- | --- | --- |
| 1 | Mis tutoriales | `#/` | `src/Listado.svelte`, `src/FilaTutorial.svelte` | Listado real desde Supabase, filtro persistente por estado, carga/vacío/error, envío rápido a revisión solo para `Creador` autor (previa comprobación de pasos) y acceso directo a edición o dictamen según rol. |
| 2 | Detalle del tutorial | `#/tutoriales/:id` | `src/DetalleTutorial.svelte` | Metadatos completos, lista ordenada de pasos con enlaces saneados (`obtenerUrlSegura`), coordenadas X/Y, elemento señalado en texto escapado e historial de revisiones visible para `Revisor` o `Creador` autor. |
| 3 | Nuevo tutorial | `#/nuevo` | `src/Formulario.svelte` | Creación de tutorial en estado inicial `borrador`, categorías dinámicas desde Supabase, validación accesible con traslado de foco, respaldo temporal en `sessionStorage` y enlace inmediato al editor del borrador creado. |
| 4 | Editor de tutorial | `#/tutoriales/:id/editar` | `src/EditorTutorial.svelte` | Edición de datos generales del borrador propio, alta/edición/eliminación de pasos, reordenamiento transaccional (`intercambiar_orden_pasos`), visualización de observaciones de devolución y envío validado a revisión. |
| 5 | Bandeja de revisión | `#/revisiones` | `src/BandejaRevision.svelte` | Exclusiva para rol `Revisor`; consulta tutoriales en estado `en_revision`, soporta estado vacío/error/aviso sin conexión y enlaza a la evaluación individual. |
| 6 | Revisión del tutorial | `#/revisiones/:id` | `src/RevisionTutorial.svelte` | Exclusiva para rol `Revisor`; presenta metadatos, pasos e historial previo, y registra atómicamente el dictamen (`Aprobado` → `publicado`, `Devuelto` → `borrador` con observaciones obligatorias) vía RPC. |

Módulos de soporte creados o actualizados con separación de responsabilidades: `src/tipos.ts`, `src/estado.ts`, `src/errores.ts`, `src/validaciones.ts`, `src/sesion.svelte.ts`, `src/tutoriales.ts`, `src/pasos.ts` y `src/revisiones.ts`.

---

## 3. Endurecimiento de seguridad en base de datos, Service Worker y cliente (Fase 2.1)

1. **Migración SQL compatible y sin bypass (`docs/hito3/migracion_fase2_rls_y_rpc.sql` y `docs/hito3/esquema.sql`):**
   - Sustitución segura de la restricción `UNIQUE (tutorial_id, orden)` (detectando dinámicamente su nombre en `pg_constraint`) por `DEFERRABLE INITIALLY IMMEDIATE`.
   - Restricciones `CHECK (... NOT VALID)` (`pasos_captura_url_segura_chk`, `pasos_pagina_url_segura_chk`) que rechazan espacios, barras invertidas (`\`), rutas `//` y esquemas distintos de `http://`, `https://` o `/ruta-interna`.
   - Eliminación explícita de `tutoriales_actualizar_estado` (Taller 10) y `revisiones_crear`.
   - **Prohibición de aprobar/devolver por API directa:** `tutoriales_actualizar` restringe `UPDATE` únicamente al `Creador` autor sobre filas en `borrador` (con paso permitido solo a `borrador` o a `en_revision` cuando existe al menos un paso). Ningún `Revisor` puede alterar `tutoriales` mediante `PATCH`.
   - **Prohibición de revisiones huérfanas:** `REVOKE ALL ON public.revisiones FROM anon, authenticated` seguido únicamente de `GRANT SELECT ON public.revisiones TO authenticated`. Ningún cliente puede insertar, editar ni borrar directamente en `public.revisiones`.
   - **Inmutabilidad por columna:** `REVOKE INSERT, UPDATE, DELETE` previo en `usuarios`, `categorias`, `tutoriales` y `pasos_tutorial`; `GRANT INSERT` en `tutoriales` sin `id` ni `fecha_creacion`; `GRANT UPDATE` en `tutoriales` sin `id`, `autor_id` ni `fecha_creacion`; `GRANT UPDATE` en `pasos_tutorial` sin `id` ni `tutorial_id`.
2. **Control de condiciones de carrera y funciones RPC:**
   - Trigger `trg_proteger_edicion_pasos_borrador` (`BEFORE INSERT OR UPDATE OR DELETE ON public.pasos_tutorial`) que bloquea la fila padre en `public.tutoriales` con `FOR UPDATE` exigiendo `estado = 'borrador'`, serializando el borrado/edición de pasos frente al envío a revisión.
   - `public.registrar_revision_tutorial` definida como `SECURITY DEFINER` con `SET search_path = public, pg_temp`, `REVOKE ALL FROM PUBLIC, anon` y `GRANT EXECUTE TO authenticated`: valida `auth.uid()` y rol `Revisor`, bloquea el tutorial con `FOR UPDATE` exigiendo `estado = 'en_revision'`, impide autorrevisión (`autor_id = v_revisor_id`), exige observaciones al devolver y ≥ 1 paso al aprobar, e inserta en `revisiones` + actualiza `tutoriales.estado` en una sola transacción.
   - `public.intercambiar_orden_pasos` (`SECURITY INVOKER`, `SET search_path = public, pg_temp`, `REVOKE ALL FROM PUBLIC, anon`): bloquea primero el tutorial padre (`FOR UPDATE OF t`) y luego ambos pasos en orden determinista `ORDER BY id FOR UPDATE` para impedir interbloqueos (*deadlocks*).
3. **Protección frente a XSS y enlaces peligrosos en el cliente:**
   - Cero uso de `{@html}`, `innerHTML` o `setHTMLUnsafe`; todos los campos (`titulo`, `descripcion`, `instruccion`, `elemento_html`, `texto_elemento`, `observaciones`) se renderizan como texto escapado.
   - `obtenerUrlSegura()` valida el esquema antes de renderizar `<a href=...>` en `DetalleTutorial.svelte` y `RevisionTutorial.svelte`, mostrando texto inerte si una URL almacenada fuera inválida.
4. **Privacidad de caché offline y sesión en equipos compartidos:**
   - `public/sw.js` (`CACHE = "tutorhub-v2"`) extrae el `sub` del JWT en `Authorization` y marca cada copia con `X-Copia-Propietario` (`anon` o `uid:<uuid>`). En modo sin conexión, `primeroRed` bloquea cualquier copia privada cuyo propietario no coincida exactamente con el usuario autenticado actual.
   - `limpiarCacheDatos()` en `src/sesion.svelte.ts` compara el origen exacto (`Origin.from()` / `new URL().origin`, evitando falsos positivos de `startsWith()`) y borra tanto las entradas de Supabase en Cache API como `sessionStorage.removeItem('tutorhub.borrador')` al cerrar sesión o detectar cambio de `tutorhub.cache_uid`.

---

## 4. Estado de pruebas ejecutadas frente a pruebas pendientes

### Pruebas ejecutadas y aprobadas en local / solo lectura

- `npm run check` (`svelte-check` + `tsc`): **0 errores y 0 advertencias**.
- `npm run build` (`vite build`): compilación de producción satisfactoria.
- **Pruebas unitarias puras (10/10):** máquina de estados por rol, validación de pasos y dictámenes, bloqueo de `javascript:`/`data:`/`vbscript:`/`//`/`\` en `obtenerUrlSegura`, validación exacta de origen en `coincideOrigenConfiable` y traducción comprensible de errores HTTP/red.
- **Pruebas de rechazo RLS sobre Supabase actual sin modificar datos (6/6):** bloqueo de `POST`/`PATCH` anónimo en `tutoriales`, bloqueo de `GET` anónimo en `revisiones`, bloqueo de autopublicación directa por `Creador`, bloqueo de `POST` directo de `Creador` en `revisiones` e inmutabilidad de `autor_id`.
- **Pruebas E2E en navegador real (Chrome Headless + CDP):** carga de las 8 rutas, títulos dinámicos, cero desbordamiento horizontal a `390 px`, `640 px` (`1280 px` al `200 %` de zoom) y `1280 px`, inicio de sesión de solo lectura con `Creador`, carga del `EditorTutorial` sobre borrador propio real, sello `X-Copia-Propietario` del Service Worker, rechazo offline ante otro JWT distinto y limpieza completa al cerrar sesión.
- **Auditoría automática de accesibilidad (Lighthouse `13.6.0` / `axe-core 4.14.0`):** ejecutada sobre el DOM real renderizado de las vistas (conservando intactos los informes `antes_*` publicados en `e6e1e41`).

### Pruebas pendientes (no declaradas como aprobadas todavía)

1. **Ejecución de `docs/hito3/migracion_fase2_rls_y_rpc.sql` en Supabase remoto** (retenida expresamente por restricción de la Fase 2.1 hasta revisión docente/equipo).
2. **Pruebas integrales de escritura posmigración en Supabase remoto:** crear/editar/reordenar/eliminar pasos en `pasos_tutorial`, probar el bloqueo transaccional concurrente en vivo y emitir dictámenes `Aprobado` y `Devuelto` con una cuenta real de rol `Revisor` invocando `registrar_revision_tutorial`.
3. **Pruebas manuales asistivas completas:** recorrido humano de extremo a extremo con lector de pantalla real (**NVDA** o **Narrator** en Windows) verificando locución verbal de regiones, tablas apiladas, anuncios `role="alert"` / `role="status"` y operación exclusiva con teclado físico.

## 5. Fase 2.2 · revisión del 30 de noviembre de 2026

### Diagnóstico y alcance

Tras `git fetch origin`, la rama local `hito3` y su referencia remota coincidían en `150fc4f`, con el árbol limpio. Se consultaron la ficha y la matriz del Hito 2, las decisiones del Taller 13, el enunciado y la rúbrica del Hito 3, la guía complementaria y el índice del ZIP del docente. Las seis vistas y la revisión humana siguen formando el flujo de TutorHub. El material de pago e IA se consultó como referencia para fases posteriores.

El proyecto configurado es `dpvakjwsgdohemwlongo`, PostgreSQL **17.11**. Se consultaron exclusivamente catálogos, conteos agregados y dos lecturas públicas de la Data API. Se observaron cinco tablas con RLS, siete políticas previas, el permiso directo de actualización sobre la columna `tutoriales.estado` y ausencia de las RPC del flujo propuesto. En el momento de la consulta había cinco borradores sin pasos, una entrega en revisión y tres publicaciones con pasos. Ningún dato de personas ni de contenido fue necesario para preparar el respaldo.

| Gravedad | Hallazgo | Corrección y evidencia |
|---|---|---|
| Alta | El envío anterior dependía de la consulta del navegador y del `EXISTS` de una política dentro de un `UPDATE`. La operación directa sobre un paso y el intercambio también podían adquirir padre e hijo en distinto orden. | Se retiró el cambio directo de estado y la escritura directa en pasos. Las RPC bloquean primero el tutorial. La validación de entrega se ejecuta en una sentencia posterior. Dos conexiones comprobaron ambos órdenes entre envío y borrado. |
| Alta | En el esquema remoto del Taller 10 el Revisor podía cambiar el estado sin que se exigiera una fila de dictamen. Era además necesario revisar los permisos previos de columna antes de conceder los definitivos. | La migración comprueba la línea base y reemplaza las políticas de escritura. Recalcula permisos de tabla y columna. Aprobar y devolver registran el dictamen en la misma transacción. |
| Alta | El SW v2 interceptaba GET de múltiples orígenes, usaba `ignoreVary` y asignaba propietarios a partir del contenido de un token sin verificar su autenticidad. Una carga antigua podía completar después de un cambio de cuenta. | Caché de recursos del build y dos consultas públicas enumeradas. Las peticiones privadas van a red. El cambio de identidad invalida las cargas anteriores, remonta las vistas y limpia los borradores de la pestaña. |
| Alta | La hoja del Hito 2 contenía una contraseña de demostración en texto claro. | Se retiró su valor de la versión actual y se conservó la referencia al acceso docente. El historial publicado sigue conteniéndolo. Si sigue activa, la pareja debe rotarla e invalidar sesiones desde Supabase. |
| Media | Un 401/403 del historial aparecía como lista vacía. Algunas pantallas podían conservar el tutorial inicial ante un error de lectura. | Los errores de permisos llegan al estado de error con reintento. Editor y Revisión consultan el registro actual. Chromium comprobó el mensaje ante un 403. En Detalle, el tutorial y sus pasos siguen visibles y se puede reintentar solo el historial. |
| Media | Al cambiar las coordenadas en el editor, los campos numéricos de Svelte entregaban números a una validación que esperaba texto. La compilación no detectaba el fallo al guardar. | Se tiparon los campos como número o valor ausente. La prueba recorre el formulario, cambia las dos coordenadas y comprueba la respuesta de la RPC. |
| Baja | Un POST de creación con respuesta ilegible podía presentar un mensaje de éxito sin identificador confirmado. | La creación exige el identificador devuelto y comprueba que sigue activa la misma cuenta antes de limpiar el borrador. |

No se comprobó una pérdida de datos ni una divulgación efectiva en el servicio remoto. El doble dictamen y una revisión parcialmente guardada se descartaron en el SQL nuevo mediante pruebas con dos conexiones y un fallo inducido en una base desechable. La recepción de resultados antiguos tras cerrar sesión se comprobó con dos pestañas y una respuesta HTTP retenida.

### Decisiones de base de datos

- El Creador conserva el alta de su propio borrador y la edición de sus campos generales bajo RLS. El servidor asigna el estado inicial, el identificador y las fechas. El cliente no tiene privilegios de escritura directa sobre roles, revisiones, pasos, estado ni autoría existente.
- Guardar, borrar, intercambiar, enviar y dictaminar son las cinco RPC públicas. Se ejecutan bajo `tutorhub_flujo`, un rol sin login ni permiso para omitir RLS. El rol tiene acceso al perfil propio y solo a las operaciones de tabla necesarias para esas RPC. Las funciones validan identidad, rol, autoría o independencia del revisor, estado y parámetros. Los roles cliente no son miembros. Los auxiliares viven en un esquema privado y las funciones tienen `search_path` vacío. Los privilegios de ejecución se conceden explícitamente a `authenticated`.
- Bajo `READ COMMITTED`, después del bloqueo, otra sentencia de una función `VOLATILE` ve los cambios ya confirmados. La aprobación revalida también los pasos históricos. El dictamen se vincula a la fecha de actualización que vio el Revisor. Si hubo una devolución y un nuevo envío entre dos visitas, la versión anterior se rechaza aunque el estado vuelva a ser el mismo. La devolución permite corregir entregas antiguas incompletas. El orden de un paso nuevo se calcula en el servidor bajo el mismo bloqueo. El intercambio modifica ambos órdenes en una sentencia con unicidad diferible. El trigger conserva la defensa ante operaciones administrativas y usa `NOWAIT` si un padre está ocupado. Las modificaciones de pasos actualizan la versión y fecha del padre.
- La restricción de contenido de pasos es `NOT VALID` para preservar filas históricas. Se aplica a escrituras nuevas. El control de entrega examina también las filas preexistentes antes de enviar o aprobar. La migración no corrige registros por su cuenta.
- En este proyecto `postgres` carece de facultad para delegar acceso al esquema `auth`. La función privada `uid_actual()` enlaza la referencia a `auth.uid()` al crearse. Se comprobó la concesión preexistente de ejecución a `PUBLIC`.

### Caché, cuentas y lectura offline

El SW instalado con la build usa dos cachés versionadas de TutorHub. La caché de instalación contiene `/`, el manifiesto, favicon, iconos y los JS/CSS del HTML del propio origen. La revisión depende también de los archivos estáticos. La otra caché admite GET de `/rest/v1/tutoriales` del origen configurado, con proyección fija, filtro `estado=eq.publicado` y orden por fecha, o bien detalle por ID con los pasos ordenados. El cliente usa una clave publicable, omite credenciales y el SW reconstruye la consulta pública. Las claves guardadas carecen de cabeceras de autenticación. Un error HTTP se comunica a la vista. Solo un fallo de red permite usar una copia.

Se conservan el listado público y el texto de un detalle público visitado, con fecha. Las capturas, sus direcciones, enlaces de página y metadatos del DOM se excluyen de la copia persistente. **El perfil, los borradores del servidor, el historial y la bandeja requieren conexión.** Esta decisión limita la lectura privada que se mostraba en el Taller 13 y evita identificar a una persona por un token decodificado offline. La escritura continúa dependiendo de confirmación del servidor. Los borradores locales del formulario se vinculan al usuario en la pestaña y se limpian al cerrar o cambiar la sesión. El SDK comunica los cambios de cuenta entre pestañas. Las cachés antiguas de TutorHub se purgan al activar la versión nueva.

### Aplicación y recuperación en la fase 2.3

| Archivo | Finalidad |
|---|---|
| [respaldo_catalogo.json](respaldo_catalogo.json) | Captura remota sin filas de negocio de columnas, identidades, valores predeterminados, restricciones, políticas, permisos, triggers y firmas existentes. |
| [comprobacion_previa.sql](comprobacion_previa.sql) | Transacción de solo lectura. Verifica las huellas del catálogo y los permisos del operador. |
| [migracion_fase2_rls_y_rpc.sql](migracion_fase2_rls_y_rpc.sql) | Único SQL de instalación para la base existente. Ejecuta la previa bajo bloqueo, instala y comprueba los permisos antes del commit. |
| [comprobacion_posterior.sql](comprobacion_posterior.sql) | Comprueba RLS, privilegios efectivos de tabla y columna y propietario y ejecución de las cinco RPC. |
| [reversion_fase2.sql](reversion_fase2.sql) | Restituye el DDL y los permisos de la captura. Comprueba las huellas originales antes de confirmar. |
| [esquema.sql](esquema.sql) | Esquema propuesto completo para una base Supabase vacía. El proyecto real permanece en el esquema del Taller 10 hasta la aplicación. |

1. Seleccionar el proyecto indicado y una ventana breve con las escrituras detenidas. Usar el operador `postgres` y conservar la versión desplegada de la aplicación. En el SQL Editor ejecutar primero todo el archivo de comprobación previa. Ante diferencias, guardar un respaldo nuevo y revisar el DDL y la reversión antes de continuar.
2. Conservar fuera de Git una copia contemporánea del esquema. En un cliente PostgreSQL con un servicio de conexión previamente configurado como `tutorhub_admin`, el comando es `pg_dump --dbname=service=tutorhub_admin --schema-only --schema=public --file=tutorhub_public_previo.sql`. Mantener el propietario y los ACL. Registrar los conteos de las cinco tablas.
3. Ejecutar el archivo de migración completo en una sola ejecución del SQL Editor o con `psql -X -v ON_ERROR_STOP=1 --dbname=service=tutorhub_admin -f docs/hito3/migracion_fase2_rls_y_rpc.sql`. El tiempo máximo de espera por bloqueo es cinco segundos. Si falla antes del commit, la transacción revierte los cambios. Identificar la causa antes del reintento.
4. Ejecutar la comprobación posterior, comparar conteos y comprobar que PostgREST reconoce las cinco firmas. Publicar el cliente compatible en la misma ventana. Abrir sesiones reales separadas de Creador y Revisor. Usar una entrega nueva identificada para la prueba. Guardar pasos, intercambiarlos, enviar, devolver con observaciones, corregir, reenviar y aprobar. Confirmar autoría, historial, publicación, restricciones por rol y lectura pública sin sesión.
5. Si se necesita revertir esta versión, detener las escrituras, comprobar que no haya DDL posterior ajeno a esta entrega y conservar una copia del estado actual. Ejecutar el archivo completo `reversion_fase2.sql`, seguido de `comprobacion_previa.sql`. Restablecer el cliente correspondiente al esquema anterior. La reversión restaura permisos y definiciones. Los registros de negocio, incluidos los creados desde la migración, se conservan. Si las huellas difieren o existen dependencias nuevas, revisar el respaldo antes de intervenir.

### Ejecuciones y límites de la evidencia

| Comprobación del 30 de noviembre | Entorno y resultado |
|---|---|
| TypeScript/Svelte y build Vite | `npm run check` y `npm run build` completados. Cero errores y cero advertencias del comprobador. |
| Pruebas puras | `node --test tests/fase22/unidad.test.mjs`. Tres grupos aprobados. Incluyen la matriz de transiciones y el tipo real de las coordenadas del formulario. |
| Esquema y permisos efectivos | Catálogo remoto 17.11 en solo lectura. Seis grupos de huellas coincidentes. Comprobaciones previa y posterior aprobadas en PostgreSQL 18.3 local. |
| RPC con filas de prueba | [postgres.py](../../tests/fase22/postgres.py). Creación, edición, intercambio, borrado, envío, devolución, reenvío, aprobación, aislamiento del historial y rechazo de datos inválidos o de otra cuenta. |
| Concurrencia y atomicidad | Bloqueos observados con `pg_blocking_pids` en conexiones distintas. Envío/borrado en ambos órdenes, edición/intercambio, dictamen obsoleto tras el reenvío y doble dictamen. Tras un error provocado entre escrituras, se conservaron el estado y el número de revisiones anteriores. |
| Reversión y reaplicación | La comprobación previa volvió a pasar tras la reversión. Las cinco tablas sintéticas conservaron la misma huella antes, después de revertir y después de reaplicar. La comprobación posterior volvió a pasar. |
| Seis vistas y caché | [navegador.py](../../tests/fase22/navegador.py), Chromium 156.0.8078.4 real con API local controlada. Formularios, llamadas de guardar/enviar/dictaminar, historial con 403, cuenta anterior con respuesta pendiente, dos pestañas, logout y cambio de cuenta. Listado y detalle público offline con fecha. Un detalle sin copia muestra error. |
| Accesibilidad automática | axe-core 4.14.0 en las seis vistas con datos controlados. Cero infracciones de las reglas A/AA ejecutadas. Reflujo a 390, 640 y 1280 px y foco ante errores. Los informes Lighthouse históricos `antes_*` y `despues_*` conservan su metodología original. |
| Servicio remoto | GET público real de listado y detalle con pasos, ambos HTTP 200. Catálogos y conteos en solo lectura. Quedan pendientes la migración, las escrituras reales de ambos roles y la concurrencia vía PostgREST real. |
| Validación humana | Pendientes el recorrido completo por teclado físico y el lector de pantalla. La auditoría local del Revisor y las puntuaciones históricas de Lighthouse no acreditan el cumplimiento global de la rúbrica. |

Para repetir las pruebas SQL, usar un clúster PostgreSQL desechable en loopback con una base vacía llamada `tutorhub_22_pruebas`. Configurar `PGHOST=127.0.0.1`, `PGPORT`, `PGDATABASE`, `PGUSER=postgres` y la autenticación del cliente fuera del repositorio. Desde la raíz, ejecutar en orden `psql -X -v ON_ERROR_STOP=1 -f tests/fase22/base_local.sql`, `psql -X -v ON_ERROR_STOP=1 -f docs/hito3/esquema.sql` y `python tests/fase22/postgres.py` con psycopg2. Para verificar la recuperación sobre esas filas, ejecutar `psql -X -f tests/fase22/reversion.sql`. Para el navegador, usar Python con Playwright y Chromium y ejecutar `python tests/fase22/navegador.py`. `CHROMIUM_EXE` selecciona un navegador ya instalado y `AXE_JS` debe apuntar a `axe.min.js` para repetir la parte de axe. La prueba genera una build temporal dirigida a loopback.

La migración está preparada para una aplicación controlada sobre el catálogo comprobado. Antes del cierre académico quedan las pruebas reales, el recorrido asistivo y el resto de criterios de fases posteriores. La documentación de aislamiento y el modelo de privilegios se contrastaron con [PostgreSQL](https://www.postgresql.org/docs/17/transaction-iso.html) y [Supabase](https://supabase.com/docs/guides/api/securing-your-api).
