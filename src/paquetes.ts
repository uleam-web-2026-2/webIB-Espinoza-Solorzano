import { traducirRespuestaHttp } from './errores';
import { supabase } from './supabase';
import type {
  AutorizacionDescargaPaquete,
  PaquetePractica,
  PedidoPaquete,
} from './tipos';

const URL_BASE = import.meta.env.VITE_SUPABASE_URL;
const CLAVE_PUBLICA = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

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

async function obtenerTokenActual(): Promise<string> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session) {
    throw new Error('Debe iniciar sesión para continuar con la operación.');
  }

  return session.access_token;
}

/**
 * Consulta si un tutorial publicado ofrece un paquete de práctica descargable.
 * Devuelve null si no tiene paquete o si la tabla aún no existe en la base.
 */
export async function obtenerPaquetePorTutorial(
  tutorialId: number
): Promise<PaquetePractica | null> {
  if (!URL_BASE || !CLAVE_PUBLICA) return null;

  const respuesta = await fetch(
    `${URL_BASE}/rest/v1/paquetes_practica` +
      `?tutorial_id=eq.${tutorialId}` +
      '&select=id,tutorial_id,titulo,descripcion,incluye,costo,nombre_descarga,fecha_creacion',
    {
      method: 'GET',
      headers: { apikey: CLAVE_PUBLICA },
      credentials: 'omit',
      cache: 'no-store',
    }
  );

  if (respuesta.status === 404) {
    return null;
  }

  if (!respuesta.ok) {
    const detalle = (await respuesta.json().catch(() => null)) as {
      code?: string;
      message?: string;
    } | null;

    if (detalle?.code === 'PGRST205') {
      return null;
    }

    throw new Error(
      traducirRespuestaHttp(
        respuesta.status,
        detalle?.message,
        'consultar el paquete de práctica'
      )
    );
  }

  const filas = (await respuesta.json()) as PaquetePractica[];
  return filas[0] ?? null;
}

/**
 * Obtiene el pedido propio del usuario autenticado para un paquete dado.
 */
export async function obtenerPedidoPropioPaquete(
  paqueteId: number
): Promise<PedidoPaquete | null> {
  if (!URL_BASE || !CLAVE_PUBLICA) return null;

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return null;

  const respuesta = await fetch(
    `${URL_BASE}/rest/v1/pedidos_paquete?paquete_id=eq.${paqueteId}&select=*`,
    {
      method: 'GET',
      headers: {
        apikey: CLAVE_PUBLICA,
        Authorization: `Bearer ${session.access_token}`,
      },
      cache: 'no-store',
    }
  );

  if (!respuesta.ok) {
    const detalle = (await respuesta.json().catch(() => null)) as {
      message?: string;
    } | null;
    throw new Error(
      traducirRespuestaHttp(
        respuesta.status,
        detalle?.message,
        'consultar el estado de su pedido'
      )
    );
  }

  const filas = (await respuesta.json()) as PedidoPaquete[];
  return filas[0] ?? null;
}

/**
 * Obtiene el pedido propio del usuario o crea uno nuevo en estado 'pendiente'.
 */
export async function prepararPedidoPaquete(
  paqueteId: number,
  llegada: string | null
): Promise<PedidoPaquete> {
  const { data, error, status } = await supabase.rpc('preparar_pedido_paquete', {
    p_llegada: llegada,
    p_paquete_id: paqueteId,
  });

  if (error) {
    throw new Error(
      traducirRespuestaHttp(status, error.message, 'preparar el pedido del paquete')
    );
  }

  return data as PedidoPaquete;
}

/**
 * Registra de forma idempotente la aprobación del pago sobre el pedido propio.
 */
export async function registrarPagoPaquete(
  pedidoId: number,
  montoPagado: number,
  cupon: string | null,
  referencia: string,
  llegada: string | null
): Promise<PedidoPaquete> {
  const { data, error, status } = await supabase.rpc('registrar_pago_paquete', {
    p_pedido_id: pedidoId,
    p_monto_pagado: montoPagado,
    p_cupon: cupon,
    p_referencia: referencia,
    p_llegada_pago: llegada,
  });

  if (error) {
    throw new Error(
      traducirRespuestaHttp(status, error.message, 'registrar el pago del paquete')
    );
  }

  return data as PedidoPaquete;
}

/**
 * Verifica el estado pagado en el servidor y descarga el archivo protegido desde Storage privado.
 */
export async function descargarPaqueteComprado(
  paqueteId: number
): Promise<{ nombreDescarga: string; bytes: number }> {
  if (!URL_BASE || !CLAVE_PUBLICA) {
    throw new Error('El servicio de almacenamiento no está configurado.');
  }

  const token = await obtenerTokenActual();

  const { data, error, status } = await supabase.rpc(
    'autorizar_descarga_paquete',
    { p_paquete_id: paqueteId }
  );

  if (error) {
    throw new Error(
      traducirRespuestaHttp(
        status,
        error.message,
        'autorizar la descarga del paquete'
      )
    );
  }

  const autorizacion = data as AutorizacionDescargaPaquete;
  if (!autorizacion?.bucket || !autorizacion?.archivo_objeto) {
    throw new Error('No se recibió una autorización válida de descarga.');
  }

  const encabezados = {
    apikey: CLAVE_PUBLICA,
    Authorization: `Bearer ${token}`,
  };

  let urlDescarga: string | null = null;

  const resFirma = await fetch(
    `${URL_BASE}/storage/v1/object/sign/${autorizacion.bucket}/${autorizacion.archivo_objeto}`,
    {
      method: 'POST',
      headers: {
        ...encabezados,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: 120 }),
    }
  );

  if (resFirma.ok) {
    const cuerpo = (await resFirma.json()) as {
      signedURL?: string;
      signedUrl?: string;
    };
    const cruda = cuerpo.signedURL ?? cuerpo.signedUrl ?? '';
    urlDescarga = normalizarUrlFirmada(cruda);
  }

  const resArchivo = urlDescarga
    ? await fetch(urlDescarga, { cache: 'no-store' })
    : await fetch(
        `${URL_BASE}/storage/v1/object/authenticated/${autorizacion.bucket}/${autorizacion.archivo_objeto}`,
        {
          method: 'GET',
          headers: encabezados,
          cache: 'no-store',
        }
      );

  if (!resArchivo.ok) {
    throw new Error(
      traducirRespuestaHttp(
        resArchivo.status,
        null,
        'descargar el archivo del paquete'
      )
    );
  }

  const blob = await resArchivo.blob();
  const blobUrl = URL.createObjectURL(blob);
  try {
    const enlace = document.createElement('a');
    enlace.href = blobUrl;
    enlace.download = autorizacion.nombre_descarga;
    enlace.rel = 'noopener';
    document.body.append(enlace);
    enlace.click();
    enlace.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  }

  return {
    nombreDescarga: autorizacion.nombre_descarga,
    bytes: blob.size,
  };
}
