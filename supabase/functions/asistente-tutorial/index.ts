declare const Deno: {
  env: {
    get(key: string): string | undefined;
  };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const CABECERAS_CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MODELO_POR_DEFECTO = 'gemini-3.5-flash-lite';
const LARGO_MINIMO_IDEA = 5;
const LARGO_MAXIMO_IDEA = 600;

interface RespuestaSugerencia {
  titulo: string;
  descripcion: string;
}

function responderJson(cuerpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: {
      ...CABECERAS_CORS,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

async function verificarCuentaCreadora(req: Request): Promise<Response | null> {
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get('Authorization') ?? '')?.[1];
  const pedirSesion = () => responderJson(
    { error: 'Inicia sesión para usar el asistente de IA.' }, 401
  );
  if (!token) return pedirSesion();

  try {
    const url = Deno.env.get('SUPABASE_URL');
    const claves = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}');
    const apikey = claves?.default || Deno.env.get('SUPABASE_ANON_KEY');
    if (!url || typeof apikey !== 'string' || !apikey) {
      return responderJson({ error: 'No se pudo comprobar la sesión del asistente.' }, 503);
    }

    const opciones = {
      headers: { apikey, Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    };
    const identidad = await fetch(new URL('/auth/v1/user', url), opciones);
    if (identidad.status === 401 || identidad.status === 403) return pedirSesion();
    if (!identidad.ok) {
      return responderJson({ error: 'No se pudo comprobar la sesión del asistente.' }, 503);
    }
    const usuario = await identidad.json() as { id?: string };
    if (typeof usuario.id !== 'string' || !usuario.id) return pedirSesion();

    // La misma sesión consulta su perfil bajo las políticas de usuarios de TutorHub.
    const perfilUrl = new URL('/rest/v1/usuarios', url);
    perfilUrl.searchParams.set('select', 'rol');
    perfilUrl.searchParams.set('auth_user_id', `eq.${usuario.id}`);
    const respuesta = await fetch(perfilUrl, opciones);
    if (respuesta.status === 401) return pedirSesion();
    if (!respuesta.ok) {
      return responderJson({ error: 'No se pudo comprobar el rol de la cuenta.' }, 503);
    }
    const perfiles = await respuesta.json();
    if (!Array.isArray(perfiles) || perfiles.length !== 1 || perfiles[0]?.rol !== 'Creador') {
      return responderJson({ error: 'El asistente está disponible para cuentas con rol Creador.' }, 403);
    }
    return null;
  } catch {
    return responderJson({ error: 'No se pudo comprobar la sesión del asistente.' }, 503);
  }
}

function extraerSugerencia(texto: string): RespuestaSugerencia | null {
  const limpio = texto
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  try {
    const datos = JSON.parse(limpio) as Record<string, unknown>;
    const titulo = typeof datos.titulo === 'string' ? datos.titulo.trim() : '';
    const descripcion =
      typeof datos.descripcion === 'string' ? datos.descripcion.trim() : '';

    if (!titulo || !descripcion) {
      return null;
    }

    return {
      titulo: titulo.slice(0, 120),
      descripcion: descripcion.slice(0, 400),
    };
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CABECERAS_CORS });
  }

  if (req.method !== 'POST') {
    return responderJson(
      { error: 'Método no permitido. Use POST para solicitar una sugerencia.' },
      405
    );
  }

  const denegada = await verificarCuentaCreadora(req);
  if (denegada) return denegada;

  let cuerpo: unknown;
  try {
    cuerpo = await req.json();
  } catch {
    return responderJson(
      { error: 'La solicitud debe enviarse en formato JSON válido.' },
      400
    );
  }

  const idea =
    cuerpo &&
    typeof cuerpo === 'object' &&
    typeof (cuerpo as Record<string, unknown>).idea === 'string'
      ? (cuerpo as Record<string, string>).idea.trim()
      : '';

  if (idea.length < LARGO_MINIMO_IDEA) {
    return responderJson(
      {
        error:
          'Describe brevemente qué quieres enseñar (al menos 5 caracteres) antes de pedir una sugerencia.',
      },
      400
    );
  }

  if (idea.length > LARGO_MAXIMO_IDEA) {
    return responderJson(
      {
        error: `La idea no puede superar los ${LARGO_MAXIMO_IDEA} caracteres.`,
      },
      400
    );
  }

  const claveApi = Deno.env.get('GEMINI_API_KEY')?.trim();
  if (!claveApi) {
    return responderJson(
      {
        error:
          'El asistente de IA aún no está configurado en el servidor. Puedes completar el formulario manualmente.',
      },
      503
    );
  }

  const modelo = Deno.env.get('GEMINI_MODEL')?.trim() || MODELO_POR_DEFECTO;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    modelo
  )}:generateContent`;

  const prompt = [
    'Eres un asistente de redacción para TutorHub, una plataforma universitaria de tutoriales técnicos paso a paso.',
    'A partir de la idea del creador, propón un título claro y una descripción breve en español neutro.',
    'Devuelve exclusivamente un objeto JSON válido con exactamente estas dos claves: "titulo" y "descripcion".',
    'Reglas:',
    '- "titulo": claro, específico y concreto (máximo 90 caracteres, sin comillas ni prefijos como "Título:").',
    '- "descripcion": resumen útil de 1 o 2 frases explicando qué aprenderá el estudiante (máximo 260 caracteres).',
    '- No incluyas formato Markdown, listas ni texto fuera del JSON.',
    '',
    `Idea del creador: ${idea}`,
  ].join('\n');

  try {
    const respuestaGemini = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': claveApi,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!respuestaGemini.ok) {
      return responderJson(
        {
          error:
            'El servicio de sugerencias no respondió correctamente. Puedes completar el tutorial manualmente.',
        },
        502
      );
    }

    const payload = (await respuestaGemini.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const textoGenerado =
      payload.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('') ?? '';

    const sugerencia = extraerSugerencia(textoGenerado);

    if (!sugerencia) {
      return responderJson(
        {
          error:
            'No se pudo interpretar la sugerencia generada. Inténtalo nuevamente o completa los campos manualmente.',
        },
        502
      );
    }

    return responderJson(sugerencia, 200);
  } catch {
    return responderJson(
      {
        error:
          'No fue posible conectar con el servicio de IA en este momento. Puedes completar el tutorial manualmente.',
      },
      503
    );
  }
});
