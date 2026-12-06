"""Prueba de aceptación local del módulo de pago por paquete propio (Playwright + Chromium + modulo-pago real)."""
import json
import os
import subprocess
import tempfile
import threading
import urllib.error
import urllib.request
import zipfile
from contextlib import contextmanager
from functools import partial
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from uuid import UUID

from playwright.sync_api import expect, sync_playwright

RAIZ = Path(__file__).resolve().parents[1]
MODULO_DIST = RAIZ / 'modulo-pago' / 'dist'
PAQUETE_ZIP = RAIZ / 'docs' / 'hito3' / 'paquetes_ejemplo' / 'paquete-practica-git-vscode.zip'
FECHA = '2026-12-02T17:45:00Z'


class EstadoSimulado:
    tutorial = {
        'id': 10,
        'titulo': 'Configuración de Git y control de versiones en VS Code',
        'descripcion': 'Guía gratuita paso a paso para configurar Git en VS Code.',
        'formato': 'paso-a-paso',
        'estado': 'publicado',
        'fecha_creacion': FECHA,
        'fecha_actualizacion': FECHA,
        'autor_id': 99,
        'categoria_id': 1,
        'categorias': {'nombre': 'Herramientas'},
    }
    pasos = [
        {
            'id': 1,
            'tutorial_id': 10,
            'orden': 1,
            'instruccion': 'Abre la terminal integrada en VS Code.',
            'captura_url': '/icono-512.png',
            'posicion_x': 0.5,
            'posicion_y': 0.5,
            'elemento_html': 'button',
            'texto_elemento': 'Terminal',
            'pagina_url': None,
        }
    ]
    paquete = {
        'id': 1,
        'tutorial_id': 10,
        'titulo': 'Paquete de práctica: Git y VS Code paso a paso',
        'descripcion': 'Material descargable complementario para practicar el tutorial por tu cuenta.',
        'incluye': [
            '3 ejercicios guiados con comandos reales de Git local',
            'Plantilla .gitignore lista para proyectos web',
            'Lista de verificación para validar tu primer repositorio',
        ],
        'costo': 10.00,
        'archivo_objeto': '10/paquete-practica-git-vscode.zip',
        'nombre_descarga': 'paquete-practica-git-vscode.zip',
        'fecha_creacion': FECHA,
    }
    pedidos: list[dict] = []
    eventos_embudo: list[dict] = []
    siguiente_pedido_id = 1
    siguiente_evento_id = 1


def usuario_desde_auth(auth_header: str) -> int | None:
    if auth_header.endswith('token-ana'):
        return 1
    if auth_header.endswith('token-luis'):
        return 2
    return None


class API(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def enviar_json(self, datos, status=200):
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,OPTIONS,PATCH,DELETE')
        self.send_header('Vary', 'Origin')
        self.end_headers()
        if status != 204:
            self.wfile.write(json.dumps(datos, ensure_ascii=False).encode())

    def do_OPTIONS(self):
        self.enviar_json(None, 204)

    def do_PATCH(self):
        url = urlsplit(self.path)
        if url.path == '/rest/v1/eventos_embudo':
            self.enviar_json({'message': 'permission denied for table eventos_embudo'}, 403)
            return
        self.enviar_json({'message': 'Operación no soportada'}, 404)

    def do_POST(self):
        url = urlsplit(self.path)
        largo = int(self.headers.get('Content-Length', '0'))
        cuerpo = self.rfile.read(largo) if largo > 0 else b''
        uid = usuario_desde_auth(self.headers.get('Authorization', ''))

        if url.path == '/auth/v1/token':
            datos = json.loads(cuerpo)
            es_luis = datos['email'] == 'luis@example.invalid'
            user_id = 2 if es_luis else 1
            user = {
                'id': str(UUID(int=user_id)),
                'email': datos['email'],
                'aud': 'authenticated',
                'role': 'authenticated',
                'app_metadata': {},
                'user_metadata': {},
                'created_at': FECHA,
            }
            self.enviar_json({
                'user': user,
                'access_token': 'token-luis' if es_luis else 'token-ana',
                'refresh_token': 'fixture',
                'token_type': 'bearer',
                'expires_in': 3600,
            })
            return

        if url.path == '/auth/v1/logout':
            self.enviar_json(None, 204)
            return

        if url.path == '/rest/v1/eventos_embudo':
            if uid is None:
                self.enviar_json({'message': 'unauthorized'}, 401)
                return
            datos = json.loads(cuerpo)
            ya_existe = any(
                e['usuario_id'] == uid and e['fecha_llegada'] == datos.get('fecha_llegada')
                for e in EstadoSimulado.eventos_embudo
            )
            if not ya_existe:
                EstadoSimulado.eventos_embudo.append({
                    'id': EstadoSimulado.siguiente_evento_id,
                    'usuario_id': uid,
                    'origen': datos['origen'],
                    'cupon': datos['cupon'],
                    'fecha_llegada': datos['fecha_llegada'],
                    'fecha_operacion': None,
                    'pedido': None,
                    'referencia_pago': None,
                })
                EstadoSimulado.siguiente_evento_id += 1
            self.enviar_json(None, 201)
            return

        if url.path.startswith('/storage/v1/object/sign/paquetes-practica/'):
            if uid is None:
                self.enviar_json({'message': 'No autorizado'}, 401)
                return
            objeto = url.path.removeprefix('/storage/v1/object/sign/paquetes-practica/')
            if objeto != EstadoSimulado.paquete['archivo_objeto']:
                self.enviar_json({'message': 'Not found'}, 404)
                return
            pagado = any(
                p['usuario_id'] == uid and p['paquete_id'] == 1 and p['estado'] == 'pagado'
                for p in EstadoSimulado.pedidos
            )
            if not pagado:
                self.enviar_json({'message': 'permission denied'}, 403)
                return
            self.enviar_json({'signedURL': f'/object/sign/paquetes-practica/{objeto}?token=ok-{uid}'})
            return

        if '/rest/v1/rpc/' in url.path:
            funcion = url.path.rsplit('/', 1)[-1]
            params = json.loads(cuerpo)
            if uid is None:
                self.enviar_json({'message': 'permission denied'}, 401)
                return

            if funcion == 'preparar_pedido_paquete':
                pid = params['p_paquete_id']
                llegada = params.get('p_llegada')
                existente = next(
                    (p for p in EstadoSimulado.pedidos if p['usuario_id'] == uid and p['paquete_id'] == pid),
                    None,
                )
                if existente is None:
                    existente = {
                        'id': EstadoSimulado.siguiente_pedido_id,
                        'usuario_id': uid,
                        'paquete_id': pid,
                        'estado': 'pendiente',
                        'monto_base': EstadoSimulado.paquete['costo'],
                        'monto_pagado': None,
                        'cupon': None,
                        'referencia_pago': None,
                        'llegada_origen': llegada,
                        'fecha_creacion': FECHA,
                        'fecha_pago': None,
                    }
                    EstadoSimulado.siguiente_pedido_id += 1
                    EstadoSimulado.pedidos.append(existente)
                elif existente['estado'] == 'pendiente' and llegada:
                    previa = existente.get('llegada_origen')
                    existente['llegada_origen'] = max(previa, llegada) if previa else llegada
                self.enviar_json({**existente, 'primer_pago_disponible': not any(p['usuario_id'] == uid and p['estado'] == 'pagado' for p in EstadoSimulado.pedidos)})
                return

            if funcion == 'registrar_pago_paquete':
                ped_id = params['p_pedido_id']
                pedido = next((p for p in EstadoSimulado.pedidos if p['id'] == ped_id and p['usuario_id'] == uid), None)
                if pedido is None:
                    self.enviar_json({'message': 'No se encontró el pedido en su cuenta.'}, 403)
                    return

                ref = str(params.get('p_referencia') or '').strip()
                if len(ref) < 3 or len(ref) > 80:
                    self.enviar_json({'code': '22023', 'message': 'Indique una referencia de pago válida.'}, 400)
                    return

                cupon_raw = str(params.get('p_cupon') or '').strip().upper()
                cupon_limpio = cupon_raw or None
                monto_pagado = params.get('p_monto_pagado')
                if not isinstance(monto_pagado, (int, float)):
                    self.enviar_json(
                        {'code': '22023', 'message': 'Revise el importe: el monto del pago no coincide con el total del pedido.'},
                        400,
                    )
                    return

                total = round(float(pedido['monto_base']), 2)
                if cupon_limpio == 'BIENVENIDA10':
                    total = round(total - round(total * 0.10, 2), 2)
                elif cupon_limpio is not None:
                    self.enviar_json(
                        {'code': '22023', 'message': 'Revise el cupón: el código indicado es desconocido.'},
                        400,
                    )
                    return

                if round(float(monto_pagado), 6) != total:
                    self.enviar_json(
                        {'code': '22023', 'message': 'Revise el importe: el monto del pago no coincide con el total del pedido.'},
                        400,
                    )
                    return

                if pedido['estado'] == 'pagado':
                    self.enviar_json(pedido)
                    return

                pedido['estado'] = 'pagado'
                pedido['monto_pagado'] = total
                pedido['cupon'] = cupon_limpio
                pedido['referencia_pago'] = ref
                pedido['fecha_pago'] = FECHA

                if cupon_limpio is not None:
                    candidatos = [
                        e for e in EstadoSimulado.eventos_embudo
                        if e['usuario_id'] == uid
                        and e['cupon'].strip().upper() == cupon_limpio
                        and e['fecha_operacion'] is None
                        and e['fecha_llegada'] == params.get('p_llegada_pago')
                    ]
                    candidatos.sort(key=lambda e: (e['fecha_llegada'], e['id']), reverse=True)
                    if candidatos:
                        elegido = candidatos[0]
                        pedido['llegada_origen'] = elegido['fecha_llegada']
                        elegido['fecha_operacion'] = FECHA
                        elegido['pedido'] = f"pedido-{pedido['id']}"
                        elegido['referencia_pago'] = ref

                self.enviar_json(pedido)
                return

            if funcion == 'autorizar_descarga_paquete':
                pid = params['p_paquete_id']
                pagado = next(
                    (p for p in EstadoSimulado.pedidos if p['usuario_id'] == uid and p['paquete_id'] == pid and p['estado'] == 'pagado'),
                    None,
                )
                if pagado is None:
                    self.enviar_json({'message': 'Debe completar la compra del paquete antes de descargarlo.'}, 403)
                    return
                self.enviar_json({
                    'bucket': 'paquetes-practica',
                    'archivo_objeto': EstadoSimulado.paquete['archivo_objeto'],
                    'nombre_descarga': EstadoSimulado.paquete['nombre_descarga'],
                    'referencia_pago': pagado['referencia_pago'],
                })
                return

        self.enviar_json({'message': 'Operación no soportada'}, 404)

    def do_GET(self):
        url = urlsplit(self.path)
        uid = usuario_desde_auth(self.headers.get('Authorization', ''))

        if url.path.startswith('/storage/v1/object/sign/paquetes-practica/'):
            q = parse_qs(url.query)
            token_q = q.get('token', [''])[0]
            if not token_q.startswith('ok-'):
                self.enviar_json({'message': 'Forbidden'}, 403)
                return
            token_uid = int(token_q.split('-', 1)[1])
            pagado = any(
                p['usuario_id'] == token_uid and p['paquete_id'] == 1 and p['estado'] == 'pagado'
                for p in EstadoSimulado.pedidos
            )
            if not pagado:
                self.enviar_json({'message': 'Forbidden'}, 403)
                return
            contenido = PAQUETE_ZIP.read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', 'application/zip')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.send_header('Cache-Control', 'no-store')
            self.end_headers()
            self.wfile.write(contenido)
            return

        q = parse_qs(url.query)
        tabla = url.path.split('/')[-1]

        if tabla == 'usuarios':
            if uid is None:
                self.enviar_json({'message': 'Unauthorized'}, 401)
                return
            self.enviar_json([{'id': uid, 'rol': 'Creador'}])
        elif tabla == 'categorias':
            self.enviar_json([{'id': 1, 'nombre': 'Herramientas'}])
        elif tabla == 'pasos_tutorial':
            self.enviar_json(EstadoSimulado.pasos)
        elif tabla == 'revisiones':
            self.enviar_json([])
        elif tabla == 'paquetes_practica':
            paq_publico = {k: v for k, v in EstadoSimulado.paquete.items() if k != 'archivo_objeto'}
            self.enviar_json([paq_publico])
        elif tabla == 'pedidos_paquete':
            if uid is None:
                self.enviar_json({'message': 'Unauthorized'}, 401)
                return
            propios = [p for p in EstadoSimulado.pedidos if p['usuario_id'] == uid]
            if 'paquete_id' in q:
                propios = [p for p in propios if 'eq.' + str(p['paquete_id']) == q['paquete_id'][0]]
            self.enviar_json(propios)
        elif tabla == 'tutoriales':
            fila = dict(EstadoSimulado.tutorial)
            if 'pasos_tutorial(' in q.get('select', [''])[0]:
                fila['pasos_tutorial'] = list(EstadoSimulado.pasos)
            self.enviar_json([fila])
        else:
            self.enviar_json({'message': 'No encontrado'}, 404)


class SitioCORS(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        super().end_headers()


@contextmanager
def servidor(handler):
    with ThreadingHTTPServer(('127.0.0.1', 0), handler) as http:
        hilo = threading.Thread(target=http.serve_forever, daemon=True)
        hilo.start()
        try:
            yield 'http://127.0.0.1:' + str(http.server_port)
        finally:
            http.shutdown()
            hilo.join()


def iniciar_sesion(pagina, base: str, correo: str):
    pagina.goto(f'{base}/#/acceso')
    pagina.locator('#correo-auth').fill(correo)
    pagina.locator('#contrasena-auth').fill('clave-local-prueba')
    pagina.get_by_role('button', name='Iniciar sesión', exact=True).click()
    expect(pagina.get_by_role('button', name='Mi cuenta')).to_be_visible()


def llenar_y_pagar_modulo(pagina, tarjeta: str):
    modulo = pagina.locator('modulo-pago')
    expect(modulo).to_be_visible()
    modulo.locator('#numero').fill(tarjeta)
    modulo.locator('#vence').fill('12/30')
    modulo.locator('#cvc').fill('123')
    modulo.locator('button[type="submit"]').click()


def exigir_descarga_bloqueada_http(api: str, token: str):
    for ruta, cuerpo in (
        ('/rest/v1/rpc/autorizar_descarga_paquete', {'p_paquete_id': 1}),
        ('/storage/v1/object/sign/paquetes-practica/10/paquete-practica-git-vscode.zip', {'expiresIn': 120}),
    ):
        req = urllib.request.Request(
            f'{api}{ruta}',
            data=json.dumps(cuerpo).encode(),
            headers={
                'Content-Type': 'application/json',
                'apikey': 'sb_publishable_fixture',
                'Authorization': f'Bearer {token}',
            },
            method='POST',
        )
        try:
            urllib.request.urlopen(req)
            raise AssertionError(f'Debió bloquearse {ruta} mientras el pedido está pendiente')
        except urllib.error.HTTPError as exc:
            assert exc.code == 403, f'Código inesperado en {ruta}: {exc.code}'


def main():
    assert (MODULO_DIST / 'modulo-pago.js').exists(), 'Falta compilar modulo-pago/dist/modulo-pago.js'
    assert PAQUETE_ZIP.exists(), 'Falta el ZIP de ejemplo'

    with tempfile.TemporaryDirectory() as tmp, servidor(API) as api, servidor(
        partial(SitioCORS, directory=str(MODULO_DIST))
    ) as mod_base:
        dist = Path(tmp) / 'dist'
        subprocess.run(
            ['node', 'node_modules/vite/bin/vite.js', 'build', '--outDir', str(dist)],
            cwd=RAIZ,
            env={
                **os.environ,
                'VITE_SUPABASE_URL': api,
                'VITE_SUPABASE_PUBLISHABLE_KEY': 'sb_publishable_fixture',
                'VITE_MODULO_PAGO_URL': f'{mod_base}/modulo-pago.js',
            },
            check=True,
        )

        with servidor(partial(SitioCORS, directory=str(dist))) as app_base, sync_playwright() as pw:
            chrome_exe = os.getenv('CHROMIUM_EXE') or r'C:\Program Files\Google\Chrome\Application\chrome.exe'
            navegador = pw.chromium.launch(executable_path=chrome_exe, args=['--no-sandbox'])
            ctx = navegador.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
            p = ctx.new_page()
            errores: list[str] = []
            p.on('pageerror', lambda e: errores.append(str(e)))

            # 1. Visita 1 de Ana con ?ref=instagram: ve tutorial gratuito, inicia sesión y crea pedido pendiente (sin pagar)
            p.goto(f'{app_base}/?ref=instagram#/tutoriales/10')
            expect(p.locator('[data-cupon="BIENVENIDA10"]')).to_be_visible()
            expect(p.get_by_text('Paso 1 de 1')).to_be_visible()
            expect(p.get_by_text('3 ejercicios guiados con comandos reales de Git local')).to_be_visible()
            expect(p.get_by_text('USD 10.00')).to_be_visible()
            expect(p.get_by_role('link', name='Iniciar sesión para adquirir este paquete')).to_be_visible()

            iniciar_sesion(p, app_base, 'ana@example.invalid')
            p.goto(f'{app_base}/#/tutoriales/10')
            expect(p.locator('modulo-pago')).to_contain_text('$9,00')
            expect(p.locator('.estado-pedido-pendiente')).to_have_text('Pendiente')
            assert len(EstadoSimulado.eventos_embudo) == 1
            llegada_visita_1 = EstadoSimulado.eventos_embudo[0]['fecha_llegada']
            assert EstadoSimulado.pedidos[0]['llegada_origen'] == llegada_visita_1

            # 2. Visita 2 de la misma usuaria (Ana) con ?ref=tiktok: registra segunda llegada y actualiza llegada_origen
            primera = p
            p = ctx.new_page()
            p.goto(f'{app_base}/?ref=tiktok#/tutoriales/10')
            expect(p.locator('modulo-pago')).to_contain_text('$9,00')
            expect(p.locator('.estado-pedido-pendiente')).to_have_text('Pendiente')
            assert len(EstadoSimulado.eventos_embudo) == 2
            assert [e['origen'] for e in EstadoSimulado.eventos_embudo] == ['instagram', 'tiktok']
            llegada_visita_2 = EstadoSimulado.eventos_embudo[1]['fecha_llegada']
            assert llegada_visita_2 > llegada_visita_1
            assert EstadoSimulado.pedidos[0]['llegada_origen'] == llegada_visita_2

            p = primera

            # 3. Intentos inválidos desde el cliente: cupón desconocido e importe incorrecto -> pedido sigue Pendiente y descarga bloqueada
            p.evaluate("""() => {
              const host = document.querySelector('modulo-pago');
              host.dispatchEvent(new CustomEvent('pago-completado', {
                detail: { pedido: 'pedido-1', monto: 10, cupon: 'CUPONFALSO', referencia: 'SIM-CUPON-INV' },
                bubbles: true, composed: true
              }));
            }""")
            expect(p.locator('.mensaje-error')).to_contain_text('Revise el cupón')
            expect(p.locator('.estado-pedido-pendiente')).to_have_text('Pendiente')
            expect(p.get_by_role('button', name='Descargar mi paquete')).to_have_count(0)
            exigir_descarga_bloqueada_http(api, 'token-ana')

            p.evaluate("""() => {
              const host = document.querySelector('modulo-pago');
              host.dispatchEvent(new CustomEvent('pago-completado', {
                detail: { pedido: 'pedido-1', monto: 5.00, cupon: 'BIENVENIDA10', referencia: 'SIM-MONTO-INV' },
                bubbles: true, composed: true
              }));
            }""")
            expect(p.locator('.mensaje-error')).to_contain_text('Revise el importe')
            expect(p.locator('.estado-pedido-pendiente')).to_have_text('Pendiente')
            expect(p.locator('[data-cupon="BIENVENIDA10"]')).to_be_visible()
            expect(p.get_by_role('button', name='Descargar mi paquete')).to_have_count(0)
            exigir_descarga_bloqueada_http(api, 'token-ana')
            assert EstadoSimulado.pedidos[0]['estado'] == 'pendiente'

            # 4. Tarjeta rechazada en modulo-pago mantiene Pendiente; reintento con BIENVENIDA10 ($9.00) aprueba
            llenar_y_pagar_modulo(p, '4000 0000 0000 0002')
            expect(p.get_by_text('Su pedido sigue en estado Pendiente', exact=False)).to_be_visible()

            llenar_y_pagar_modulo(p, '4242 4242 4242 4242')
            expect(p.get_by_role('button', name='Descargar mi paquete')).to_be_visible()
            expect(p.locator('.estado-pedido-pagado')).to_have_text('Pagado')
            expect(p.locator('[data-cupon]')).to_have_count(0)

            pedido_ana = EstadoSimulado.pedidos[0]
            ref_original_ana = pedido_ana['referencia_pago']
            assert pedido_ana['monto_pagado'] == 9.00
            assert pedido_ana['cupon'] == 'BIENVENIDA10'
            assert ref_original_ana and ref_original_ana.startswith('SIM-')

            convertidos = [e for e in EstadoSimulado.eventos_embudo if e['fecha_operacion'] is not None]
            assert len(convertidos) == 1
            assert convertidos[0]['origen'] == 'instagram'
            assert convertidos[0]['pedido'] == 'pedido-1'
            assert convertidos[0]['referencia_pago'] == ref_original_ana

            with p.expect_download() as dl_ana_info:
                p.get_by_role('button', name='Descargar mi paquete').click()
            dl_ana = dl_ana_info.value
            assert dl_ana.suggested_filename == 'paquete-practica-git-vscode.zip'
            archivo_ana = Path(tmp) / 'descarga_ana.zip'
            dl_ana.save_as(archivo_ana)
            with zipfile.ZipFile(archivo_ana) as zf:
                assert set(zf.namelist()) == {'LEEME_PRACTICA.md', 'plantilla_gitignore.txt', 'lista_verificacion.md'}

            # 5. Repetir una aprobación válida (incluso tras otra llegada ?ref=youtube y con otro importe válido 10.00)
            #    conserva el importe (9.00), la referencia y la atribución originales (tiktok).
            p.goto(f'{app_base}/?ref=youtube#/tutoriales/10')
            expect(p.get_by_role('button', name='Descargar mi paquete')).to_be_visible()
            for payload_dup in (
                {'p_pedido_id': 1, 'p_monto_pagado': 9.00, 'p_cupon': 'BIENVENIDA10', 'p_referencia': 'SIM-DUP-1'},
                {'p_pedido_id': 1, 'p_monto_pagado': 10.00, 'p_cupon': None, 'p_referencia': 'SIM-DUP-2'},
            ):
                req_dup = urllib.request.Request(
                    f'{api}/rest/v1/rpc/registrar_pago_paquete',
                    data=json.dumps(payload_dup).encode(),
                    headers={
                        'Content-Type': 'application/json',
                        'apikey': 'sb_publishable_fixture',
                        'Authorization': 'Bearer token-ana',
                    },
                    method='POST',
                )
                with urllib.request.urlopen(req_dup) as resp_dup:
                    cuerpo_dup = json.loads(resp_dup.read().decode())
                    assert cuerpo_dup['monto_pagado'] == 9.00
                    assert cuerpo_dup['referencia_pago'] == ref_original_ana
                    assert cuerpo_dup['llegada_origen'] == llegada_visita_1

            assert len([ped for ped in EstadoSimulado.pedidos if ped['usuario_id'] == 1]) == 1
            convertidos_tras_dup = [e for e in EstadoSimulado.eventos_embudo if e['fecha_operacion'] is not None]
            assert len(convertidos_tras_dup) == 1
            assert convertidos_tras_dup[0]['origen'] == 'instagram'
            assert convertidos_tras_dup[0]['referencia_pago'] == ref_original_ana

            # 6. Ana cierra sesión e ingresa de nuevo -> puede descargar sin volver a pagar
            p.goto(f'{app_base}/#/acceso')
            p.get_by_role('button', name='Mi cuenta').click()
            p.get_by_role('button', name='Cerrar sesión').click()
            expect(p.get_by_role('link', name='Iniciar sesi\u00f3n', exact=True)).to_be_visible()
            iniciar_sesion(p, app_base, 'ana@example.invalid')
            p.goto(f'{app_base}/#/tutoriales/10')
            expect(p.get_by_role('button', name='Descargar mi paquete')).to_be_visible()
            expect(p.locator('modulo-pago')).to_have_count(0)
            with p.expect_download() as dl_ana2_info:
                p.get_by_role('button', name='Descargar mi paquete').click()
            assert dl_ana2_info.value.suggested_filename == 'paquete-practica-git-vscode.zip'

            # 7. Luis: prueba cupón desconocido en UI ($10,00 con advertencia), luego limpia cupón y paga precio completo ($10,00)
            p.goto(f'{app_base}/#/acceso')
            p.get_by_role('button', name='Mi cuenta').click()
            p.get_by_role('button', name='Cerrar sesión').click()
            expect(p.get_by_role('link', name='Iniciar sesi\u00f3n', exact=True)).to_be_visible()
            iniciar_sesion(p, app_base, 'luis@example.invalid')

            p.evaluate("""() => {
              sessionStorage.setItem('tutorhub.cupon', JSON.stringify({
                codigo: 'CUPONFALSO',
                origen: 'foro',
                fechaLlegada: '2026-12-02T18:00:00Z'
              }));
            }""")
            p.reload()
            p.goto(f'{app_base}/#/tutoriales/10')
            expect(p.locator('modulo-pago')).to_contain_text('El cupón «CUPONFALSO» no es válido: se cobra el monto completo.')
            expect(p.locator('modulo-pago')).to_contain_text('$10,00')

            p.evaluate("() => sessionStorage.removeItem('tutorhub.cupon')")
            p.reload()
            p.goto(f'{app_base}/#/tutoriales/10')
            expect(p.get_by_text('Paso 1 de 1')).to_be_visible()
            expect(p.get_by_role('button', name='Descargar mi paquete')).to_have_count(0)
            expect(p.locator('.estado-pedido-pendiente')).to_have_text('Pendiente')
            expect(p.locator('modulo-pago')).to_contain_text('$10,00')

            llenar_y_pagar_modulo(p, '4242 4242 4242 4242')
            expect(p.get_by_role('button', name='Descargar mi paquete')).to_be_visible()
            pedido_luis = next(ped for ped in EstadoSimulado.pedidos if ped['usuario_id'] == 2)
            assert pedido_luis['monto_pagado'] == 10.00
            assert pedido_luis['cupon'] is None

            with p.expect_download() as dl_luis_info:
                p.get_by_role('button', name='Descargar mi paquete').click()
            assert dl_luis_info.value.suggested_filename == 'paquete-practica-git-vscode.zip'
            assert len(EstadoSimulado.pedidos) == 2
            assert EstadoSimulado.tutorial['estado'] == 'publicado'

            # 8. Si el script del módulo de pago está bloqueado, el tutorial sigue legible y avisa sin error
            ctx2 = navegador.new_context(viewport={'width': 1280, 'height': 900})
            p2 = ctx2.new_page()
            p2.route('**/modulo-pago.js', lambda route: route.abort())
            iniciar_sesion(p2, app_base, 'luis@example.invalid')
            EstadoSimulado.pedidos = [ped for ped in EstadoSimulado.pedidos if ped['usuario_id'] != 2]
            p2.goto(f'{app_base}/#/tutoriales/10')
            expect(p2.get_by_text('El pago no está disponible ahora.', exact=False)).to_be_visible()
            expect(p2.get_by_text('Paso 1 de 1')).to_be_visible()
            p2.goto(f'{app_base}/#/')
            expect(p2.get_by_text(EstadoSimulado.tutorial['titulo'])).to_be_visible()

            assert not errores, errores
            navegador.close()
            print(
                'OK prueba de aceptacion: dos visitas, BIENVENIDA10, precio completo, '
                'cupon desconocido, importe incorrecto, idempotencia y descarga protegida.'
            )


if __name__ == '__main__':
    main()
