# TutorHub · Plan de desarrollo para dos personas

## Objetivo de la entrega

Una persona crea una guía manual con capturas y marcas, puede editar su borrador sin conexión y recibir sugerencias de IA. Un revisor aprueba la guía. Un visitante la recorre gratis y puede adquirir el paquete de práctica mediante el pago simulado existente. La entrega incluye las pruebas y evidencias del Hito 3. La captura automática de otras páginas queda asignada a la siguiente versión. El diseño de esta entrega se limita a que esos recorridos sean claros en móvil, con teclado y con lector de pantalla.

## Punto de partida y ramas

El inventario remoto consultado sitúa hito3 en 801cd03, hito3-pago en f4f981a, hito3-publicacion en a1adc1d, main y taller13 en c6ce351 y taller10 en bbddc8f. El único árbol de trabajo local está en hito3 y contiene archivos modificados y nuevos, entre ellos el pago, las capturas y las pruebas. Una rama creada directamente desde 801cd03 no incluiría ese trabajo.

1. **Carlos prepara la base común.** Revisa el inventario local, compara hito3-publicacion con lo construido y coteja modulo-pago con hito3-pago. Incorpora solo lo acordado que falte. Revisa también los archivos nuevos antes de seleccionarlos para commit, excluyendo secretos, dependencias y compilaciones. Ejecuta las verificaciones locales. Registra el commit base en hito3 y entrega a Roberth su identificador completo. Si aún se trabaja sin subir nada, puede trasladarse ese mismo commit mediante un git bundle compartido por un medio acordado.
2. **Cada persona parte del mismo commit.** Carlos trabaja en hito3-editor-offline y Roberth en hito3-asistente. Cada uno usa su propia copia o worktree limpio. Ambas ramas se integran en hito3. Las ramas históricas sirven de referencia. Se conserva el historial de cada rama.
3. **Carlos integra primero el editor y después el asistente.** Antes de integrar la segunda rama revisa su diff contra la base y repite las pruebas de ambos recorridos en hito3. Main y los servicios remotos entran en el proceso cuando Carlos autorice la entrega pública. Antes de subir el guion o cualquier evidencia se comprueba qué rama utiliza Render para el despliegue automático.

## Reparto y límites de edición

| Responsable | Implementa | Archivos bajo su responsabilidad | Se acepta cuando |
|---|---|---|---|
| Carlos + Codex/Antigravity | Editor manual, diseño del recorrido del creador, guardado del borrador y sus pasos en IndexedDB, sincronización, conflicto, instalación y regresiones de pago/visor | EditorTutorial.svelte, pasos.ts, tutoriales.ts, módulos y pruebas de edición offline, sw.js y manifiesto. Carlos coordina App.svelte, app.css, tipos.ts, esquema.sql, configuración, dependencias y archivos compartidos | Sin red aparece «pendiente» y la edición sobrevive a la recarga. Al volver la red se sincroniza en menos de 30 segundos. Si cambió el servidor, se conserva el texto local y se informa del conflicto. Se verifica que otra cuenta no vea pendientes ajenos. El tutorial completo sigue legible en móvil y el pago conserva sus pruebas. |
| Roberth | Asistente Gemini de entrada de texto en el formulario de nuevo tutorial, privacidad, preparación y ejecución de pruebas con usuarios, evidencias y auditoría final | Formulario.svelte, componente y cliente nuevos de IA, supabase/functions/, Privacidad.svelte, pruebas propias del asistente, docs/hito3/pruebas/, docs/decisiones.md, docs/despliegue.md y docs/hito3_hoja.md | Desde texto libre propone título y descripción editables. El modelo se invoca desde una función de Supabase. La persona revisa y confirma antes de escribir en la base. Si falla la IA, aparece un aviso y puede completar el formulario manualmente. |
 
**Interfaz acordada.** El asistente recibe texto y devuelve título y descripción. Formulario.svelte conserva el guardado existente. El trabajo offline comienza en un borrador del editor. Así el asistente y la cola offline se pueden construir y probar por separado. Los estilos del asistente viven en su componente. Si Roberth necesita una modificación compartida, entrega a Carlos el cambio concreto. Codex y Antigravity colaboran dentro del frente de Carlos con un solo editor por archivo a la vez.

## Orden de trabajo

| Momento | Carlos | Roberth | Condición de salida |
|---|---|---|---|
| Base | Preservar trabajo local y conciliar las ramas | Revisar rúbrica, guion y tareas de usuario. Identificar participantes y preparar el formulario SUS | Ambos disponen del mismo commit y conocen sus archivos |
| Desarrollo en paralelo | Construir y probar edición offline y conflicto. Revisar móvil, teclado y recuperación de errores en el editor | Construir el asistente, su alternativa manual y la prueba de privacidad. Preparar guion y auditoría | Cada frente entrega una lista de archivos y resultados reproducibles |
| Integración local | Integrar y verificar registro, editor, revisión, visor, pago, descargas y PWA | Probar el recorrido integrado con teclado y lector de pantalla, revisar 390 px, zoom 200 % y axe por vista | Compilación, tipos y regresiones aprobadas. Incidencias registradas y asignadas al dueño del archivo |
| Publicación autorizada | Verificar ramas de despliegue, HTTPS, Open Graph, permisos reales, almacenamiento, módulo de pago, función IA, analítica y versión desplegada | Verificar que el guion ya figura en GitHub antes de la primera prueba. Preparar enlace social con origen y comprobar la medición | El producto publicado funciona en móvil. La analítica está subida antes o el mismo día de la publicación social |
| Validación y cierre | Corregir incidencias de sus archivos y aportar evidencia técnica antes/después. Ejecutar regresiones tras integrar las correcciones | Coordinar P1–P5 fuera del curso, consentimiento, fechas, tiempos y SUS. Documentar tres problemas reales con commits posteriores a cada prueba y capturas. Consolidar clics, visitas y usuarios. Completar las seis decisiones y ensayar la demo con Carlos | Hoja del hito, esquema, evidencias de accesibilidad, despliegue y decisiones coinciden con la versión final. Ambos pueden demostrarla |

## Entrega visual antes de P1

Carlos dirige el diseño y mantiene los estilos compartidos en app.css. Primero prepara una muestra del catálogo y de un paso del tutorial, en escritorio y a 390 px. Carlos y Roberth acuerdan tipografía, espaciado, color de acción, foco y estados en esa muestra antes de extenderlos al resto. La dirección propuesta es una biblioteca de guías visuales donde las capturas reales y las instrucciones ocupan el primer plano.

| Vista | Cambio acordado | Responsable |
|---|---|---|
| Catálogo y navegación | Jerarquizar búsqueda, filtros y fichas. Cada ficha muestra título, categoría y una entrada clara a la guía. Usar miniatura cuando haya una captura pública autorizada y una composición legible cuando falte. | Carlos |
| Detalle del tutorial | Dar protagonismo a la captura, su marca y la instrucción. Agrupar progreso y navegación. Presentar el paquete opcional después del recorrido gratuito. | Carlos |
| Editor y revisión | Agrupar contenido, captura y vista previa de cada paso. Distinguir visualmente guardar, enviar a revisión y dictaminar. Mantener visibles el estado y la recuperación de errores. | Carlos |
| Nuevo tutorial y asistente | Aplicar el estilo común al formulario. Diferenciar sugerencia editable y acción final de guardado. | Roberth |
| Resto de vistas | Aplicar los estilos compartidos a registro, acceso y mensajes. Cada responsable corrige problemas en sus propios archivos. | Carlos coordina |

El diseño se acepta con capturas comparables del catálogo, editor y visor en escritorio y móvil. Se comprueban títulos largos, pasos sin imagen, foco de teclado, contraste y zoom al 200 %. La versión visual se congela antes de las sesiones P1–P5 para que todas evalúen el mismo recorrido. Las capturas de diseño son independientes de las evidencias antes/después de problemas reales exigidas por la rúbrica.

## Regla para cerrar el alcance

Tras integrar ambos frentes, solo entran correcciones de un criterio de la rúbrica, un fallo reproducible del recorrido acordado o un problema observado en P1–P5. Cada corrección indica responsable, archivo, resultado esperado y prueba. Las nuevas ideas se anotan para después de la entrega. Se mantienen el pago simulado, el paquete de práctica y el flujo de revisión ya elegidos. Carlos da el visto bueno final de integración y publicación.
