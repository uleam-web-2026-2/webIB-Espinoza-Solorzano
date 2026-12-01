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
        'cargar los pasos del tutorial'
      )
    );
  }

  return (await respuesta.json()) as PasoTutorial[];
}

export async function guardarPasoTutorial(
  tutorialId: number,
  pasoId: number | null,
  entrada: EntradaPasoTutorial
): Promise<PasoTutorial> {
  const { data, error, status } = await supabase.rpc('guardar_paso_tutorial', {
    p_tutorial_id: tutorialId,
    p_paso_id: pasoId,
    p_instruccion: entrada.instruccion.trim(),
    p_captura_url: entrada.captura_url.trim(),
    p_posicion_x: entrada.posicion_x,
    p_posicion_y: entrada.posicion_y,
    p_elemento_html: entrada.elemento_html,
    p_texto_elemento: entrada.texto_elemento,
    p_pagina_url: entrada.pagina_url,
  });
  if (error) throw new Error(traducirRespuestaHttp(status, error.message, 'guardar el paso'));
  return data as PasoTutorial;
}

export async function eliminarPasoTutorial(tutorialId: number, pasoId: number): Promise<void> {
  const { error, status } = await supabase.rpc('eliminar_paso_tutorial', {
    p_tutorial_id: tutorialId, p_paso_id: pasoId,
  });
  if (error) throw new Error(traducirRespuestaHttp(status, error.message, 'eliminar el paso'));
}

export async function intercambiarOrdenPasos(tutorialId: number, pasoA: number, pasoB: number): Promise<void> {
  const { error, status } = await supabase.rpc('intercambiar_orden_pasos', {
    p_tutorial_id: tutorialId, p_paso_a: pasoA, p_paso_b: pasoB,
  });
  if (error) throw new Error(traducirRespuestaHttp(status, error.message, 'cambiar el orden de los pasos'));
}
