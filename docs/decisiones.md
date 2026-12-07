# Decisiones de diseño — TutorHub

## Decisión 1 — La tabla en pantalla estrecha

Elegimos transformar cada fila de la tabla en un bloque individual y ocultar la cabecera cuando se abra en un celular.

Para el rol Creador de tutoriales, la consecuencia es que puede leer sus tutoriales hacia abajo cómodamente como si fueran tarjetas, sin tener que arrastrar la pantalla hacia los lados.

Lo que se pierde es que en el teléfono no se ven los nombres de las columnas arriba, así que los datos quedan sueltos y tocará etiquetarlos mejor más adelante.

## Decisión 2 — Columnas visibles en el listado

Elegimos mostrar solo Título, Categoría, Formato, Estado y Acción, dejando fuera la descripción larga, la fecha y el nombre del autor.

Para el rol Creador de tutoriales, la consecuencia es ver de un vistazo qué tutoriales tiene listos y cuáles le falta enviar a revisión, sin llenar la pantalla de texto innecesario.

Lo que se pierde es que el creador no puede leer los detalles completos del tutorial desde esta lista y debe abrirlo para ver toda su información.

## Decisión 3 — Persistencia del filtro de tutoriales

Elegimos guardar el filtro por estado en `localStorage` porque es una preferencia del usuario y no un dato del negocio. Así, la selección se mantiene después de recargar la página.

Si el valor guardado no corresponde a un estado válido, la aplicación utiliza automáticamente la opción "Todos".

La ventaja es que el filtro se conserva sin necesidad de configurar una base de datos. Lo que se pierde frente a guardarlo en la URL es que no podemos compartir directamente un enlace con el filtro seleccionado.

### Pruebas realizadas

- El filtro "Borrador" permanece seleccionado después de recargar.
- Un valor inventado en `localStorage` hace que se seleccione "Todos".
- Cuando ningún tutorial coincide con el filtro, aparece un mensaje informativo.

### Evidencias

- `docs/taller10/capturas/fase3_filtro_persistente.png`
- `docs/taller10/capturas/fase3_filtro_invalido.png`
- `docs/taller10/capturas/fase3_sin_coincidencias.png`

## Decisión 4 — Persistencia del borrador del formulario

Para evitar que una persona pierda lo que está escribiendo al recargar TutorHub, decidimos guardar temporalmente el borrador del formulario en `sessionStorage`.

El borrador contiene únicamente los campos necesarios para crear un tutorial:

- Título.
- Categoría.
- Formato.
- Descripción.

La información se almacena como JSON mediante la clave `tutorhub.borrador` y se recupera al volver a cargar la aplicación.

Elegimos `sessionStorage` en lugar de `localStorage` porque el borrador corresponde al trabajo temporal realizado en una pestaña concreta. No necesitamos conservarlo indefinidamente ni compartirlo entre todas las pestañas.

También decidimos que el borrador solo debe eliminarse cuando Supabase confirme la creación del tutorial. Si la petición falla o el servidor rechaza la operación, los campos permanecen completos para que el usuario pueda corregir el problema e intentarlo nuevamente.

Esto evita que una respuesta de error provoque la pérdida innecesaria de información.

### Alternativas consideradas

**Alternativa 1: guardar el borrador únicamente en memoria.**

Se descartó porque los campos perderían su contenido al recargar la página.

**Alternativa 2: utilizar `localStorage`.**

Permitía conservar los datos incluso después de cerrar el navegador, pero no era necesario para este caso. Además, el borrador podría permanecer guardado más tiempo del deseado y estar disponible para otras pestañas del mismo origen.

**Solución elegida: `sessionStorage`.**

Se ajusta mejor al comportamiento esperado: conservar temporalmente lo escrito dentro de la misma pestaña y eliminarlo tras una creación exitosa.

### Pruebas realizadas

1. Se completaron los cuatro campos del formulario y se presionó F5. Todos los valores fueron recuperados correctamente.
2. Se abrió TutorHub en una pestaña nueva independiente y se comprobó que no apareciera el borrador anterior.
3. Se intentó crear un tutorial sin iniciar sesión. Supabase respondió HTTP 401, TutorHub mostró el error y los campos conservaron sus valores.
4. Se inició sesión con una cuenta Creador y se realizó una creación exitosa. Supabase respondió HTTP 201, los campos quedaron vacíos y la clave `tutorhub.borrador` desapareció de `sessionStorage`.

### Archivos relacionados

- `src/Formulario.svelte`

### Evidencias

- `docs/taller10/capturas/fase4_borrador_recuperado.png`
- `docs/taller10/capturas/fase4_borrador_error.png`
- `docs/taller10/capturas/fase4_borrador_eliminado.png`

---

## Semana 10 · dónde vive cada cosa

La principal decisión de esta semana consiste en distinguir los datos del negocio, los datos de sesión y las preferencias temporales de la interfaz.

No toda la información debe almacenarse en el mismo lugar. Elegimos cada mecanismo considerando quién necesita los datos, cuánto tiempo deben mantenerse y cuál es su fuente de verdad.

| Dato | Clase | Dónde vive | Por qué ahí | Qué arriesga |
| --- | --- | --- | --- | --- |
| Tutoriales y sus estados | Negocio | Supabase, tabla `tutoriales` | Son registros compartidos entre creadores y revisores. Sus cambios deben permanecer después de recargar y ser visibles para otros usuarios autorizados. | Si se modifica únicamente la copia del navegador, el cambio se pierde o puede quedar desactualizado respecto a la base de datos. |
| Token de autenticación | Sesión | Almacenamiento local gestionado por Supabase Auth (`localStorage`) | Permite recuperar la sesión tras recargar la página, sin solicitar las credenciales en cada actualización. | Un token alterado o vencido puede provocar errores de autenticación. Además, debe protegerse frente a accesos no autorizados al navegador. |
| Filtro por estado | Interfaz | `localStorage`, clave `tutorhub.filtro.estado` | Es una preferencia de visualización que conviene conservar al recargar. No modifica los tutoriales guardados en Supabase. | Puede quedar un valor antiguo o inválido, por lo que debe validarse y utilizar "Todos" como alternativa segura. |
| Borrador del formulario | Interfaz | `sessionStorage`, clave `tutorhub.borrador` | Es información temporal de una pestaña. Debe sobrevivir a una recarga, pero eliminarse cuando se crea correctamente el tutorial. | Puede perderse al finalizar la sesión de la pestaña. Si no se limpia después de crear, podría reaparecer un borrador ya enviado. |

### Criterio utilizado

La fuente de verdad de los tutoriales es **Supabase**. El listado que aparece en pantalla es una copia utilizada para mostrar los datos y permitir la interacción.

La sesión sirve para identificar al usuario autenticado y enviar las peticiones con su token. Las políticas RLS de Supabase son las que deben determinar si una operación está autorizada; ocultar un botón en la interfaz no sustituye esa validación.

El filtro y el borrador son datos propios de la experiencia de uso. Por eso no necesitan almacenarse como registros adicionales en las tablas del negocio.

Esta separación evita guardar información innecesaria en la base de datos y reduce el riesgo de confundir una preferencia local con un dato compartido.

---

### La copia vieja

#### Problema identificado

En TutorHub, dos revisores pueden consultar el mismo tutorial y mantener abierta una copia de su estado.

El problema aparece cuando uno de ellos modifica el tutorial mientras el otro continúa trabajando con información desactualizada.

Por ejemplo, ambos revisores consultan un tutorial cuyo estado inicial es `en_revision`.

El Revisor B lo aprueba y cambia su estado a `publicado`. Sin embargo, el Revisor A no ha recargado la página y todavía observa `en_revision`.

Si A intenta devolverlo a `borrador`, una actualización que solo compruebe el identificador podría sobrescribir el estado `publicado` confirmado anteriormente por B.

Esto sería incorrecto, porque la decisión de A estaría basada en una versión antigua del registro.

La máquina de estados valida las transiciones utilizando los datos que tiene la interfaz, pero esa copia puede haber quedado desactualizada. Por sí sola, no garantiza que el estado actual en Supabase siga siendo el mismo.

#### Alternativa 1 — Consultar el estado antes de cada actualización

Una posibilidad era realizar una petición `GET` inmediatamente antes de cada `PATCH`.

Primero se consultaría el estado actual del tutorial y, si coincide con el esperado, se enviaría la modificación.

**Ventaja:** permite detectar determinados cambios realizados por otros usuarios antes de intentar modificar el registro.

**Desventaja:** entre el `GET` y el `PATCH`, otra persona todavía podría modificar el tutorial.

Por tanto, consultar antes no elimina completamente el problema de concurrencia. También requiere una petición adicional.

Descartamos esta alternativa como solución principal porque la comprobación y la actualización deben depender de una misma condición aplicada directamente por la base de datos.

#### Alternativa 2 — Recargar periódicamente el listado

Otra posibilidad era actualizar automáticamente el listado cada cierto tiempo.

**Ventaja:** permite mostrar datos más recientes sin intervención del usuario.

**Desventaja:** no evita que una persona intente modificar un tutorial durante el intervalo entre dos recargas.

También introduce consultas adicionales y no garantiza que la información continúe vigente en el instante exacto de guardar.

La descartamos como mecanismo de protección contra modificaciones basadas en copias antiguas.

#### Alternativa 3 — PATCH condicionado al estado anterior

**Esta fue la solución elegida.**

Decidimos utilizar una actualización condicional mediante la API REST de Supabase/PostgREST.

La petición identifica el tutorial y exige que todavía tenga el estado observado originalmente por la persona que intenta modificarlo.

La condición utiliza dos filtros:

- `id=eq.<id>`: identifica el tutorial que se desea modificar.
- `estado=eq.<estadoActual>`: exige que su estado siga coincidiendo con la copia utilizada por la interfaz.

Por ejemplo, si un Revisor intenta devolver a borrador un tutorial que vio en revisión, la petición incluye:

```http
PATCH /rest/v1/tutoriales?id=eq.6&estado=eq.en_revision&select=*
```

El cuerpo enviado contiene:

```json
{
  "estado": "borrador"
}
```

También se utiliza la cabecera:

```http
Prefer: return=representation
```

Esta cabecera permite recibir las filas realmente modificadas.

La actualización solo puede afectar al tutorial cuando se cumplen las condiciones del filtro.

Si otro Revisor ya cambió el estado a `publicado`, el filtro `estado=eq.en_revision` deja de coincidir y Supabase no modifica la fila.

#### Interpretación de la respuesta

No consideramos suficiente comprobar únicamente `respuesta.ok`, porque una respuesta HTTP exitosa no necesariamente significa que se haya actualizado un registro.

Diferenciamos dos situaciones:

**Actualización confirmada**

Supabase responde HTTP 200 y devuelve una fila modificada. Entonces TutorHub actualiza su copia local con el estado confirmado por el servidor y muestra un mensaje de éxito.

**Actualización sin filas afectadas**

Supabase responde HTTP 200 con:

```json
[]
```

Esto significa que ninguna fila fue modificada. Puede ocurrir porque el estado ya cambió o porque las políticas de acceso impidieron actualizarla.

En este caso, TutorHub no informa que el cambio se haya guardado. Vuelve a consultar los tutoriales en Supabase y muestra un aviso para explicar lo ocurrido.

La respuesta vacía no permite distinguir por sí sola entre un conflicto de estado y una restricción de permisos. Por eso el mensaje contempla ambas posibilidades.

#### ¿Qué ocurre ahora en la pantalla de la persona A?

Cuando A intenta realizar un cambio utilizando información antigua:

1. TutorHub envía el `PATCH` condicionado al identificador y al estado anterior.
2. Supabase comprueba la condición sobre los datos actuales.
3. Si el estado ya no coincide, ninguna fila es modificada.
4. TutorHub interpreta la respuesta vacía como una operación no confirmada.
5. La aplicación vuelve a cargar los tutoriales desde Supabase.
6. A observa el estado actualizado y recibe un mensaje de advertencia.

De esta forma, la pantalla deja de depender de una copia antigua y vuelve a sincronizarse con la fuente de verdad.

Además, se conserva el manejo de permisos implementado durante la fase 1: una actualización sin filas afectadas no se presenta como un éxito.

#### Implementación en TutorHub

La protección se encuentra principalmente en:

- `src/tutoriales.ts`: construye la petición `PATCH` con los filtros por identificador y estado anterior, y devuelve el código HTTP junto con las filas modificadas.
- `src/App.svelte`: comprueba la respuesta, actualiza la copia local únicamente cuando Supabase confirma la modificación y vuelve a cargar los tutoriales cuando no se modifica ninguna fila.
- `src/estado.ts`: contiene las transiciones permitidas según el estado y el rol del usuario.

No se añadieron bibliotecas para resolver este problema. La actualización se realiza mediante `fetch` y la API REST de Supabase/PostgREST.

#### Prueba realizada con dos revisores

Se prepararon dos cuentas diferentes con rol `Revisor`, vinculadas con sus correspondientes perfiles de TutorHub:

- Revisor A: `pepetola@gmail.com`, utilizando Brave.
- Revisor B: `carawita@gmail.com`, utilizando Chrome.

Ambos consultaron el tutorial **«tutorial de prueba»**, identificado con el ID `6`, mientras se encontraba en estado `en_revision`.

**Procedimiento:**

1. El Revisor A dejó abierto el listado sin actualizarlo.
2. El Revisor B cambió el tutorial a `publicado`.
3. El Revisor A, que todavía veía `en_revision`, intentó devolver el tutorial a `borrador`.
4. En la pestaña Network de Brave se observó una petición `PATCH` con el filtro `estado=eq.en_revision`.
5. Supabase respondió HTTP 200 con un arreglo vacío `[]`.
6. TutorHub mostró el mensaje de advertencia y actualizó el listado.
7. En Supabase Table Editor se comprobó que el tutorial ID `6` continuaba en estado `publicado`.

**Resultado:** la modificación basada en información desactualizada no sobrescribió el estado confirmado por el segundo Revisor.

#### Evidencias

- `docs/taller10/capturas/caso5.png`: petición `PATCH`, respuesta vacía, mensaje de advertencia y listado actualizado en TutorHub.
- `docs/taller10/capturas/caso5_supabase.png`: comprobación del estado `publicado` del tutorial ID `6` en la tabla `tutoriales`.

#### Conclusión de la decisión

Elegimos el `PATCH` condicionado al estado anterior porque permite comprobar el estado esperado y realizar la actualización en una misma operación sobre la fuente de verdad.

Esta solución es más segura frente a modificaciones concurrentes que comprobar solamente los datos de la interfaz o realizar una consulta previa separada.

El principio aplicado es:

**Primero se confirma el cambio en Supabase y después se actualiza la copia mostrada por TutorHub.**

Si la actualización no afecta ninguna fila, la aplicación no supone que tuvo éxito: informa al usuario y recupera los datos vigentes.

Así evitamos que una copia desactualizada sobrescriba silenciosamente los cambios realizados por otro Revisor.


---

## Semana 13 · instalar y abrir sin señal

Decidimos hacer que TutorHub pueda instalarse y abrir sin conexión mediante un service worker propio, manteniendo a Supabase como fuente de verdad de los datos.

### D1 · Qué se guarda al instalar

Durante el evento `install` de `public/sw.js`, guardamos en la caché `tutorhub-v1` los recursos de nuestra lista `BASE`:

- `/`: página principal necesaria para abrir TutorHub.
- `/manifest.webmanifest`: contiene el nombre, los colores y la configuración de instalación de la aplicación.
- `/icono-192.png`: ícono de TutorHub de 192 × 192 píxeles.
- `/icono-512.png`: ícono de TutorHub de 512 × 512 píxeles.

Los archivos de `/assets/` no se escriben directamente en la lista porque Vite genera nombres con hash que cambian cuando se modifica su contenido. Por eso, `guardarBase()` lee el HTML almacenado y obtiene las rutas de estos archivos mediante una expresión regular.

Durante la instalación no guardamos los tutoriales, sus pasos, los perfiles de usuarios ni las categorías, porque son datos que se consultan posteriormente en Supabase y pueden cambiar. Tampoco almacenamos las respuestas de autenticación.

### D2 · Primero la caché o primero la red

| Petición | Estrategia | Por qué |
| --- | --- | --- |
| `/assets/…` | Primero la caché | Los archivos generados por Vite cambian de nombre cuando cambia su contenido, por lo que podemos reutilizar los archivos almacenados. |
| `/` (la página) | Primero la red | Permite obtener la versión actualizada de TutorHub y recuperar la copia cuando falla la conexión. |
| Lecturas de Supabase | Primero la red | Permite consultar los tutoriales, pasos y demás datos actualizados, utilizando las copias de `tutorhub-v1` cuando no hay conexión. |
| Escrituras | Directamente a la red | Las peticiones que no son GET no se almacenan en caché. Supabase debe confirmar los cambios antes de actualizar los datos mostrados en TutorHub. |

Excluimos las rutas de `/auth/v1/` de la caché para evitar utilizar respuestas antiguas de autenticación y validación de sesión.

Utilizamos `ignoreVary: true` para encontrar las respuestas almacenadas aunque existan diferencias en los encabezados indicados por `Vary`, como ocurre con `Origin` en Vite.

### D3 · Lo que ve el usuario sin red

#### Con una sola visita

Después de borrar los datos del sitio, abrir TutorHub con conexión, iniciar sesión y recargar sin red, la aplicación abre y conserva la sesión iniciada. Sin embargo, aparece el mensaje «No se pudo comprobar el rol de la cuenta sin conexión.» y las consultas del perfil y los tutoriales fallan.

Esto sucede porque `install` guardó los archivos necesarios para abrir TutorHub, pero las lecturas iniciales de Supabase todavía no estaban almacenadas en la caché.

#### Al intentar escribir sin red

Intentamos publicar el tutorial «Pruebaa del caso 3» (ID 8) desde una cuenta Revisor mientras estábamos sin conexión. La petición `PATCH` falló, apareció «Failed to fetch» y el tutorial permaneció en estado `en_revision`.

Este comportamiento es correcto esta semana porque el service worker no almacena ni responde peticiones de escritura (`fetch` solo intercepta `GET`), y TutorHub respeta la regla de escribir primero en la fuente de verdad: solo actualiza el estado en pantalla cuando Supabase confirma la modificación. Guardar operaciones pendientes para sincronizarlas al volver la señal corresponde a la semana 14.

#### Al cerrar sesión, cortar la red y recargar

Después de cerrar sesión con conexión, regresar al listado, activar el modo sin conexión y recargar, TutorHub mostró «Tutoriales publicados» en lugar de «Tutoriales visibles para mí» (junto con el aviso de copia guardada de la última carga pública, `docs/taller13/capturas/d3_cierre_sesion.png`). Únicamente aparecieron los tutoriales publicados y dejaron de mostrarse los borradores y tutoriales en revisión de la cuenta anterior.

Esto sucede porque Supabase Auth gestiona el cierre de sesión y `limpiarCacheDatos()` de `src/App.svelte` elimina las respuestas almacenadas de Supabase al cerrar sesión o cambiar de cuenta. Las consultas públicas realizadas posteriormente mientras aún hay conexión pueden volver a almacenarse en `tutorhub-v1`.

#### Qué pasaría en una computadora compartida

Si una persona deja su sesión abierta en una computadora compartida, otro usuario podría acceder a los tutoriales y datos almacenados.

La función `limpiarCacheDatos()` reduce este riesgo al eliminar las copias cuando se cierra sesión o se cambia de cuenta. Sin embargo, no garantiza un aislamiento completo, especialmente si se deja la sesión abierta o existen varias pestañas realizando consultas al mismo tiempo.

### D4 · La copia dice de cuándo es (reto)

**Quién sabe que una respuesta salió de la caché y cómo se entera la página**

El service worker sabe si la respuesta proviene de la red o de la caché. Como no puede modificar directamente el DOM, utilizamos la cabecera `X-Copia-Fecha` para comunicar esta información a TutorHub.

Cuando llega una respuesta exitosa de la red, `traerYGuardar()` devuelve la respuesta original y almacena una copia con la cabecera personalizada. Cuando falla la conexión, `primeroRed()` recupera la copia y `App.svelte` lee su cabecera para mostrar el aviso.

**Dónde guardamos la hora y por qué ahí**

Guardamos la fecha y hora en formato ISO mediante `new Date().toISOString()` dentro de la cabecera `X-Copia-Fecha` de la respuesta almacenada en `tutorhub-v1`.

Elegimos este mecanismo porque permite conservar la fecha junto a cada copia, sin utilizar otro almacenamiento ni instalar bibliotecas adicionales.

**Archivos que cambiaron**

- `public/sw.js`
- `src/App.svelte`

## Hito 3

### 1. Qué funciona sin conexión, por qué elegimos esa operación y cómo resolvemos un conflicto

- **Qué elegimos:** Permitir la edición de tutoriales en estado `borrador` (título, descripción, formato, categoría y sus pasos) sin conexión desde el **Editor de tutorial**, guardando los cambios pendientes en **IndexedDB** (base local `tutorhub-editor`) con un aviso visible en pantalla de que existen cambios pendientes por sincronizar. Al recuperar la conexión, la aplicación sincroniza automáticamente mediante la función `public.sincronizar_borrador_offline`, enviando un identificador único de operación (`p_operacion`) que se registra en `tutorhub_interno.sincronizacion_borrador` para evitar duplicados si se pierde la respuesta de red. Para resolver conflictos, la función bloquea la fila del tutorial (`FOR UPDATE`) y verifica que el registro siga en estado `borrador` y que `fecha_actualizacion` coincida con `p_fecha_esperada`; si el tutorial cambió de estado o fue modificado desde otra sesión/ventana, devuelve `{"estado": "conflicto"}`, la fuente de verdad en Supabase prevalece sin sobrescribir silenciosamente los cambios ajenos y TutorHub avisa al usuario.
- **Qué descartamos:** Almacenar los cambios pendientes en `localStorage` o `sessionStorage` (son síncronos, tienen menor capacidad y no estructuran bien borradores con múltiples pasos), habilitar escrituras sin conexión en todo el sistema (como revisiones o pagos), o aplicar la estrategia «el último que llega gana» sobrescribiendo el servidor sin verificar la versión previa.
- **Por qué:** Los estudiantes suelen redactar guías en redes móviles limitadas o wifi universitario inestable; poder continuar editando un borrador y sus pasos sin señal evita la pérdida de trabajo. Guardar en IndexedDB sobrevive a recargas, y validar el estado y `fecha_actualizacion` en PostgreSQL junto con un recibo idempotente garantiza que ningún cambio sin conexión destruya una actualización más reciente ni duplique pasos al reintentar.

### 2. Por qué el pago simulado necesita conexión

- **Por qué:** La compra de un paquete de práctica en TutorHub depende de validar y registrar información compartida en la fuente de verdad: preparar el pedido en Supabase (`public.preparar_pedido_paquete`), comprobar si corresponde el cupón de primer pago (`BIENVENIDA10`), registrar la referencia aprobada (`public.registrar_pago_paquete`) y habilitar el permiso de descarga (`public.autorizar_descarga_paquete`). Permitir pagos sin conexión generaría pedidos inconsistentes, cobros duplicados o reutilización indebida de cupones sin respaldo en el servidor. Además, el componente `<modulo-pago>` se carga desde su propia URL externa en Render y queda excluido de la caché del service worker para que, sin conexión, TutorHub muestre un aviso claro sin romper el resto de la aplicación.

### 3. Por qué usamos Lit para el módulo de pago

- **Qué elegimos:** Construir el microfrontend `modulo-pago/` como un Web Component estándar (`<modulo-pago>`) con **Lit**, publicado en su propio servicio de Render (`https://tutorhub-modulo-pago.onrender.com/modulo-pago.js`) y cargado en tiempo de ejecución con `<script type="module">`, comunicándose únicamente mediante atributos (`monto`, `pedido`, `cupon`) y eventos personalizados (`pago-completado`, `pago-rechazado`).
- **Qué descartamos:** Programar el pago directamente en Svelte dentro de la aplicación principal (elimina la independencia tecnológica y de despliegue entre microfrontends) o usar un framework más pesado que aumente innecesariamente el tamaño de descarga para un componente embebible puntual.
- **Por qué:** Lit compila directamente sobre Custom Elements y Shadow DOM nativos con peso mínimo, encapsula sus propios estilos para no interferir con `src/app.css` de TutorHub y permite desplegar, actualizar o aislar fallos del módulo de pago sin recompilar ni romper la aplicación principal.

### 4. Qué operaciones escriben varios datos juntos y qué función de Supabase garantiza que se guarden en conjunto

- **Qué elegimos:** Encapsular las operaciones que modifican más de una tabla o exigen validación atómica en funciones PostgreSQL (`SECURITY DEFINER`) expuestas por Supabase vía `/rpc/`:
  - `public.sincronizar_borrador_offline`: actualiza los datos del borrador en `public.tutoriales`, guarda los pasos modificados o nuevos en `public.pasos_tutorial` (invocando `public.guardar_paso_tutorial`) y registra el recibo de idempotencia en `tutorhub_interno.sincronizacion_borrador`.
  - `public.registrar_revision_tutorial`: verifica la fecha esperada del tutorial, actualiza su estado en `public.tutoriales` (`publicado` o `borrador`) e inserta el dictamen con observaciones en `public.revisiones`.
  - `public.guardar_paso_tutorial`, `public.eliminar_paso_tutorial`, `public.intercambiar_orden_pasos` y `public.enviar_tutorial_revision`: bloquean el borrador y mantienen consistentes el orden de los pasos, las validaciones de entrega y la fecha de actualización del tutorial.
  - `public.preparar_pedido_paquete`, `public.registrar_pago_paquete` y `public.autorizar_descarga_paquete`: coordinan la creación del pedido, la aplicación única del cupón, el cambio a pagado y la autorización de descarga del paquete.
- **Qué descartamos:** Ejecutar múltiples peticiones `POST` y `PATCH` encadenadas desde el navegador sin transacción en base de datos.
- **Por qué:** Si el navegador realiza varias escrituras separadas y se corta la conexión o falla una política a mitad del proceso, los datos quedarían inconsistentes (por ejemplo, un tutorial aprobado sin su registro en `revisiones`, pasos con orden repetido o un pago aprobado sin acceso a la descarga). Las funciones RPC en PostgreSQL corren dentro de una única transacción atómica: se confirman todos los cambios en conjunto o se revierte toda la operación.

### 5. Qué cambiamos gracias a las pruebas con usuarios

- **Qué cambiamos.** El registro muestra un panel que indica cómo confirmar el correo y cómo iniciar sesión. En móvil, la acción «Crear tutorial» tiene su nombre completo en el menú de navegación. La Biblioteca señala los tutoriales con recursos descargables y permite encontrarlos con un filtro.
- **Por qué.** P1 y P5 se desorientaron después de registrarse y P3 esperaba llegar a la pantalla de acceso. P2 necesitó ayuda para identificar el botón de crear en el celular y P5 necesitó ayuda para encontrar la guía con el paquete. Las cinco sesiones arrojaron un SUS promedio de 69,5 sobre 100. El [informe de pruebas](hito3/pruebas/resultados.md) reúne las observaciones, los puntajes individuales y las evidencias de cada cambio.

### 6. Qué hace el asistente con Gemini y cómo continúa el usuario si falla

- **Qué elegimos:** Integrar un asistente opcional de redacción en la vista **Nuevo tutorial** (`#/nuevo`) respaldado por la Edge Function `asistente-tutorial` de Supabase, que consulta a **Google Gemini (`gemini-3.5-flash-lite`)** utilizando la clave `GEMINI_API_KEY` almacenada exclusivamente en secretos de Supabase. A partir de una idea breve escrita por el creador, devuelve una propuesta JSON con **título** y **descripción** que se muestra primero para revisión; el contenido solo se traslada al formulario al pulsar **Aplicar al formulario** (pidiendo confirmación si el usuario ya había escrito texto) y el tutorial nunca se guarda en Supabase hasta confirmar el formulario. Si la red o el servicio externo fallan, se muestra un aviso comprensible en español y el usuario continúa escribiendo y guardando el tutorial manualmente sin perder sus datos.
- **Qué descartamos:** Llamar a Gemini directamente desde el frontend (expondría la clave API en el navegador), guardar automáticamente el tutorial con el texto generado sin confirmación del autor, o rellenar automáticamente campos relacionales y estructurales como categoría y formato.
- **Por qué:** Mantener `GEMINI_API_KEY` en el servidor evita exponer credenciales, ubicar el asistente fuera del `<form>` principal separa con claridad sugerir de guardar, y la degradación manual garantiza que la creación de tutoriales siga operativa aunque el servicio de IA no esté disponible.

## Fase 4 · Comprobación desde un celular con datos móviles

- **Dirección probada:** https://tutorhub-xejn.onrender.com/
- **Fecha:** 7 de diciembre de 2026.
- **Entorno:** Chrome en un celular, con el Wi-Fi desactivado y los datos móviles activos.

| Caso | Acción realizada | Resultado observado |
| --- | --- | --- |
| 1. Abrir el sitio | Abrimos la dirección pública de TutorHub desde el celular. | La aplicación cargó por HTTPS y mostró la pantalla de inicio. |
| 2. Iniciar sesión | Entramos en `#/acceso` con una cuenta de Creador. | Pudimos abrir la Biblioteca y usar los controles del rol Creador. |
| 3. Abrir un detalle | Seleccionamos un tutorial de la Biblioteca. | En posición vertical, pudimos leer la información general, la categoría, el formato y los pasos sin desplazar la pantalla hacia los lados. |
| 4. Recargar el detalle | Recargamos la página en Chrome con el tutorial abierto. | El navegador conservó la dirección y volvió a mostrar el mismo tutorial sin error 404. |
| 5. Usar «Atrás» | Pulsamos «Atrás» en el navegador desde el detalle. | Volvimos al listado de la Biblioteca (`#/`) con la sesión activa. |
| 6. Crear un borrador y localizarlo | Abrimos `#/nuevo`, guardamos un tutorial y volvimos a la Biblioteca. | Encontramos el tutorial por su título en el listado y comprobamos que aparecía con el estado «Borrador». |

## Paso 4.1 · Decisiones de despliegue

### D1 · Qué publicamos y dónde

Publicamos TutorHub en dos sitios estáticos de Render. La aplicación principal y el módulo de pago tienen direcciones HTTPS independientes, por lo que podemos actualizar el módulo sin recompilar la aplicación principal.

- **Aplicación principal.** Render compila la aplicación de Svelte 5 y Vite desde la raíz del repositorio con `npm install && npm run build` y publica el directorio `dist/`. Desde https://tutorhub-xejn.onrender.com/ se sirven la interfaz, el manifiesto de la aplicación y el *service worker*.
- **Módulo de pago.** El segundo sitio usa `modulo-pago/` como directorio raíz. Render ejecuta `npm ci && npm run build` y publica el `dist/` de ese proyecto. El módulo está desarrollado con Lit y se puede probar en https://tutorhub-modulo-pago.onrender.com/. La aplicación principal carga el archivo `modulo-pago.js` desde ese dominio mediante `<script type="module">` y utiliza el componente `<modulo-pago>`.
- **Backend.** El proyecto `TutorHub-BD` de Supabase aloja la base de datos PostgreSQL. Supabase Auth gestiona el inicio de sesión y la confirmación de correo. Storage guarda las capturas y los paquetes de práctica. La Edge Function `asistente-tutorial` consulta a Google Gemini para proponer el título y la descripción de un tutorial.

### D2 · Qué información es pública

El navegador necesita conocer `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` para comunicarse con Supabase. También usa `VITE_MODULO_PAGO_URL` para localizar el módulo de pago. Los valores `VITE_*` utilizados por el cliente son visibles en la aplicación compilada. El script de Cloudflare Web Analytics se incluye en `index.html`.

Supabase Auth identifica al usuario. Las políticas de seguridad por fila (RLS) y las funciones de PostgreSQL que la aplicación invoca mediante RPC comprueban qué registros puede consultar o modificar según su rol. Por ejemplo, un Creador puede editar sus propios borradores y un Revisor puede emitir un dictamen sobre un tutorial enviado a revisión.

La clave `GEMINI_API_KEY` se configura en los secretos de Supabase. Cuando una persona usa el asistente, el navegador envía su solicitud a `asistente-tutorial`. La función consulta a Gemini desde el servidor y devuelve la propuesta al formulario. El repositorio excluye `.env` y `.env.local` mediante `.gitignore`.

### D3 · Cómo funcionan las rutas al recargar

TutorHub identifica sus vistas mediante la parte de la dirección que sigue a `#`. Por ejemplo, `#/` abre la Biblioteca, `#/acceso` abre el inicio de sesión y `#/tutoriales/12` identifica el detalle de un tutorial.

Al recargar `https://tutorhub-xejn.onrender.com/#/tutoriales/12`, el navegador solicita `/` a Render porque el fragmento `#/tutoriales/12` se procesa en el cliente. Render entrega `index.html` y TutorHub lee el fragmento para abrir el detalle correspondiente. Esto explica por qué, en la prueba móvil, la recarga conservó el tutorial abierto.

Elegimos este esquema porque permite compartir y recargar enlaces internos sin configurar reglas de reescritura en Render. El mismo mecanismo funciona en desarrollo y con `npm run preview`. La apertura sin conexión depende del *service worker* y de los recursos guardados durante una visita previa.