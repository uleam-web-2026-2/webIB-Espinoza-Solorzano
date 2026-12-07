# Hito 3 — Hoja del hito: TutorHub

**Pareja:** Carlos Enrique Espinoza Ponce · Roberth Mauricio Solorzano Garcia  
**Paralelo:** Aplicaciones Web I (TI, paralelo B)  
**Producto:** TutorHub · **Repositorio:** `uleam-web-2026-2/webIB-Espinoza-Solorzano`

---

## 1. Direcciones y acceso

- **Dirección del producto:** `https://tutorhub-xejn.onrender.com/`
- **Dirección del módulo de pago:** `https://tutorhub-modulo-pago.onrender.com/` (página independiente que carga `<modulo-pago>`).
- **Ruta del registro:** `#/registro`
- **Ruta del aviso de privacidad:** `#/privacidad`
- **Usuarios de ejemplo por rol (cuentas exclusivas de demostración):**
  - **Creador:** correo `creador.demo@tutorhub.example`, clave `juanito2323`.
  - **Revisor:** correo `revisor.demo@tutorhub.example`, clave `revisor23134`.
- **Registro de prueba:** tutorial con identificador `10` («Configuración de Git y control de versiones en VS Code»).
- **Rol que no puede cambiarle el estado por API directa:** `Creador` (no puede pasar a `publicado`, ni devolver desde `en_revision`, ni modificar un tutorial una vez enviado a revisión; solo el `Revisor` puede dictaminar mediante la función `registrar_revision_tutorial`).
- **Palabras de «Datos creíbles» legítimas en el negocio:** `prueba` (usada en el título obligatorio `Pago de prueba` del módulo de pago simulado y en los encabezados de las tarjetas ficticias de demostración).

---

## 2. Vista × consulta

| Vista | Qué pide | A qué tabla | Con qué filtro u orden | Ruta | Mensaje de carga | Mensaje de «no hay datos» | Mensaje de error | ¿Funciona ya? |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Inicio** | Mostrar el último tutorial publicado, categorías y publicaciones recientes | `tutoriales`, `categorias` | Solo publicados. Orden por `fecha_actualizacion` descendente, con `fecha_creacion` como alternativa | `#/inicio` | `Cargando tutoriales…` | `Todavía no hay tutoriales publicados.` | `No se pudieron cargar los tutoriales.` | **Sí** |
| **Mis tutoriales** (Biblioteca) | Leer y enviar borrador a revisión | `tutoriales`, `categorias`, `usuarios` (y RPC `enviar_tutorial_revision`) | `order=fecha_creacion.desc`; visitante `estado=eq.publicado`; Revisor `estado=in.(en_revision,publicado)` | `#/` | `Cargando tutoriales disponibles...` | `Todavía no hay tutoriales disponibles. Cree su primer borrador en Nuevo tutorial.` / `Ningún tutorial coincide con la búsqueda y el filtro seleccionados.` | `No se pudieron cargar los tutoriales.` | **Sí** |
| **Detalle del tutorial** | Leer tutorial, pasos e historial autorizado | `tutoriales`, `pasos_tutorial`, `revisiones` | Tutorial `id=eq.10`; pasos `tutorial_id=eq.10&order=orden.asc`; historial `tutorial_id=eq.10&order=fecha_revision.desc` | `#/tutoriales/10` | `Cargando información y pasos del tutorial...` | `El tutorial solicitado no existe o su cuenta no tiene permiso para consultarlo.` / `Este tutorial todavía no tiene pasos registrados.` | `No se pudo cargar el detalle del tutorial. Inténtelo nuevamente.` | **Sí** |
| **Nuevo tutorial** | Leer categorías y crear borrador inicial | `categorias`, `usuarios`, `tutoriales` | `categorias?order=nombre.asc`; `POST /rest/v1/tutoriales`; la base asigna `borrador` al insertar | `#/nuevo` | `Cargando categorías disponibles...` | `No hay categorías configuradas en este momento. Intente recargar más tarde.` | `No se pudieron cargar las categorías.` / `No se pudo guardar el tutorial. Inténtelo nuevamente.` | **Sí** |
| **Editor de tutorial** | Leer, editar borrador, gestionar pasos y enviar a revisión | `tutoriales`, `categorias`, `pasos_tutorial`, `revisiones` (y RPC `guardar_paso_tutorial`, `eliminar_paso_tutorial`, `intercambiar_orden_pasos`, `enviar_tutorial_revision`) | Tutorial `id=eq.19`; pasos `tutorial_id=eq.19&order=orden.asc` | `#/tutoriales/19/editar` (Creador demo) | `Comprobando permisos y cargando el borrador del tutorial...` | `El tutorial solicitado no existe o no pertenece a su cuenta.` | `No se pudo cargar el editor del tutorial. Inténtelo nuevamente.` | **Sí** |
| **Bandeja de revisión** | Leer tutoriales pendientes de evaluación | `tutoriales`, `categorias`, `usuarios` | `estado=eq.en_revision&order=fecha_creacion.desc` | `#/revisiones` (Revisor demo) | `Cargando tutoriales enviados a revisión…` | `No hay tutoriales pendientes de revisión` | `No se pudo cargar la bandeja de revisión. Inténtelo nuevamente.` | **Sí** |
| **Revisión del tutorial** | Leer entrega e historial y registrar dictamen atómico | `tutoriales`, `pasos_tutorial`, `revisiones` (y RPC `registrar_revision_tutorial`) | Tutorial `id=eq.8`; pasos `tutorial_id=eq.8&order=orden.asc`; historial `tutorial_id=eq.8&order=fecha_revision.desc` | `#/revisiones/8` (Revisor demo) | `Cargando tutorial, pasos e historial para revisión...` | `El tutorial solicitado no existe o ya no está disponible.` | `No se pudo cargar el tutorial para su revisión.` | **Sí** |
| **Acceso** | Iniciar sesión por correo y contraseña | Supabase Auth | `signInWithPassword` | `#/acceso` | `Comprobando sesión activa…` | No aplica a este formulario | `No se pudo iniciar sesión.` | **Sí** |
| **Registro** | Crear una cuenta y enviar confirmación por correo | Supabase Auth; `usuarios` al aprovisionar el perfil | `signUp`; asignación del rol Creador desde la base de datos | `#/registro` | `Creando cuenta...` | No aplica a este formulario | `No se pudo completar el registro.` | **Sí** |
| **Aviso de privacidad** | Mostrar el aviso de tratamiento de datos | Contenido de la aplicación | Vista informativa sin consulta | `#/privacidad` | No aplica | No aplica | No aplica | **Sí** |

---

## 3. Matriz rol × tabla × operación

| Tabla y operación | Sin sesión | Creador | Revisor | ¿Política escrita? |
| --- | --- | --- | --- | --- |
| `categorias` · leer | Sí | Sí | Sí | **Sí:** `categorias_consultar` |
| `tutoriales` · leer publicados | Sí | Sí | Sí | **Sí:** `tutoriales_publicados` |
| `tutoriales` · leer en gestión | No | Solo los suyos | Todos | **Sí:** `tutoriales_gestion` |
| `pasos_tutorial` · leer | Solo publicados | De tutoriales autorizados | De tutoriales autorizados | **Sí:** `pasos_consultar` |
| `usuarios` · consultar perfil | No | Solo el suyo | Solo el suyo | **Sí:** `usuarios_perfil_propio` |
| `usuarios` · aprovisionar registro | Sin escritura directa | Rol asignado por la base (`Creador`) | No aplica | **Sí:** trigger `trg_aprovisionar_perfil_registro` en la [migración de registro](hito3/migracion_fase4_registro.sql) |
| `tutoriales` · crear | No | Sí, propio y en `borrador` | No | **Sí:** `tutoriales_crear` |
| `tutoriales` · editar campos en borrador | No | Solo sus borradores | No | **Sí:** `tutoriales_editar` (solo `titulo`, `descripcion`, `formato`, `categoria_id`) |
| `pasos_tutorial` · crear/editar/reordenar/eliminar | No | Solo en sus borradores | No | **Sí:** RPC `guardar_paso_tutorial`, `eliminar_paso_tutorial`, `intercambiar_orden_pasos` + trigger `trg_proteger_edicion_pasos_borrador` |
| `tutoriales` · enviar a revisión | No | Solo sus borradores con ≥ 1 paso | No | **Sí:** RPC `enviar_tutorial_revision` |
| `tutoriales` · aprobar/devolver | No | No | Sí (excepto autoría propia) | **Sí:** RPC `registrar_revision_tutorial` |
| `tutoriales` · dar de baja un publicado | No | No | Sí, con motivo y excepto autoría propia | **Sí:** la [RPC `registrar_baja_tutorial`](../supabase/migrations/20261206030338_registrar_baja_tutorial.sql) registra «Retirado» y vuelve a Borrador en la misma transacción |
| `revisiones` · leer | No | Solo de sus tutoriales | Todas | **Sí:** `revisiones_consultar` |
| `revisiones` · crear | No | No | Sí, al dictaminar o dar de baja | **Sí:** RPC `registrar_revision_tutorial` y `registrar_baja_tutorial` (escritura directa revocada) |
| `eventos_embudo` · leer/registrar llegada y pago | No | Lee y registra su llegada | Lee todos y registra su propia llegada | **Sí:** `eventos_embudo_consultar` y `eventos_embudo_crear`. El pago actualiza el evento mediante la RPC `registrar_pago_paquete` |
| `paquetes_practica` · leer catálogo | Sí (en publicados) | Sí | Sí | **Sí:** `paquetes_practica_consultar` |
| `pedidos_paquete` · preparar, pagar y descargar | No | Solo su pedido propio | Solo su pedido propio | **Sí:** `pedidos_paquete_consultar_propio` + RPC `preparar_pedido_paquete`, `registrar_pago_paquete`, `autorizar_descarga_paquete` |

---

## 4. La operación sin señal

- **La operación:** guardar cambios de un borrador de tutorial (`tutoriales`) y de sus pasos (`pasos_tutorial`) desde el Editor de tutorial cuando no hay conexión, dejando el registro en cola local con la marca visible «pendiente» en texto hasta que vuelva la red.
- **Por qué esa:** gran parte de los estudiantes ecuatorianos redacta o corrige guías desde laboratorios universitarios congestionados o usando paquetes de datos móviles intermitentes en traslados; no pueden perder lo escrito ni esperar a volver a tener cobertura estable para conservar su avance en la plataforma.
- **Por qué el pago no:** el pago representa una transacción verificable que debe autorizarse en línea en tiempo real contra la pasarela y confirmar el cambio de estado de pago en el servidor; validar tarjetas o emitir comprobantes de pago sin conexión permitiría aprobar operaciones falsas o duplicadas.
- **La regla del conflicto:** al reconectar, `sincronizar_borrador_offline` compara la `fecha_actualizacion` del borrador local con la del servidor dentro de la misma transacción que guarda los cambios. Si el tutorial cambió o ya salió de Borrador, se muestra **Conflicto** y la edición queda en el dispositivo. El autor puede revisar su texto y elegir **Cargar versión del servidor** para descartar la copia local. La función está en [`migracion_editor_offline.sql`](hito3/migracion_editor_offline.sql).
- **Preparación de la prueba:** iniciar sesión como Creador demo y abrir `#/tutoriales/19/editar` en línea antes de cortar la conexión.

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

- **Qué hace:** en `#/nuevo`, el Creador describe la guía en texto libre. El asistente propone título y descripción. La persona decide si los aplica al formulario y después guarda el borrador manualmente.
- **Proveedor que usa:** Google Gemini (modelo Flash en nivel gratuito), invocado exclusivamente desde el servidor sin exponer claves en el navegador.
- **Función de Supabase que lo llama:** Edge Function `asistente-tutorial` ([código](../supabase/functions/asistente-tutorial/index.ts)). El navegador llama a esa función y Gemini recibe la solicitud desde el servidor. Si el asistente falla, el formulario se puede completar y guardar manualmente.

---

## 7. El embudo

- **Publicación en red social:** historia de Instagram del 06/12/2026 a las 20:30 aprox. (Ecuador). El [registro de campaña](hito3/red_social/README.md) incluye el enlace de la historia y los horarios de corte de cada fuente.
- **Enlace de campaña:** `https://tutorhub-xejn.onrender.com/?ref=instagram`, confirmado por el autor de la historia.
- **Analítica web de un tercero:** Cloudflare Web Analytics (sin cookies).

| Etapa del embudo | Tabla `eventos_embudo` (Supabase) | Cloudflare Web Analytics | Estadísticas de la red social |
| --- | --- | --- | --- |
| Llegaron por el enlace (`?ref=...`) | — | Del 06/12/2026, 20:30–22:48 (Ecuador), el dominio del sticker registró 42 visitas y 144 páginas vistas, con bots excluidos. 7 visitas tenían referente `l.instagram.com` | [Instagram Insights](hito3/red_social/instagram_toques.png) mostró 50 espectadores y 6 clics en el enlace a las 23:05 (Ecuador) |
| Se registraron (con correo confirmado) | [0 atribuidos a Instagram](hito3/red_social/supabase_embudo.md) al corte de las 22:48 | — | — |
| Completaron operación con cupón | 0 atribuidas a Instagram al corte de las 22:48 | — | — |

---

## 8. Recuadro de cumplimiento

- ☑ Publicado con HTTPS
- ☑ Todas las vistas y todas las políticas
- ☑ Cinco pruebas con sus cambios ([resultados y capturas](hito3/pruebas/resultados.md))
- ☑ Embudo medido con analítica de un tercero
- ☑ Operación sin señal con su conflicto (recarga, sincronización y conflicto verificados en pruebas de navegador con datos simulados)
- ☑ Módulo de pago cargado desde su dirección
- ☑ Instalable
- ☑ Asistente con IA, sin claves en el navegador (propuesta de texto comprobada en el sitio publicado)
- ☐ Teclado y lector de pantalla (falta completar el ensayo con lector de pantalla)
- ☑ Auditoría antes y después
