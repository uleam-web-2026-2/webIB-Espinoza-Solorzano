const CACHE = "tutorhub-v1";
const BASE = ["/", "/manifest.webmanifest", "/icono-192.png", "/icono-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(guardarBase());
});

async function guardarBase() {
  const cache = await caches.open(CACHE);
  await cache.addAll(BASE);
  // Los nombres de /assets/ cambian en cada build: se leen del HTML.
  const html = await (await cache.match("/")).text();
  await cache.addAll(html.match(/\/assets\/[^"]+/g) ?? []);
}

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((nombres) => Promise.all(
      nombres.filter((n) => n !== CACHE).map((n) => caches.delete(n))
    ))
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return; // escrituras: a la red
  const url = new URL(e.request.url);
  if (url.pathname.startsWith("/auth/v1/")) return; // autenticación: siempre a la red
  if (url.pathname.startsWith("/assets/")) {
    e.respondWith(primeroCache(e.request));
  } else {
    e.respondWith(primeroRed(e.request));
  }
});

const igual = { ignoreVary: true };

async function primeroCache(peticion) {
  const guardada = await caches.match(peticion, igual);
  return guardada ?? traerYGuardar(peticion);
}

async function primeroRed(peticion) {
  try {
    return await traerYGuardar(peticion);
  } catch {
    const guardada = await caches.match(peticion, igual);
    return guardada ?? Response.error();
  }
}

async function traerYGuardar(peticion) {
  const respuesta = await fetch(peticion);
  if (respuesta.ok && respuesta.status !== 204) {
    const cabeceras = new Headers(respuesta.headers);
    cabeceras.set("X-Copia-Fecha", new Date().toISOString());
    const cuerpo = await respuesta.clone().arrayBuffer();
    const copia = new Response(cuerpo, {
      status: respuesta.status,
      statusText: respuesta.statusText,
      headers: cabeceras,
    });
    const cache = await caches.open(CACHE);
    await cache.put(peticion, copia);
  }
  return respuesta;
}