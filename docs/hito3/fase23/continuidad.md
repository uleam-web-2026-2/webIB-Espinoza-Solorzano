# Verificación de la fase 2.3

En esta revisión pasaron la comprobación de tipos, la compilación de producción y los tres grupos de pruebas unitarias de tests/fase22/unidad.test.mjs. Una consulta de lectura a Supabase encontró el tutorial 10 en borrador, con dos pasos y un dictamen Devuelto.

## Retomar el recorrido real

Desde la raíz, con la configuración pública del proyecto en .env, Chrome instalado y axe-core disponible en node_modules, en la caché de npx o mediante AXE_JS:

```powershell
npm.cmd run build
node tests/fase23/verificar_remoto_fase23.mjs
```

Introduce localmente las contraseñas de las dos cuentas de demostración. El script valida sus perfiles y la identidad del tutorial antes de reenviarlo. Con el tutorial en revisión, audita las vistas del Revisor. El dictamen se emite desde la interfaz después de leer los pasos corregidos. Al ejecutar el script de nuevo después de la aprobación, comprueba el estado y el historial.

Cada ejecución genera archivos JSONL fechados con los estados HTTP y las observaciones de accesibilidad que alcanzó a comprobar. La presencia de un archivo parcial no acredita una ejecución completa. El viewport de 640 px aproxima el reflujo y requiere una comprobación adicional con zoom real al 200 %.

## Resultados de las pruebas

- La verificación autenticada registró siete vistas sin infracciones detectadas por axe. Tras la aprobación desde la interfaz, el script confirmó la publicación del tutorial 10 y los dictámenes Devuelto y Aprobado, en ese orden.
- En la prueba manual sin sesión, el estudiante abrió el detalle del tutorial 10 con conexión y lo recargó sin red. Confirmó que seguían visibles el título, los dos pasos y el aviso de copia pública.
- Durante la navegación por teclado se observó el foco en «Saltar al contenido principal». El estudiante identificó «Volver al listado» con el Narrador de Windows.
- Al enviar el formulario de acceso vacío, el estudiante confirmó que el foco volvió al correo y que el Narrador comunicó el error sin necesidad de buscarlo en la página.

Durante la prueba manual al 200 %, en el listado se partían palabras como «Categoría» y «Publicado». Se ajustó el salto de línea en los encabezados, los estados y las acciones de la tabla. Tras recargar la compilación corregida y mantener el zoom real al 200 %, el estudiante confirmó que el listado se veía completo y legible. 
En DevTools se observó sw.js activo y en ejecución en localhost:4173, con la ruta del tutorial 10 como cliente. Cache Storage mostró siete recursos en tutorhub-shell (página inicial, CSS, JavaScript, favicon, dos iconos y manifiesto) y una entrada de /rest/v1/tutoriales en tutorhub-publico. Al expandir la respuesta en DevTools se confirmó que era el detalle público del tutorial 10, en estado publicado. La copia conserva las instrucciones de los pasos 6 y 7, en orden 1 y 2. En ambos pasos, captura_url está vacía y pagina_url, elemento_html y texto_elemento son nulos, tal como establece el Service Worker para la copia local.
Se ejecutó comprobacion_posterior.sql sobre el catálogo remoto en modo de lectura. Pasaron las verificaciones de RLS en cinco tablas, privilegios por columna y ejecución de las cinco RPC. El estudiante repitió la suite en esta fase con PostgreSQL 17 local, datos desechables y psycopg2-binary 2.9.13. Pasaron los cinco grupos: edición simultánea con intercambio de orden, autoría y validación de pasos, eliminación del último paso frente al envío en ambos órdenes, rechazo de un dictamen obsoleto y devolución con aislamiento del historial, reversión integral y dictamen único. El servidor de ensayo se detuvo al finalizar. La concurrencia a través de la API HTTP remota sigue sin verificarse. Para repetirla en PostgreSQL local, ejecutar tests/fase23/concurrencia_local.py con psycopg2 y las herramientas PostgreSQL en PATH.

## Verificación posterior del pago simulado

El 2 de diciembre de 2026, Carlos abrió `#/pago` en la vista previa local. Confirmó que el módulo publicado en Render cargó directamente en su navegador y que pudo observar tanto la aprobación como el rechazo con los datos de prueba. La comprobación cubre la carga y los resultados visibles en TutorHub. La persistencia de una operación en Supabase queda pendiente de definir y verificar.
