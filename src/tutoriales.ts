import { traducirRespuestaHttp } from './errores';
import { supabase } from './supabase';
import type {
  Categoria,
  DatosBorradorTutorial,
  EstadoTutorial,
  Tutorial,
  TutorialConCategoria,
} from './tipos';

const URL_BASE = import.meta.env.VITE_SUPABASE_URL;
const CLAVE_PUBLICA = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

function asegurarConfiguracion(): void {
  if (!URL_BASE || !CLAVE_PUBLICA) {
    throw new Error('El servicio no está configurado en este momento.');
  }
}

async function construirEncabezados(
  conJson = false
): Promise<Record<string, string>> {
  asegurarConfiguracion();

  const {
    data: { session },
    error: errorSesion,
  } = await supabase.auth.getSession();

  if (errorSesion) {
    throw new Error('No se pudo comprobar la sesión activa.');
  }

  const encabezados: Record<string, string> = {
    apikey: CLAVE_PUBLICA,
  };

  if (conJson) {
    encabezados['Content-Type'] = 'application/json';
  }

  if (session) {
    encabezados.Authorization = `Bearer ${session.access_token}`;
  }

  return encabezados;
}

// Resultado que devuelve Supabase al intentar cambiar el estado.
export interface ResultadoCambioTutorial {
  codigo: number;
  filas: Tutorial[];
  detalleError: string | null;
}

// Actualizar el estado de un tutorial en Supabase (condicionado al estado anterior).
export async function cambiarEstadoTutorial(
  id: number,
  estadoActual: EstadoTutorial,
  nuevoEstado: EstadoTutorial
): Promise<ResultadoCambioTutorial> {
  const encabezados = await construirEncabezados(true);
  encabezados.Prefer = 'return=representation';

  const url =
    `${URL_BASE}/rest/v1/tutoriales` +
    `?id=eq.${id}` +
    `&estado=eq.${estadoActual}` +
    `&select=*`;

  const respuesta = await fetch(url, {
    method: 'PATCH',
    headers: encabezados,
    body: JSON.stringify({
      estado: nuevoEstado,
      fecha_actualizacion: new Date().toISOString(),
    }),
  });

  if (!respuesta.ok) {
    const detalle = (await respuesta.json().catch(() => null)) as {
      message?: string;
    } | null;

    return {
      codigo: respuesta.status,
      filas: [],
      detalleError: detalle?.message ?? null,
    };
  }

  const filas = (await respuesta.json()) as Tutorial[];

  return {
    codigo: respuesta.status,
    filas,
    detalleError: null,
  };
}

// Consultar un tutorial puntual por ID (para rutas directas al detalle, editor o revisión).
export async function obtenerTutorialPorId(
  id: number
): Promise<TutorialConCategoria | null> {
  const encabezados = await construirEncabezados();

  const url =
    `${URL_BASE}/rest/v1/tutoriales` +
    `?id=eq.${id}` +
    `&select=*,categorias(nombre)` +
    `&limit=1`;

  const respuesta = await fetch(url, {
    headers: encabezados,
  });

  if (!respuesta.ok) {
    const detalle = (await respuesta.json().catch(() => null)) as {
      message?: string;
    } | null;

    throw new Error(
      traducirRespuestaHttp(
        respuesta.status,
        detalle?.message,
        'consultar el tutorial'
      )
    );
  }

  const filas = (await respuesta.json()) as TutorialConCategoria[];
  return filas[0] ?? null;
}

// Consultar tutoriales pendientes en la Bandeja de revisión (estado = 'en_revision').
export async function obtenerBandejaRevision(): Promise<{
  tutoriales: TutorialConCategoria[];
  fechaCopia: string | null;
}> {
  const encabezados = await construirEncabezados();

  const url =
    `${URL_BASE}/rest/v1/tutoriales` +
    `?select=*,categorias(nombre)` +
    `&estado=eq.en_revision` +
    `&order=fecha_creacion.desc`;

  const respuesta = await fetch(url, {
    headers: encabezados,
  });

  if (!respuesta.ok) {
    const detalle = (await respuesta.json().catch(() => null)) as {
      message?: string;
    } | null;

    throw new Error(
      traducirRespuestaHttp(
        respuesta.status,
        detalle?.message,
        'cargar la bandeja de revisión'
      )
    );
  }

  const fechaCopia = respuesta.headers.get('X-Copia-Fecha');
  const tutoriales = (await respuesta.json()) as TutorialConCategoria[];

  return { tutoriales, fechaCopia };
}

// Actualizar datos generales de un tutorial propio mientras continúa en 'borrador'.
export async function actualizarBorradorTutorial(
  id: number,
  datos: DatosBorradorTutorial
): Promise<TutorialConCategoria> {
  const encabezados = await construirEncabezados(true);
  encabezados.Prefer = 'return=representation';

  const url =
    `${URL_BASE}/rest/v1/tutoriales` +
    `?id=eq.${id}` +
    `&estado=eq.borrador` +
    `&select=*,categorias(nombre)`;

  const respuesta = await fetch(url, {
    method: 'PATCH',
    headers: encabezados,
    body: JSON.stringify({
      titulo: datos.titulo.trim(),
      descripcion: datos.descripcion?.trim() || null,
      formato: datos.formato,
      categoria_id: datos.categoria_id,
      fecha_actualizacion: new Date().toISOString(),
    }),
  });

  if (!respuesta.ok) {
    const detalle = (await respuesta.json().catch(() => null)) as {
      message?: string;
    } | null;

    throw new Error(
      traducirRespuestaHttp(
        respuesta.status,
        detalle?.message,
        'guardar los datos del borrador'
      )
    );
  }

  const filas = (await respuesta.json()) as TutorialConCategoria[];

  if (filas.length !== 1) {
    throw new Error(
      'No se pudo modificar el tutorial. Verifique que sea de su autoría y continúe en estado Borrador.'
    );
  }

  return filas[0];
}

// Consultar categorías ordenadas alfabéticamente.
export async function listarCategorias(): Promise<Categoria[]> {
  asegurarConfiguracion();

  const respuesta = await fetch(
    `${URL_BASE}/rest/v1/categorias?select=*&order=nombre.asc`,
    {
      headers: {
        apikey: CLAVE_PUBLICA,
      },
    }
  );

  if (!respuesta.ok) {
    throw new Error(
      'No se pudieron cargar las categorías disponibles. Inténtelo nuevamente.'
    );
  }

  return (await respuesta.json()) as Categoria[];
}
