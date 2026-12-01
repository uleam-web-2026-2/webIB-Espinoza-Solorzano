import test from 'node:test';
import assert from 'node:assert/strict';
import { puedeCambiar } from '../../src/estado.ts';
import { validarDatosPaso, validarDictamenRevision, obtenerUrlSegura, coincideOrigenConfiable } from '../../src/validaciones.ts';
import { traducirRespuestaHttp, traducirErrorUsuario } from '../../src/errores.ts';

test('máquina de estados completa de Creador y Revisor', () => {
  const estados = ['borrador','en_revision','publicado'];
  for (const rol of ['Creador','Revisor']) {
    for (const origen of estados) for (const destino of estados) {
      const permitido = rol === 'Creador' ? origen === 'borrador' && destino === 'en_revision' :
        origen === 'en_revision' && ['borrador','publicado'].includes(destino);
      assert.equal(puedeCambiar(origen,destino,rol), permitido);
    }
  }
});
test('pasos, referencias y observaciones', () => {
  const paso = { instruccion: 'Abrir', captura_url: '/icono-192.png', posicion_x: '0', posicion_y: '1', pagina_url: '' };
  assert.deepEqual(validarDatosPaso(paso), {});
  assert.deepEqual(validarDatosPaso({...paso,posicion_x: 0,posicion_y: 0.35}), {});
  assert.ok(validarDatosPaso({...paso,posicion_x: undefined}).posicion_x);
  assert.ok(validarDatosPaso({...paso, posicion_x: '2'}).posicion_x);
  assert.equal(obtenerUrlSegura('//externo.invalid'), null);
  assert.equal(coincideOrigenConfiable('https://uno.invalid/r', 'https://dos.invalid'), false);
  assert.ok(validarDictamenRevision('Devuelto',' ').observaciones);
  assert.deepEqual(validarDictamenRevision('Aprobado',''), {});
});
test('errores de red, permisos y configuración se distinguen', () => {
  assert.match(traducirErrorUsuario(new TypeError('Failed to fetch'),'Error'), /conexión/);
  assert.match(traducirRespuestaHttp(403,'permission denied for table pasos_tutorial','consultar'), /permisos/);
  assert.match(traducirRespuestaHttp(404,'Could not find the function public.guardar_paso_tutorial','guardar'), /RPC|habilitada/);
});
