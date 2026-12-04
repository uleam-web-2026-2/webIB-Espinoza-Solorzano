import test from 'node:test';
import assert from 'node:assert/strict';
import { puedeCambiar } from '../../src/estado.ts';
import { validarDatosPaso, validarDictamenRevision, obtenerUrlSegura, coincideOrigenConfiable, extraerObjetoBucket } from '../../src/validaciones.ts';
import { traducirRespuestaHttp, traducirErrorUsuario } from '../../src/errores.ts';
import { recibirCupon, leerCupon, gastarCupon, registrarLlegadaEmbudo } from '../../src/cupon.ts';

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
  assert.equal(extraerObjetoBucket('/capturas-tutoriales/10/paso-1.webp'), '10/paso-1.webp');
  assert.equal(extraerObjetoBucket('/icono-512.png'), null);
  assert.equal(extraerObjetoBucket('https://ejemplo.invalid/img.png'), null);
  assert.equal(extraerObjetoBucket('/capturas-tutoriales/../secreto.webp'), null);
  assert.equal(extraerObjetoBucket('/capturas-tutoriales/0/paso.webp'), null);
  assert.equal(coincideOrigenConfiable('https://uno.invalid/r', 'https://dos.invalid'), false);
  assert.ok(validarDictamenRevision('Devuelto',' ').observaciones);
  assert.deepEqual(validarDictamenRevision('Aprobado',''), {});
});
test('errores de red, permisos y configuración se distinguen', () => {
  assert.match(traducirErrorUsuario(new TypeError('Failed to fetch'),'Error'), /conexión/);
  assert.match(traducirRespuestaHttp(403,'permission denied for table pasos_tutorial','consultar'), /permisos/);
  assert.match(traducirRespuestaHttp(404,'Could not find the function public.guardar_paso_tutorial','guardar'), /RPC|habilitada/);
  assert.match(traducirRespuestaHttp(400,'Revise el cupón: el código indicado es desconocido.','registrar el pago'), /cupón/);
  assert.match(traducirRespuestaHttp(400,'Revise el importe: el monto del pago no coincide con el total del pedido.','registrar el pago'), /importe/);
});
test('cupón BIENVENIDA10 y dos visitas del mismo usuario registran llegadas distintas', async () => {
  const almacen = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => (almacen.has(k) ? almacen.get(k) : null),
    setItem: (k, v) => almacen.set(k, String(v)),
    removeItem: (k) => almacen.delete(k),
  };
  let tipoNav = 'navigate';
  globalThis.performance = { getEntriesByType: () => [{ type: tipoNav }] };

  globalThis.window = { location: { search: '?ref=instagram' } };
  const visita1 = recibirCupon();
  assert.equal(visita1?.codigo, 'BIENVENIDA10');
  assert.equal(visita1?.origen, 'instagram');

  tipoNav = 'reload';
  const recarga = recibirCupon();
  assert.equal(recarga?.fechaLlegada, visita1?.fechaLlegada);

  tipoNav = 'navigate';
  globalThis.window = { location: { search: '?ref=tiktok' } };
  const visita2 = recibirCupon();
  assert.equal(visita2?.origen, 'tiktok');
  assert.notEqual(visita2?.fechaLlegada, visita1?.fechaLlegada);
  assert.ok(Date.parse(visita2.fechaLlegada) > Date.parse(visita1.fechaLlegada));

  const enviadas = [];
  const fetchOrig = globalThis.fetch;
  globalThis.fetch = async (url, init) => { enviadas.push({ url, body: JSON.parse(init.body) }); return { ok: true }; };
  try {
    await registrarLlegadaEmbudo('https://ejemplo.invalid', 'k', 't', 42, visita1);
    await registrarLlegadaEmbudo('https://ejemplo.invalid', 'k', 't', 42, visita2);
  } finally {
    globalThis.fetch = fetchOrig;
  }
  assert.equal(enviadas.length, 2);
  assert.match(enviadas[0].url, /on_conflict=usuario_id,fecha_llegada/);
  assert.notEqual(enviadas[0].body.fecha_llegada, enviadas[1].body.fecha_llegada);

  gastarCupon();
  assert.equal(leerCupon(), null);
});
