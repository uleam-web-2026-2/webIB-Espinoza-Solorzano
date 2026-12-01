const CACHE = "tutorhub-v2";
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
    caches.keys().then((nombres) =>
      Promise.all(
        nombres.filter((n) => n !== CACHE).map((n) => caches.delete(n))
      )
    )
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return; // escrituras: siempre a la red
  const url = new URL(e.request.url);
  if (url.pathname.startsWith("/auth/v1/")) return; // autenticación: siempre a la red
  if (url.pathname.startsWith("/assets/")) {
    e.respondWith(primeroCache(e.request));
  } else {
    e.respondWith(primeroRed(e.request));
  }
});

const igual = { ignoreVary: true };

// Extrae el identificador del sujeto (sub) del JWT para aislar copias entre cuentas distintas.
function obtenerPropietario(peticion) {
  const auth = peticion.headers.get("Authorization");
  if (!auth || !auth.startsWith("Bearer ")) return "anon";
  try {
    const partes = auth.slice(7).split(".");
    if (partes.length < 2) return "privado-desconocido";
    const base64 = partes[1].replace(/-/g, "+").replace(/_/g, "/");
    const relleno = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const carga = JSON.parse(atob(relleno));
    return typeof carga.sub === "string" && carga.sub.length > 0
      ? `uid:${carga.sub}`
      : "privado-desconocido";
  } catch {
    return "privado-desconocido";
  }
}

async function primeroCache(peticion) {
  const guardada = await caches.match(peticion, igual);
  return guardada ?? traerYGuardar(peticion);
}

async function primeroRed(peticion) {
  try {
    return await traerYGuardar(peticion);
  } catch {
    const guardada = await caches.match(peticion, igual);
    if (!guardada) {
      return Response.error();
    }
    const propietarioGuardado = guardada.headers.get("X-Copia-Propietario");
    const propietarioActual = obtenerPropietario(peticion);
    if (
      propietarioGuardado &&
      propietarioGuardado !== "anon" &&
      (propietarioActual === "privado-desconocido" ||
        propietarioGuardado !== propietarioActual)
    ) {
      return Response.error();
    }
    return guardada;
  }
}

async function traerYGuardar(peticion) {
  const respuesta = await fetch(peticion);
  if (respuesta.ok && respuesta.status !== 204) {
    const propietario = obtenerPropietario(peticion);
    const cabeceras = new Headers(respuesta.headers);
    cabeceras.set("X-Copia-Fecha", new Date().toISOString());
    cabeceras.set("X-Copia-Privada", propietario === "anon" ? "0" : "1");
    cabeceras.set("X-Copia-Propietario", propietario);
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
