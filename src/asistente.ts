import { supabase } from './supabase';

export interface SugerenciaTutorial {
  titulo: string;
  descripcion: string;
}

export const LARGO_MINIMO_IDEA = 5;
export const LARGO_MAXIMO_IDEA = 600;

const MENSAJE_FALLO_ASISTENTE =
  'El asistente de IA no está disponible en este momento. Puedes completar y guardar el tutorial manualmente.';

export function validarIdeaAsistente(idea: string): string {
  const texto = idea.trim();

  if (texto.length === 0) {
    return 'Escribe en tus palabras qué quieres enseñar antes de pedir una sugerencia.';
  }

  if (texto.length < LARGO_MINIMO_IDEA) {
    return `Describe tu idea con al menos ${LARGO_MINIMO_IDEA} caracteres para generar una mejor sugerencia.`;
  }

  if (texto.length > LARGO_MAXIMO_IDEA) {
    return `La idea no puede superar los ${LARGO_MAXIMO_IDEA} caracteres.`;
  }

  return '';
}

export function interpretarSugerenciaAsistente(
  datos: unknown
): SugerenciaTutorial | null {
  if (!datos || typeof datos !== 'object') {
    return null;
  }

  const registro = datos as Record<string, unknown>;
  const titulo =
    typeof registro.titulo === 'string' ? registro.titulo.trim() : '';
  const descripcion =
    typeof registro.descripcion === 'string' ? registro.descripcion.trim() : '';

  if (!titulo || !descripcion) {
    return null;
  }

  return { titulo, descripcion };
}

export async function solicitarSugerenciaTutorial(
  idea: string,
  signal?: AbortSignal
): Promise<SugerenciaTutorial> {
  const errorValidacion = validarIdeaAsistente(idea);
  if (errorValidacion) {
    throw new Error(errorValidacion);
  }

  const urlBase = import.meta.env.VITE_SUPABASE_URL;
  const clavePublica = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!urlBase || !clavePublica) {
    throw new Error(MENSAJE_FALLO_ASISTENTE);
  }

  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('Inicia sesión para usar el asistente de IA.');
  }

  const encabezados: Record<string, string> = {
    apikey: clavePublica,
    'Content-Type': 'application/json',
    Authorization: `Bearer ${session.access_token}`,
  };

  let respuesta: Response;

  try {
    respuesta = await fetch(`${urlBase}/functions/v1/asistente-tutorial`, {
      method: 'POST',
      headers: encabezados,
      body: JSON.stringify({ idea: idea.trim() }),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new Error(MENSAJE_FALLO_ASISTENTE);
  }

  const cuerpo = (await respuesta.json().catch(() => null)) as
    | { error?: unknown }
    | null;

  if (!respuesta.ok) {
    const mensajeServidor =
      typeof cuerpo?.error === 'string' && cuerpo.error.trim() !== ''
        ? cuerpo.error.trim()
        : MENSAJE_FALLO_ASISTENTE;
    throw new Error(mensajeServidor);
  }

  const sugerencia = interpretarSugerenciaAsistente(cuerpo);
  if (!sugerencia) {
    throw new Error(
      'La respuesta del asistente llegó incompleta. Puedes intentarlo de nuevo o completar los campos manualmente.'
    );
  }

  return sugerencia;
}
