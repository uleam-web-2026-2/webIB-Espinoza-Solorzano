# Taller 13 · Reto: La copia dice de cuándo es

Probado con `npm run build` y `npm run preview`, en Google Chrome, el 27 de noviembre de 2026.

## Qué hicimos

En TutorHub agregamos un aviso para informar al usuario cuando el listado de tutoriales se recupera desde la caché.

En `public/sw.js`, la función `traerYGuardar()` agrega la cabecera `X-Copia-Fecha` a la respuesta almacenada, utilizando la fecha y hora del momento en que se guarda la copia.

Cuando existe conexión, se devuelve la respuesta original. Cuando falla la conexión, `primeroRed()` recupera la copia almacenada.

En `src/App.svelte`, la función `cargarTutoriales()` comprueba si existe la cabecera `X-Copia-Fecha`. Si existe, muestra un aviso con la fecha y hora de almacenamiento mediante un elemento con `role="status"`.

De esta manera, el usuario puede distinguir los datos actualizados de una copia almacenada sin depender únicamente del estado de la conexión.

## Archivos modificados

- `public/sw.js`
- `src/App.svelte`

## Comprobación en pantalla

| Situación | Qué muestra la pantalla | Captura |
| --- | --- | --- |
| Con red | El listado de tutoriales sin ningún aviso de copia. | [reto_con_red.png](capturas/reto_con_red.png) |
| Sin red | El listado almacenado y el mensaje «Mostrando una copia guardada sin conexión el 27/11/2026, 10:36:08 p. m..». La captura fue tomada a las 22:39, por lo que la hora mostrada corresponde al momento de almacenamiento. | [reto_sin_red.png](capturas/reto_sin_red.png) |
| Al recuperar la conexión y recargar | Desapareció el aviso de la copia almacenada y se mostró nuevamente el listado actualizado de tutoriales («Tutoriales visibles para mí»). Las consultas a Supabase respondieron con HTTP 200. | [reto_reconexion.png](capturas/reto_reconexion.png) |
