# Hito 3 — Hoja del hito: TutorHub

**Pareja:** Carlos Enrique Espinoza Ponce · Roberth Mauricio Solorzano Garcia  
**Paralelo:** Aplicaciones Web I (TI, paralelo B)  
**Producto:** TutorHub · **Repositorio:** `uleam-web-2026-2/webIB-Espinoza-Solorzano`

---

## 1. Direcciones y acceso

- **Dirección del producto:** `https://webib-espinoza-solorzano.onrender.com/`
- **Dirección del módulo de pago:** `https://tutorhub-modulo-pago.onrender.com/` (script del componente: `https://tutorhub-modulo-pago.onrender.com/modulo-pago.js`)
- **Ruta del registro:** `#/registro`
- **Ruta del aviso de privacidad:** `#/privacidad`
- **Usuarios de ejemplo por rol (cuentas de prueba sin contraseñas en el repositorio):**
  - **Creador:** `creador.demo@tutorhub.example`
  - **Revisor:** `revisor.demo@tutorhub.example`
- **Registro de prueba:** tutorial con identificador `10` («Configuración de Git y control de versiones en VS Code»).
- **Rol que no puede cambiarle el estado por API directa:** `Creador` (no puede pasar a `publicado`, ni devolver desde `en_revision`, ni modificar un tutorial una vez enviado a revisión; solo el `Revisor` puede dictaminar mediante la función `registrar_revision_tutorial`).
- **Palabras de «Datos creíbles» legítimas en el negocio:** `prueba` (usada en el título obligatorio `Pago de prueba` del módulo de pago simulado y en los encabezados de las tarjetas ficticias de demostración).

---

## 2. Vista × consulta

| Vista | Qué pide | A qué tabla | Con qué filtro u orden | Ruta | Mensaje de carga | Mensaje de «no hay datos» | Mensaje de error | ¿Funciona ya? |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Mis tutoriales** (Biblioteca) | Leer y enviar borrador a revisión | `tutoriales`, `categorias` (y RPC `enviar_tutorial_revision`) | `tutoriales?select=*,categorias(nombre)&order=fecha_creacion.desc` | `#/` | `Cargando tutoriales disponibles...` | `Todavía no hay tutoriales publicados.` / `Ningún tutorial coincide con la búsqueda y el filtro seleccionados.` | `No se pudieron cargar los tutoriales.` | **Sí** |
| **Detalle del tutorial** | Leer tutorial, pasos e historial autorizado | `tutoriales`, `pasos_tutorial`, `revisiones` | `pasos_tutorial?tutorial_id=eq.ID&order=orden.asc` y `revisiones?tutorial_id=eq.ID&order=fecha_revision.desc` | `#/tutoriales/:id` | `Cargando información y pasos del tutorial...` | `Este tutorial todavía no tiene pasos registrados.` | `No se pudo cargar el detalle del tutorial.` | **Sí** |
| **Nuevo tutorial** | Leer categorías y crear borrador inicial | `categorias`, `usuarios`, `tutoriales` | `categorias?order=nombre.asc`; `POST /rest/v1/tutoriales` con `estado = 'borrador'` | `#/nuevo` | `Cargando categorías disponibles...` | `No hay categorías configuradas en este momento. Intente recargar más tarde.` | `No se pudieron cargar las categorías.` / `No se pudo guardar el tutorial. Inténtelo nuevamente.` | **Sí** |
| **Editor de tutorial** | Leer, editar borrador, gestionar pasos y enviar a revisión | `tutoriales`, `categorias`, `pasos_tutorial`, `revisiones` (y RPC `guardar_paso_tutorial`, `eliminar_paso_tutorial`, `intercambiar_orden_pasos`, `enviar_tutorial_revision`) | `tutoriales?id=eq.ID`; `pasos_tutorial?tutorial_id=eq.ID&order=orden.asc` | `#/tutoriales/:id/editar` | `Comprobando permisos y cargando el borrador del tutorial...` | `El tutorial solicitado no existe o no pertenece a su cuenta.` | `No se pudo cargar el editor del tutorial. Inténtelo nuevamente.` | **Sí** |
| **Bandeja de revisión** | Leer tutoriales pendientes de evaluación | `tutoriales`, `categorias` | `tutoriales?select=*,categorias(nombre)&estado=eq.en_revision&order=fecha_actualizacion.desc.nullslast,fecha_creacion.desc` | `#/revisiones` | `Cargando tutoriales enviados a revisión...` | `No hay tutoriales pendientes en estado «En revisión» en este momento.` | `No se pudo cargar la bandeja de revisión. Inténtelo nuevamente.` | **Sí** |
| **Revisión del tutorial** | Leer entrega e historial y registrar dictamen atómico | `tutoriales`, `pasos_tutorial`, `revisiones` (y RPC `registrar_revision_tutorial`) | `tutoriales?id=eq.ID`; `pasos_tutorial?tutorial_id=eq.ID&order=orden.asc`; `revisiones?tutorial_id=eq.ID&order=fecha_revision.desc` | `#/revisiones/:id` | `Cargando tutorial, pasos e historial para revisión...` | `El tutorial solicitado no existe o ya no está disponible.` | `No se pudo cargar el tutorial para su revisión.` | **Sí** |

---

## 3. Matriz rol × tabla × operación

| Tabla y operación | Sin sesión | Creador | Revisor | ¿Política escrita? |
| --- | --- | --- | --- | --- |
| `categorias` · leer | Sí | Sí | Sí | **Sí:** `categorias_consultar` |
| `tutoriales` · leer publicados | Sí | Sí | Sí | **Sí:** `tutoriales_publicados` |
| `tutoriales` · leer en gestión | No | Solo los suyos | Todos | **Sí:** `tutoriales_gestion` |
| `pasos_tutorial` · leer | Solo publicados | De tutoriales autorizados | De tutoriales autorizados | **Sí:** `pasos_consultar` |
| `usuarios` · consultar perfil | No | Solo el suyo | Solo el suyo | **Sí:** `usuarios_perfil_propio` |
| `usuarios` · aprovisionar registro | No (automático al confirmar Auth) | Rol asignado en BD (`Creador`) | No aplica | **Sí:** trigger `trg_aprovisionar_perfil_registro` |
| `tutoriales` · crear | No | Sí, propio y en `borrador` | No | **Sí:** `tutoriales_crear` |
| `tutoriales` · editar campos en borrador | No | Solo sus borradores | No | **Sí:** `tutoriales_actualizar` (solo `titulo`, `descripcion`, `formato`, `categoria_id`) |
| `pasos_tutorial` · crear/editar/reordenar/eliminar | No | Solo en sus borradores | No | **Sí:** RPC `guardar_paso_tutorial`, `eliminar_paso_tutorial`, `intercambiar_orden_pasos` + trigger `trg_proteger_edicion_pasos_borrador` |
| `tutoriales` · enviar a revisión | No | Solo sus borradores con ≥ 1 paso | No | **Sí:** RPC `enviar_tutorial_revision` |
| `tutoriales` · aprobar/devolver | No | No | Sí (excepto autoría propia) | **Sí:** RPC `registrar_revision_tutorial` |
| `revisiones` · leer | No | Solo de sus tutoriales | Todas | **Sí:** `revisiones_consultar` |
| `revisiones` · crear | No | No | Sí (atómico al dictaminar) | **Sí:** RPC `registrar_revision_tutorial` (escritura directa revocada) |
| `eventos_embudo` · leer/registrar llegada y pago | No | Solo su registro | Todos | **Sí:** `eventos_embudo_consultar`, `eventos_embudo_crear`, `eventos_embudo_actualizar_operacion` |
| `paquetes_practica` · leer catálogo | Sí (en publicados) | Sí | Sí | **Sí:** `paquetes_practica_consultar` |
| `pedidos_paquete` · preparar, pagar y descargar | No | Solo su pedido propio | Solo su pedido propio | **Sí:** `pedidos_paquete_consultar_propio` + RPC `preparar_pedido_paquete`, `registrar_pago_paquete`, `autorizar_descarga_paquete` |

---

## 4. La operación sin señal

- **La operación:** guardar cambios de un borrador de tutorial (`tutoriales`) y de sus pasos (`pasos_tutorial`) desde el Editor de tutorial cuando no hay conexión, dejando el registro en cola local con la marca visible «pendiente» en texto hasta que vuelva la red.
- **Por qué esa:** gran parte de los estudiantes ecuatorianos redacta o corrige guías desde laboratorios universitarios congestionados o usando paquetes de datos móviles intermitentes en traslados; no pueden perder lo escrito ni esperar a volver a tener cobertura estable para conservar su avance en la plataforma.
- **Por qué el pago no:** el pago representa una transacción verificable que debe autorizarse en línea en tiempo real contra la pasarela y confirmar el cambio de estado de pago en el servidor; validar tarjetas o emitir comprobantes de pago sin conexión permitiría aprobar operaciones falsas o duplicadas.
- **La regla del conflicto:** al reconectar, Supabase compara la `fecha_actualizacion` del borrador local con la del servidor dentro de la misma transacción que guarda los cambios. Si el tutorial cambió o ya salió de Borrador, se muestra **Conflicto** y la edición queda en el dispositivo. El autor puede revisar su texto y elegir **Cargar versión del servidor** para descartar la copia local.
- **Preparación de la prueba:** abrir primero el borrador en línea desde el editor. La sincronización en el despliegue requiere aplicar [`migracion_editor_offline.sql`](hito3/migracion_editor_offline.sql) en Supabase.

---

## 5. El contrato del módulo de pago

**Atributos**

| Nombre | Tipo | Ejemplo | Qué es |
| --- | --- | --- | --- |
| `monto` | número, en dólares | `10.00` | Costo base del paquete de práctica antes de aplicar descuento por cupón. |
| `pedido` | texto | `pedido-1` | Identificador del pedido propio del usuario en `pedidos_paquete`. |
| `cupon` | texto | `BIENVENIDA10` | Código del cupón promocional aplicado; vacío si no tiene. |

**Eventos**

| Nombre | Qué datos lleva (`detail`) | Cuándo sale |
| --- | --- | --- |
| `pago-completado` | `{ pedido, monto, cupon, referencia }` | Cuando la pasarela simulada aprueba el pago (tarjeta `4242 4242 4242 4242`). |
| `pago-rechazado` | `{ pedido, motivo }` | Cuando la pasarela simulada rechaza el pago (tarjeta `4000 0000 0000 0002`). |

- **Framework del módulo:** Lit 3 (en `modulo-pago/`, independiente de Svelte).
- **El registro que se paga y su estado:** en `pedidos_paquete` (propio por usuario y paquete), de `pendiente` a `pagado` desde el detalle del tutorial (manteniendo el tutorial gratuito y `publicado` para todos).

---

## 6. El asistente con IA

- **Qué hace:** en la vista `Nuevo tutorial` (`src/Formulario.svelte`), permite al Creador describir la guía por texto libre, foto o audio y propone automáticamente al menos `titulo`, `categoria`, `formato` y `descripcion` para que el autor los revise y confirme manualmente antes de guardar el borrador en Supabase.
- **Proveedor que usa:** Google Gemini (modelo Flash en nivel gratuito), invocado exclusivamente desde el servidor sin exponer claves en el navegador.
- **Función de Supabase que lo llama:** Edge Function `asistente` (`supabase/functions/asistente/index.ts`, pendiente de implementación y despliegue en Fase 6).

---

## 7. El embudo

- **Fecha de la publicación en red social:** *Pendiente de publicación*.
- **Analítica web de un tercero:** Cloudflare Web Analytics (sin cookies).

| Etapa del embudo | Tabla `eventos_embudo` (Supabase) | Cloudflare Web Analytics | Estadísticas de la red social |
| --- | --- | --- | --- |
| Llegaron por el enlace (`?ref=...`) | Pendiente | Pendiente (visitas desde origen) | Pendiente (clics en el enlace) |
| Se registraron (con correo confirmado) | Pendiente | — | — |
| Completaron operación con cupón | Pendiente | — | — |

---

## 8. Recuadro de cumplimiento

- ☑ Publicado con HTTPS
- ☑ Todas las vistas y todas las políticas
- ☐ Cinco pruebas con sus cambios
- ☐ Embudo medido con analítica de un tercero
- ☐ Operación sin señal con su conflicto
- ☑ Módulo de pago cargado desde su dirección (pendiente publicar integración en Render)
- ☑ Instalable
- ☐ Asistente con IA, sin claves en el navegador
- ☑ Teclado y lector de pantalla
- ☑ Auditoría antes y después
