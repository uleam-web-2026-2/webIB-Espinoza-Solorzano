const SHELL = 'tutorhub-shell-__REVISION__';
const CATALOGO = 'tutorhub-publico-__REVISION__';
const API = '__ORIGEN_API__';
const BASE = [
  '/', '/manifest.webmanifest', '/icono-192.png', '/icono-512.png',
  '/tutorhub-mesa-estudio.webp', '/fonts/inter-latin.woff2',
];
const CAMPOS = 'id,titulo,descripcion,formato,estado,fecha_creacion,fecha_actualizacion,autor_id,categoria_id,categorias(nombre),autor:usuarios!tutoriales_autor_id_fkey(nombre)';
const PASOS = 'id,orden,instruccion,captura_url,posicion_x,posicion_y,elemento_html,texto_elemento,pagina_url,tutorial_id';
const recursoBuild = /^\/assets\/[\w.-]+\.(?:js|css)$/;

self.addEventListener('install', (evento) => {
  evento.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    const sinCredenciales = (ruta) => new Request(new URL(ruta, self.location.origin), {
      credentials: 'omit', redirect: 'error', cache: 'reload',
    });
    await cache.addAll(BASE.map(sinCredenciales));
    const html = await (await cache.match('/')).text();
    const archivos = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)]
      .map((m) => m[1]).filter((ruta) => recursoBuild.test(ruta));
    if (!archivos.length) throw new Error('Falta el paquete de producción.');
    await cache.addAll(archivos.map(sinCredenciales));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil((async () => {
    for (const nombre of await caches.keys()) {
      if (nombre.startsWith('tutorhub-') && nombre !== SHELL && nombre !== CATALOGO) await caches.delete(nombre);
    }
    await self.clients.claim();
  })());
});

function consultaPublica(url, peticion) {
  if (url.origin !== API || url.pathname !== '/rest/v1/tutoriales' ||
      peticion.credentials !== 'omit' || peticion.headers.has('Authorization') ||
      !peticion.headers.get('apikey')?.startsWith('sb_publishable_')) return false;
  const p = url.searchParams;
  if (p.get('estado') !== 'eq.publicado') return false;
  if (p.size === 3 && p.get('select') === CAMPOS + ',paquetes_practica(id)' && p.get('order') === 'fecha_creacion.desc') return true;
  return p.size === 4 && p.get('select') === CAMPOS + ',pasos_tutorial(' + PASOS + ')' &&
    /^eq\.[1-9]\d*$/.test(p.get('id') ?? '') && p.get('pasos_tutorial.order') === 'orden.asc';
}

async function leerPublicados(peticion) {
  // La clave de caché solo contiene la URL. La consulta a la red se reconstruye
  // sin cookies, Authorization, rangos, perfiles ni otros encabezados del llamante.
  const clave = new Request(peticion.url, { credentials: 'omit' });
  const cache = await caches.open(CATALOGO).catch(() => null);
  let respuesta;
  try {
    respuesta = await fetch(clave, { headers: { apikey: peticion.headers.get('apikey') },
      credentials: 'omit', redirect: 'error', cache: 'no-store' });
  } catch (error) {
    const copia = await cache?.match(clave);
    if (copia) return copia;
    throw error;
  }
  if (!cache) return respuesta;
  if (respuesta.status !== 200 || !respuesta.headers.get('content-type')?.includes('application/json') ||
      /private|no-store/i.test(respuesta.headers.get('cache-control') ?? '') ||
      (respuesta.headers.get('vary') ?? '').split(',').some((v) => !['','origin','accept-encoding'].includes(v.trim().toLowerCase()))) {
    await cache.delete(clave);
    return respuesta;
  }
  const filas = await respuesta.clone().json();
  if (!Array.isArray(filas) || filas.some((f) => f.estado !== 'publicado')) {
    await cache.delete(clave);
    return Response.error();
  }
  for (const fila of filas) {
    // La lectura offline conserva el texto educativo. Ni URLs firmadas ni
    // capturas o metadatos del DOM se persisten en el dispositivo.
    for (const paso of fila.pasos_tutorial ?? []) {
      paso.captura_url = ''; paso.pagina_url = null;
      paso.elemento_html = null; paso.texto_elemento = null;
    }
  }
  const copia = new Response(JSON.stringify(filas), { headers: {
    'Content-Type': 'application/json', 'X-Copia-Fecha': new Date().toISOString(),
    'Vary': respuesta.headers.get('vary') || 'Origin',
  } });
  // Una cuota agotada no impide leer la respuesta de red.
  try {
    await cache.put(clave, copia);
  } catch { /* El navegador puede denegar almacenamiento. */ }
  return respuesta;
}

async function abrirCampana(peticion) {
  try {
    return await fetch(peticion);
  } catch (error) {
    // La copia es la portada pública. El navegador conserva la URL con el origen de la visita.
    const portada = await (await caches.open(SHELL)).match('/');
    if (portada) return portada;
    throw error;
  }
}

self.addEventListener('fetch', (evento) => {
  const p = evento.request;
  if (p.method !== 'GET') return;
  const url = new URL(p.url);
  if (url.pathname.includes('modulo-pago')) return;
  if (consultaPublica(url, p)) {
    evento.respondWith(leerPublicados(p));
    return;
  }
  if (url.origin !== self.location.origin || p.headers.has('Authorization')) return;

  // Solo el parámetro promocional aislado. Los retornos de registro y acceso siguen por la red.
  if (p.mode === 'navigate' && url.pathname === '/' && url.searchParams.size === 1 &&
      url.searchParams.get('ref')?.trim()) {
    evento.respondWith(abrirCampana(p));
  } else if (!url.search &&
      (BASE.includes(url.pathname) || recursoBuild.test(url.pathname))) {
    evento.respondWith((async () => (await (await caches.open(SHELL)).match(url.href)) ?? fetch(p))());
  }
});