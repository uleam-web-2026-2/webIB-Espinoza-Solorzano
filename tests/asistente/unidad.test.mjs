import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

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
const rutaPrivacidad = new URL('../../src/Privacidad.svelte', import.meta.url);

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

  it('Privacidad.svelte incluye el encabezado literal «Inteligencia artificial»', () => {
    const codigo = readFileSync(rutaPrivacidad, 'utf8');
    assert.match(codigo, /<h2[^>]*>Inteligencia artificial<\/h2>/);
    assert.match(codigo, /Generar sugerencia/);
    assert.match(codigo, /Google Gemini/);
  });
});