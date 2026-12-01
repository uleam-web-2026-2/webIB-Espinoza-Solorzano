import { traducirRespuestaHttp } from './errores';
import { supabase } from './supabase';
import type {
  RespuestaRegistroRevision,
  ResultadoRevision,
  Revision,
} from './tipos';
export {
  validarDictamenRevision,
  type ErroresValidacionRevision,
} from './validaciones';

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

// Consultar el historial de revisiones de un tutorial (visible para Revisor o Creador autor).
export async function listarRevisionesTutorial(
  tutorialId: number
): Promise<Revision[]> {
  const encabezados = await construirEncabezados();

  const url =
    `${URL_BASE}/rest/v1/revisiones` +
    `?tutorial_id=eq.${tutorialId}` +
    `&select=*&order=fecha_revision.desc`;

  const respuesta = await fetch(url, {
    method: 'GET',
    headers: encabezados,
  });

  if (!respuesta.ok) {
    // Si aún no se aplicó la migración SQL de revisiones (401/403), devolver vacío sin romper el detalle.
    if (respuesta.status === 401 || respuesta.status === 403) {
      return [];
    }

    const detalle = (await respuesta.json().catch(() => null)) as {
      message?: string;
    } | null;

    throw new Error(
      traducirRespuestaHttp(
        respuesta.status,
        detalle?.message,
        'consultar el historial de revisiones'
      )
    );
  }

  return (await respuesta.json()) as Revision[];
}

// Registrar dictamen y actualizar estado en una sola transacción mediante RPC en PostgreSQL.
export async function registrarRevisionTutorial(
  tutorialId: number,
  resultado: ResultadoRevision,
  observaciones: string
): Promise<RespuestaRegistroRevision> {
  const encabezados = await construirEncabezados(true);

  const respuesta = await fetch(
    `${URL_BASE}/rest/v1/rpc/registrar_revision_tutorial`,
    {
      method: 'POST',
      headers: encabezados,
      body: JSON.stringify({
        p_tutorial_id: tutorialId,
        p_resultado: resultado,
        p_observaciones: observaciones.trim() || null,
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
        'registrar la revisión del tutorial'
      )
    );
  }

  return (await respuesta.json()) as RespuestaRegistroRevision;
}
