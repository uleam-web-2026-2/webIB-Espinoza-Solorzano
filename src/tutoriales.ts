
import { traducirRespuestaHttp } from './errores';
import { supabase } from './supabase';
import type {
  Categoria,
  DatosBorradorTutorial,
  PasoTutorial,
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

// El servidor comprueba los pasos después de bloquear el borrador.
export async function enviarTutorialRevision(id: number): Promise<Tutorial> {
  const { data, error, status } = await supabase.rpc(
    'enviar_tutorial_revision',
    { p_tutorial_id: id }
  );

  if (error) {
    throw new Error(
      traducirRespuestaHttp(
        status,
        error.message,
        'enviar el tutorial a revisión'
      )
    );
  }

  return data as Tutorial;
}

export async function sincronizarBorradorOffline(
  tutorial: TutorialConCategoria,
  pasos: PasoTutorial[],
  operacion: string,
): Promise<
  { estado: 'conflicto' } |
  { estado: 'sincronizado'; tutorial: Tutorial; pasos: PasoTutorial[] }
> {
  const { data, error, status } = await supabase.rpc(
    'sincronizar_borrador_offline',
    {
      p_tutorial_id: tutorial.id,
      p_fecha_esperada: tutorial.fecha_actualizacion,
      p_operacion: operacion,
      p_datos: {
        titulo: tutorial.titulo,
        descripcion: tutorial.descripcion,
        formato: tutorial.formato,
        categoria_id: tutorial.categoria_id,
      },
      p_pasos: pasos,
    }
  );

  if (error?.code === 'PGRST202') {
    throw new Error(
      'La sincronización requiere aplicar la migración del editor sin conexión en Supabase.'
    );
  }

  if (error) {
    throw new Error(
      traducirRespuestaHttp(status, error.message, 'sincronizar el borrador')
    );
  }

  return data;
}

// Consultar un tutorial puntual por ID.
 // La política RLS de Supabase debe impedir que un Revisor lea borradores.
export async function obtenerTutorialPorId(
  id: number
): Promise<TutorialConCategoria | null> {
  const encabezados = await construirEncabezados();

  const url =
    `${URL_BASE}/rest/v1/tutoriales` +
    `?id=eq.${id}` +
    `&select=*,categorias(nombre),autor:usuarios(nombre)` +
    `&limit=1`;

  const respuesta = await fetch(url, {
    cache: 'no-store',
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

// Consultar tutoriales pendientes en la Bandeja de revisión.
export async function obtenerBandejaRevision(): Promise<{
  tutoriales: TutorialConCategoria[];
  fechaCopia: string | null;
}> {
  const encabezados = await construirEncabezados();

  const url =
    `${URL_BASE}/rest/v1/tutoriales` +
    `?select=*,categorias(nombre),autor:usuarios(nombre)` +
    `&estado=eq.en_revision` +
    `&order=fecha_creacion.desc`;

  const respuesta = await fetch(url, {
    cache: 'no-store',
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
    `&select=*,categorias(nombre),autor:usuarios(nombre)`;

  const respuesta = await fetch(url, {
    cache: 'no-store',
    method: 'PATCH',
    headers: encabezados,
    body: JSON.stringify({
      titulo: datos.titulo.trim(),
      descripcion: datos.descripcion?.trim() || null,
      formato: datos.formato,
      categoria_id: datos.categoria_id,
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
// Consultar categorías ordenadas alfabéticamente.
export async function listarCategorias(): Promise<Categoria[]> {
  asegurarConfiguracion();

  const {
    data: { session },
    error: errorSesion,
  } = await supabase.auth.getSession();

  if (errorSesion) {
    throw new Error('No se pudo comprobar la sesión para cargar las categorías.');
  }

  const encabezados: Record<string, string> = {
    apikey: CLAVE_PUBLICA,
  };

  if (session) {
    encabezados.Authorization = `Bearer ${session.access_token}`;
  }

  const respuesta = await fetch(
    `${URL_BASE}/rest/v1/categorias?select=id,nombre,descripcion&order=nombre.asc`,
    {
      headers: encabezados,
      cache: 'no-store',
    }
  );

  if (!respuesta.ok) {
    throw new Error(
      'No se pudieron cargar las categorías disponibles. Inténtelo nuevamente.'
    );
  }

  return (await respuesta.json()) as Categoria[];
}
