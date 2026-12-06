import { traducirRespuestaHttp } from './errores';
import { supabase } from './supabase';
import type {
  RespuestaRegistroRevision,
  DictamenRevision,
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
    cache: 'no-store',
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
        'consultar el historial de revisiones'
      )
    );
  }

  return (await respuesta.json()) as Revision[];
}

// Registrar dictamen y actualizar estado en una sola transacción mediante RPC en PostgreSQL.
export async function registrarRevisionTutorial(
  tutorialId: number,
  resultado: DictamenRevision,
  observaciones: string,
  fechaEsperada: string | null
): Promise<RespuestaRegistroRevision> {
  return enviarRevision('registrar_revision_tutorial', {
    p_tutorial_id: tutorialId,
    p_resultado: resultado,
    p_fecha_esperada: fechaEsperada,
    p_observaciones: observaciones.trim() || null,
  }, 'registrar la revisión del tutorial');
}

export async function registrarBajaTutorial(
  tutorialId: number,
  motivo: string,
  fechaEsperada: string | null
): Promise<RespuestaRegistroRevision> {
  return enviarRevision('registrar_baja_tutorial', {
    p_tutorial_id: tutorialId,
    p_fecha_esperada: fechaEsperada,
    p_observaciones: motivo.trim(),
  }, 'dar de baja el tutorial');
}

async function enviarRevision(
  funcion: string,
  datos: Record<string, number | string | null>,
  accion: string
): Promise<RespuestaRegistroRevision> {
  const encabezados = await construirEncabezados(true);

  const respuesta = await fetch(
    `${URL_BASE}/rest/v1/rpc/${funcion}`,
    {
      method: 'POST',
      headers: encabezados,
      body: JSON.stringify(datos),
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
        accion
      )
    );
  }

  return (await respuesta.json()) as RespuestaRegistroRevision;
}
