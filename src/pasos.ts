import { traducirRespuestaHttp } from './errores';
import { supabase } from './supabase';
import type { EntradaPasoTutorial, PasoTutorial } from './tipos';
export { validarDatosPaso, type ErroresValidacionPaso } from './validaciones';

const URL_BASE = import.meta.env.VITE_SUPABASE_URL;
const CLAVE_PUBLICA = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

async function construirEncabezados(
  conJson = false
): Promise<Record<string, string>> {
  if (!URL_BASE || !CLAVE_PUBLICA) {
    throw new Error('El servicio no está configurado en este momento.');
  }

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

export async function listarPasosTutorial(
  tutorialId: number
): Promise<PasoTutorial[]> {
  const encabezados = await construirEncabezados();

  const url =
    `${URL_BASE}/rest/v1/pasos_tutorial` +
    `?tutorial_id=eq.${tutorialId}` +
    `&select=*&order=orden.asc`;

  const respuesta = await fetch(url, {
    method: 'GET',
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
        'cargar los pasos del tutorial'
      )
    );
  }

  return (await respuesta.json()) as PasoTutorial[];
}

export async function crearPasoTutorial(
  tutorialId: number,
  entrada: EntradaPasoTutorial
): Promise<PasoTutorial> {
  const encabezados = await construirEncabezados(true);
  encabezados.Prefer = 'return=representation';

  const respuesta = await fetch(`${URL_BASE}/rest/v1/pasos_tutorial`, {
    method: 'POST',
    headers: encabezados,
    body: JSON.stringify({
      tutorial_id: tutorialId,
      orden: entrada.orden,
      instruccion: entrada.instruccion.trim(),
      captura_url: entrada.captura_url.trim(),
      posicion_x: entrada.posicion_x,
      posicion_y: entrada.posicion_y,
      elemento_html: entrada.elemento_html?.trim() || null,
      texto_elemento: entrada.texto_elemento?.trim() || null,
      pagina_url: entrada.pagina_url?.trim() || null,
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
        'agregar el paso al borrador'
      )
    );
  }

  const filas = (await respuesta.json()) as PasoTutorial[];
  if (filas.length !== 1) {
    throw new Error(
      'No se pudo guardar el paso. Verifique que el tutorial siga en estado Borrador.'
    );
  }

  return filas[0];
}

export async function actualizarPasoTutorial(
  pasoId: number,
  entrada: Omit<EntradaPasoTutorial, 'orden'>
): Promise<PasoTutorial> {
  const encabezados = await construirEncabezados(true);
  encabezados.Prefer = 'return=representation';

  const respuesta = await fetch(
    `${URL_BASE}/rest/v1/pasos_tutorial?id=eq.${pasoId}&select=*`,
    {
      method: 'PATCH',
      headers: encabezados,
      body: JSON.stringify({
        instruccion: entrada.instruccion.trim(),
        captura_url: entrada.captura_url.trim(),
        posicion_x: entrada.posicion_x,
        posicion_y: entrada.posicion_y,
        elemento_html: entrada.elemento_html?.trim() || null,
        texto_elemento: entrada.texto_elemento?.trim() || null,
        pagina_url: entrada.pagina_url?.trim() || null,
      }),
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
        'guardar los cambios del paso'
      )
    );
  }

  const filas = (await respuesta.json()) as PasoTutorial[];
  if (filas.length !== 1) {
    throw new Error(
      'No se modificó el paso. Solo el autor puede editar pasos de un tutorial en Borrador.'
    );
  }

  return filas[0];
}

export async function eliminarPasoTutorial(pasoId: number): Promise<void> {
  const encabezados = await construirEncabezados();
  encabezados.Prefer = 'return=representation';

  const respuesta = await fetch(
    `${URL_BASE}/rest/v1/pasos_tutorial?id=eq.${pasoId}&select=id`,
    {
      method: 'DELETE',
      headers: encabezados,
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
        'eliminar el paso'
      )
    );
  }

  const eliminados = (await respuesta.json()) as { id: number }[];
  if (eliminados.length !== 1) {
    throw new Error(
      'No se pudo eliminar el paso. Verifique que el tutorial siga en estado Borrador.'
    );
  }
}

export async function intercambiarOrdenPasos(
  pasoIdA: number,
  pasoIdB: number
): Promise<void> {
  const encabezados = await construirEncabezados(true);

  const respuesta = await fetch(
    `${URL_BASE}/rest/v1/rpc/intercambiar_orden_pasos`,
    {
      method: 'POST',
      headers: encabezados,
      body: JSON.stringify({
        p_paso_a: pasoIdA,
        p_paso_b: pasoIdB,
      }),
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
        'cambiar el orden de los pasos'
      )
    );
  }
}
