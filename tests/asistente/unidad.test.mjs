import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import ts from 'typescript';
import { createServer } from 'vite';

const rutaFuncion = new URL(
  '../../supabase/functions/asistente-tutorial/index.ts',
  import.meta.url
);
const rutaCliente = new URL('../../src/asistente.ts', import.meta.url);
const rutaComponente = new URL(
  '../../src/AsistenteTutorial.svelte',
  import.meta.url
);
const rutaFormulario = new URL('../../src/Formulario.svelte', import.meta.url);

describe('Asistente de IA — contrato y seguridad', () => {
  it('la Edge Function lee GEMINI_API_KEY desde secretos de Deno y no expone claves', () => {
    const codigo = readFileSync(rutaFuncion, 'utf8');
    assert.match(codigo, /Deno\.env\.get\(['"]GEMINI_API_KEY['"]\)/);
    assert.match(codigo, /x-goog-api-key/);
    assert.doesNotMatch(codigo, /AIza[0-9A-Za-z_-]{20,}/);
  });

  it('el cliente llama exclusivamente a /functions/v1/asistente-tutorial y no usa GEMINI_API_KEY', () => {
    const codigo = readFileSync(rutaCliente, 'utf8');
    assert.match(codigo, /\/functions\/v1\/asistente-tutorial/);
    assert.doesNotMatch(codigo, /GEMINI_API_KEY/);
    assert.doesNotMatch(codigo, /generativelanguage\.googleapis\.com/);
    assert.match(codigo, /if \(!session\?\.access_token\)/);
    assert.doesNotMatch(codigo, /access_token\s*\?\?/);
  });

  it('el componente pide confirmación antes de reemplazar contenido existente y degrada con aviso', () => {
    const codigo = readFileSync(rutaComponente, 'utf8');
    assert.match(codigo, /Generar sugerencia/);
    assert.match(codigo, /confirmarReemplazo/);
    assert.match(codigo, /Descartar propuesta/);
    assert.match(codigo, /role="alert"/);
  });

  it('Formulario.svelte integra AsistenteTutorial sin guardar automáticamente', () => {
    const codigo = readFileSync(rutaFormulario, 'utf8');
    assert.match(codigo, /<AsistenteTutorial/);
    assert.match(codigo, /onAplicar=\{aplicarSugerencia\}/);
    assert.match(codigo, /function aplicarSugerencia/);
  });

  it('el aviso renderiza el encabezado «Inteligencia artificial» y explica el uso de Gemini', async () => {
    const servidor = await createServer({
      root: fileURLToPath(new URL('../../', import.meta.url)),
      configFile: false,
      plugins: [svelte()],
      server: { middlewareMode: true, watch: null, ws: false },
      appType: 'custom',
    });

    try {
      const { render } = await servidor.ssrLoadModule('svelte/server');
      const { default: Privacidad } = await servidor.ssrLoadModule('/src/Privacidad.svelte');
      const { body } = render(Privacidad);

      assert.match(body, /<h2\b[^>]*>\s*Inteligencia artificial\s*<\/h2>/);
      assert.match(body, /Generar sugerencia/);
      assert.match(body, /Google Gemini/);
      assert.match(body, /nivel gratuito de la API de Gemini[^<]*mejorar sus productos/);
    } finally {
      await servidor.close();
    }
  });
});

const codigoFuncion = ts.transpileModule(readFileSync(rutaFuncion, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022 },
}).outputText;

async function ejecutarFuncion({ token, metodo = 'POST', responder } = {}) {
  const entorno = {
    SUPABASE_URL: 'https://supabase.example.invalid',
    SUPABASE_PUBLISHABLE_KEYS: '{"default":"publica-de-prueba"}',
    GEMINI_API_KEY: 'secreto-de-prueba',
  };
  const llamadas = [];
  let manejarSolicitud;
  runInNewContext(codigoFuncion, {
    Deno: {
      env: { get: (clave) => entorno[clave] },
      serve: (accion) => { manejarSolicitud = accion; },
    },
    Request, Response, URL, AbortSignal,
    fetch: (direccion, opciones) => {
      const ruta = new URL(direccion);
      llamadas.push(ruta.pathname);
      return responder(ruta, opciones);
    },
  });

  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const body = metodo === 'POST' ? '{"idea":"Cómo usar una hoja de cálculo"}' : undefined;
  const respuesta = await manejarSolicitud(new Request('https://funcion.example.invalid', { headers, method: metodo, body }));
  return { respuesta, llamadas };
}

describe('Asistente de IA - autorización de la función', () => {
  it('permite la consulta previa del navegador y rechaza una solicitud sin sesión sin hacer llamadas', async () => {
    const preflight = await ejecutarFuncion({ metodo: 'OPTIONS' });
    assert.equal(preflight.respuesta.status, 204);
    assert.deepEqual(preflight.llamadas, []);
    const { respuesta, llamadas } = await ejecutarFuncion();
    assert.equal(respuesta.status, 401);
    assert.deepEqual(llamadas, []);
  });

  it('rechaza un token inválido o vencido antes de consultar el perfil o Gemini', async () => {
    const { respuesta, llamadas } = await ejecutarFuncion({
      token: 'sesion-vencida',
      responder: () => new Response(null, { status: 401 }),
    });
    assert.equal(respuesta.status, 401);
    assert.deepEqual(llamadas, ['/auth/v1/user']);
  });

  for (const perfiles of [[], [{ rol: 'Revisor' }]]) {
    it(`rechaza una sesión ${perfiles.length ? 'de revisor' : 'sin perfil'} antes de llamar a Gemini`, async () => {
      const { respuesta, llamadas } = await ejecutarFuncion({
        token: 'sesion-de-prueba',
        responder: (url) => url.pathname === '/auth/v1/user'
          ? Response.json({ id: 'usuario-de-prueba', user_metadata: { rol: 'Creador' } })
          : Response.json(perfiles),
      });
      assert.equal(respuesta.status, 403);
      assert.deepEqual(llamadas, ['/auth/v1/user', '/rest/v1/usuarios']);
    });
  }

  it('no llama a Gemini si Supabase no puede comprobar la sesión', async () => {
    const { respuesta, llamadas } = await ejecutarFuncion({
      token: 'sesion-de-prueba',
      responder: () => { throw new Error('Servicio no disponible'); },
    });
    assert.equal(respuesta.status, 503);
    assert.deepEqual(llamadas, ['/auth/v1/user']);
  });

  it('genera una sugerencia solo para el creador verificado con su propia sesión', async () => {
    const { respuesta, llamadas } = await ejecutarFuncion({
      token: 'sesion-de-prueba',
      responder: (url, opciones) => {
        if (url.hostname === 'supabase.example.invalid') {
          assert.equal(opciones.headers.Authorization, 'Bearer sesion-de-prueba');
          assert.equal(opciones.headers.apikey, 'publica-de-prueba');
          if (url.pathname === '/auth/v1/user') return Response.json({ id: 'usuario-de-prueba' });
          assert.equal(url.searchParams.get('auth_user_id'), 'eq.usuario-de-prueba');
          return Response.json([{ rol: 'Creador' }]);
        }
        assert.equal(url.hostname, 'generativelanguage.googleapis.com');
        assert.equal(opciones.headers['x-goog-api-key'], 'secreto-de-prueba');
        assert.equal(opciones.headers.Authorization, undefined);
        return Response.json({
          candidates: [{ content: { parts: [{ text: '{"titulo":"Hojas de cálculo","descripcion":"Aprende a usar fórmulas."}' }] } }],
        });
      },
    });
    assert.equal(respuesta.status, 200);
    assert.deepEqual(await respuesta.json(), { titulo: 'Hojas de cálculo', descripcion: 'Aprende a usar fórmulas.' });
    assert.equal(llamadas.length, 3);
  });
});