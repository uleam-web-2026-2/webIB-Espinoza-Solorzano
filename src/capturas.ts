import { traducirRespuestaHttp } from './errores';
import { supabase } from './supabase';
import {
  extraerObjetoBucket,
  obtenerUrlSegura,
  PREFIJO_CAPTURA_BUCKET,
} from './validaciones';

export { extraerObjetoBucket, PREFIJO_CAPTURA_BUCKET };

export const BUCKET_CAPTURAS = 'capturas-tutoriales';
const MAX_TAMANO_ARCHIVO_BYTES = 10 * 1024 * 1024;
const MAX_LADO_IMAGEN = 1600;
const TIPOS_PERMITIDOS = new Set(['image/png', 'image/jpeg', 'image/webp']);

const URL_BASE = import.meta.env.VITE_SUPABASE_URL;
const CLAVE_PUBLICA = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

export interface ResultadoResolucionCaptura {
  url: string | null;
  revocar?: () => void;
}

/**
 * Valida y convierte una captura local a WebP ligero manteniendo proporción.
 */
export async function optimizarImagenAWebp(
  archivo: File
): Promise<{ blob: Blob; contentType: string; extension: string }> {
  if (!TIPOS_PERMITIDOS.has(archivo.type)) {
    throw new Error('Seleccione una imagen en formato PNG, JPG o WebP.');
  }

  if (archivo.size === 0) {
    throw new Error('El archivo de imagen está vacío.');
  }

  if (archivo.size > MAX_TAMANO_ARCHIVO_BYTES) {
    throw new Error('La captura supera el límite de 10 MB.');
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(archivo);
  } catch {
    throw new Error('No se pudo leer el archivo de imagen seleccionado.');
  }

  try {
    const escala = Math.min(1, MAX_LADO_IMAGEN / Math.max(bitmap.width, bitmap.height));
    const ancho = Math.max(1, Math.round(bitmap.width * escala));
    const alto = Math.max(1, Math.round(bitmap.height * escala));

    const canvas = document.createElement('canvas');
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        blob: archivo,
        contentType: archivo.type,
        extension: archivo.type === 'image/png' ? 'png' : 'jpg',
      };
    }

    ctx.drawImage(bitmap, 0, 0, ancho, alto);

    const webp = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((resultado) => resolve(resultado), 'image/webp', 0.84);
    });

    if (webp && webp.type === 'image/webp' && webp.size > 0) {
      return { blob: webp, contentType: 'image/webp', extension: 'webp' };
    }

    const extensionOriginal =
      archivo.type === 'image/png'
        ? 'png'
        : archivo.type === 'image/webp'
          ? 'webp'
          : 'jpg';
    return {
      blob: archivo,
      contentType: archivo.type,
      extension: extensionOriginal,
    };
  } finally {
    bitmap.close();
  }
}

/**
 * Sube la captura al bucket privado de Supabase Storage y devuelve una referencia estable.
 */
export async function subirCapturaPaso(
  tutorialId: number,
  archivo: File
): Promise<string> {
  if (!URL_BASE || !CLAVE_PUBLICA) {
    throw new Error('El servicio de almacenamiento no está configurado.');
  }

  const {
    data: { session },
    error: errorSesion,
  } = await supabase.auth.getSession();

  if (errorSesion || !session) {
    throw new Error('Debe iniciar sesión para subir capturas al borrador.');
  }

  const { blob, contentType, extension } = await optimizarImagenAWebp(archivo);
  const sufijo =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  const objeto = `${tutorialId}/paso-${Date.now()}-${sufijo}.${extension}`;

  const respuesta = await fetch(
    `${URL_BASE}/storage/v1/object/${BUCKET_CAPTURAS}/${objeto}`,
    {
      method: 'POST',
      headers: {
        apikey: CLAVE_PUBLICA,
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': contentType,
        'x-upsert': 'false',
      },
      body: blob,
    }
  );

  if (!respuesta.ok) {
    const detalle = (await respuesta.json().catch(() => null)) as {
      message?: string;
      error?: string;
    } | null;

    throw new Error(
      traducirRespuestaHttp(
        respuesta.status,
        detalle?.message ?? detalle?.error,
        'subir la captura'
      )
    );
  }

  return `${PREFIJO_CAPTURA_BUCKET}${objeto}`;
}

function normalizarUrlFirmada(signedUrl: string): string | null {
  if (!URL_BASE) return null;
  if (signedUrl.startsWith('http://') || signedUrl.startsWith('https://')) {
    return signedUrl;
  }
  if (signedUrl.startsWith('/storage/v1/')) {
    return `${URL_BASE}${signedUrl}`;
  }
  if (signedUrl.startsWith('/object/')) {
    return `${URL_BASE}/storage/v1${signedUrl}`;
  }
  if (signedUrl.startsWith('/')) {
    return `${URL_BASE}/storage/v1${signedUrl}`;
  }
  return `${URL_BASE}/storage/v1/${signedUrl}`;
}

/**
 * Resuelve la URL lista para renderizar una captura:
 * - Las rutas/URLs externas existentes se validan con obtenerUrlSegura().
 * - Las referencias `/capturas-tutoriales/...` solicitan enlace temporal o lectura autenticada.
 */
export async function resolverUrlCaptura(
  capturaUrl: string | null | undefined
): Promise<ResultadoResolucionCaptura> {
  const objeto = extraerObjetoBucket(capturaUrl);
  if (!objeto) {
    return { url: obtenerUrlSegura(capturaUrl) };
  }

  if (!URL_BASE || !CLAVE_PUBLICA) {
    throw new Error('El servicio de almacenamiento no está configurado.');
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const encabezados: Record<string, string> = {
    apikey: CLAVE_PUBLICA,
    'Content-Type': 'application/json',
  };
  if (session) {
    encabezados.Authorization = `Bearer ${session.access_token}`;
  }

  const resFirma = await fetch(
    `${URL_BASE}/storage/v1/object/sign/${BUCKET_CAPTURAS}/${objeto}`,
    {
      method: 'POST',
      headers: encabezados,
      body: JSON.stringify({ expiresIn: 3600 }),
    }
  );

  if (resFirma.ok) {
    const cuerpo = (await resFirma.json()) as { signedURL?: string; signedUrl?: string };
    const cruda = cuerpo.signedURL ?? cuerpo.signedUrl ?? '';
    const absoluta = normalizarUrlFirmada(cruda);
    if (absoluta) {
      return { url: absoluta };
    }
  }

  // Respaldo para visitantes públicos sin sesión o instancias con lectura RLS directa en Storage.
  if (resFirma.status === 400 || resFirma.status === 401 || resFirma.status === 403) {
    const headersLectura: Record<string, string> = { apikey: CLAVE_PUBLICA };
    if (session) {
      headersLectura.Authorization = `Bearer ${session.access_token}`;
    }

    const resArchivo = await fetch(
      `${URL_BASE}/storage/v1/object/authenticated/${BUCKET_CAPTURAS}/${objeto}`,
      {
        method: 'GET',
        headers: headersLectura,
        cache: 'no-store',
      }
    );

    if (resArchivo.ok) {
      const blob = await resArchivo.blob();
      const blobUrl = URL.createObjectURL(blob);
      return {
        url: blobUrl,
        revocar: () => URL.revokeObjectURL(blobUrl),
      };
    }

    throw new Error(
      traducirRespuestaHttp(resArchivo.status, null, 'cargar la captura del paso')
    );
  }

  throw new Error(
    traducirRespuestaHttp(resFirma.status, null, 'generar el enlace de la captura')
  );
}
