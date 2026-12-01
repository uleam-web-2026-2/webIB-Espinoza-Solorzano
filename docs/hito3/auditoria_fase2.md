# Auditoría técnica, funcional y de seguridad — Hito 3 (Fase 2 y Fase 2.1)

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
