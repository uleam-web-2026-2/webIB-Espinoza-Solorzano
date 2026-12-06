"""Prueba integral local de creación y lectura de pasos visuales en TutorHub (Playwright + Chromium)."""
import json
import os
import shutil
import socket
import struct
import subprocess
import tempfile
import threading
import zlib
from contextlib import contextmanager
from functools import partial
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from uuid import UUID

from playwright.sync_api import expect, sync_playwright

RAIZ = Path(__file__).resolve().parents[1]
FECHA = '2026-12-02T14:30:00Z'


def crear_png_prueba(ancho: int, alto: int, fondo_rgb: tuple[int, int, int], caja: tuple[int, int, int, int, tuple[int, int, int]]) -> bytes:
    """Genera un PNG válido en memoria sin dependencias externas."""
    x0, y0, x1, y1, caja_rgb = caja
    filas = bytearray()
    for y in range(alto):
        filas.append(0)  # filtro None
        for x in range(ancho):
            if x0 <= x <= x1 and y0 <= y <= y1:
                filas.extend(caja_rgb)
            elif y < 38:
                filas.extend((32, 32, 61))  # barra superior
            else:
                filas.extend(fondo_rgb)

    def chunk(tipo: bytes, datos: bytes) -> bytes:
        crc = zlib.crc32(tipo + datos) & 0xFFFFFFFF
        return struct.pack('!I', len(datos)) + tipo + datos + struct.pack('!I', crc)

    ihdr = struct.pack('!IIBBBBB', ancho, alto, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(filas), level=6)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', idat) + chunk(b'IEND', b'')


class EstadoSimulado:
    tutorial = {
        'id': 2,
        'titulo': 'Configurar Git en VS Code',
        'descripcion': 'Guía visual para configurar identidad y confirmar cambios.',
        'formato': 'paso-a-paso',
        'estado': 'borrador',
        'fecha_creacion': '2026-12-01T12:00:00Z',
        'fecha_actualizacion': FECHA,
        'autor_id': 1,
        'categoria_id': 1,
        'categorias': {'nombre': 'Herramientas'},
    }
    tutorial_roto = {
        'id': 4,
        'titulo': 'Guía de respaldo sin capturas completas',
        'descripcion': 'Comprueba lectura cuando falta una imagen.',
        'formato': 'paso-a-paso',
        'estado': 'publicado',
        'fecha_creacion': FECHA,
        'fecha_actualizacion': None,
        'autor_id': 1,
        'categoria_id': 1,
        'categorias': {'nombre': 'Herramientas'},
    }
    pasos = [
        {
            'id': 1,
            'tutorial_id': 2,
            'orden': 1,
            'instruccion': 'Abre la aplicación principal (paso antiguo compatible).',
            'captura_url': '/icono-512.png',
            'posicion_x': 0.30,
            'posicion_y': 0.40,
            'elemento_html': 'img',
            'texto_elemento': 'TutorHub',
            'pagina_url': None,
        }
    ]
    pasos_rotos = [
        {
            'id': 91,
            'tutorial_id': 4,
            'orden': 1,
            'instruccion': 'Paso con enlace temporal faltante.',
            'captura_url': '/capturas-tutoriales/4/inexistente.webp',
            'posicion_x': 0.5,
            'posicion_y': 0.5,
            'elemento_html': None,
            'texto_elemento': None,
            'pagina_url': None,
        },
        {
            'id': 92,
            'tutorial_id': 4,
            'orden': 2,
            'instruccion': 'Segundo paso sin imagen disponible.',
            'captura_url': '',
            'posicion_x': 0.5,
            'posicion_y': 0.5,
            'elemento_html': None,
            'texto_elemento': None,
            'pagina_url': None,
        },
    ]
    revisiones: list[dict] = []
    objetos: dict[str, tuple[bytes, str]] = {}
    fallar_subida = False
    siguiente_paso_id = 10
    espera_paquete: threading.Event | None = None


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

    def enviar_bytes(self, cuerpo: bytes, content_type: str, status=200):
        self.send_response(status)
        self.send_header('Content-Type', content_type)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Headers', '*')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(cuerpo)

    def do_OPTIONS(self):
        self.enviar_json(None, 204)

    def do_POST(self):
        url = urlsplit(self.path)
        largo = int(self.headers.get('Content-Length', '0'))
        cuerpo = self.rfile.read(largo) if largo > 0 else b''

        if url.path == '/auth/v1/token':
            datos = json.loads(cuerpo)
            revisor = datos['email'] == 'dos@example.invalid'
            user = {
                'id': str(UUID(int=2 if revisor else 1)),
                'email': datos['email'],
                'aud': 'authenticated',
                'role': 'authenticated',
                'app_metadata': {},
                'user_metadata': {},
                'created_at': FECHA,
            }
            self.enviar_json({
                'user': user,
                'access_token': 'sesion-local-dos' if revisor else 'sesion-local-uno',
                'refresh_token': 'fixture',
                'token_type': 'bearer',
                'expires_in': 3600,
            })
            return

        if url.path == '/auth/v1/logout':
            self.enviar_json(None, 204)
            return

        if url.path.startswith('/storage/v1/object/sign/capturas-tutoriales/'):
            objeto = url.path.removeprefix('/storage/v1/object/sign/capturas-tutoriales/')
            if objeto not in EstadoSimulado.objetos:
                self.enviar_json({'message': 'Object not found'}, 404)
                return
            self.enviar_json({'signedURL': f'/object/sign/capturas-tutoriales/{objeto}?token=firma-local'})
            return

        if url.path.startswith('/storage/v1/object/capturas-tutoriales/'):
            if EstadoSimulado.fallar_subida:
                self.enviar_json({'message': 'Fallo temporal simulado al guardar archivo'}, 500)
                return
            objeto = url.path.removeprefix('/storage/v1/object/capturas-tutoriales/')
            EstadoSimulado.objetos[objeto] = (cuerpo, self.headers.get('Content-Type', 'image/webp'))
            self.enviar_json({'Key': f'capturas-tutoriales/{objeto}'}, 200)
            return

        if '/rest/v1/rpc/' in url.path:
            funcion = url.path.rsplit('/', 1)[-1]
            params = json.loads(cuerpo)
            if funcion == 'sincronizar_borrador_offline':
                tutorial = EstadoSimulado.tutorial
                if (tutorial['estado'] != 'borrador' or
                        params['p_fecha_esperada'] != tutorial['fecha_actualizacion']):
                    self.enviar_json({'estado': 'conflicto'})
                    return
                tutorial.update(params['p_datos'], fecha_actualizacion='2026-12-02T14:31:00Z')
                for paso in params['p_pasos']:
                    if paso['id'] < 0:
                        EstadoSimulado.siguiente_paso_id += 1
                        paso['id'] = EstadoSimulado.siguiente_paso_id
                        EstadoSimulado.pasos.append(paso)
                    else:
                        existente = next(item for item in EstadoSimulado.pasos if item['id'] == paso['id'])
                        existente.update(paso)
                self.enviar_json({'estado': 'sincronizado', 'tutorial': tutorial, 'pasos': EstadoSimulado.pasos})
                return

            if funcion == 'guardar_paso_tutorial':
                paso_id = params.get('p_paso_id')
                if paso_id is None:
                    EstadoSimulado.siguiente_paso_id += 1
                    nuevo = {
                        'id': EstadoSimulado.siguiente_paso_id,
                        'tutorial_id': params['p_tutorial_id'],
                        'orden': len(EstadoSimulado.pasos) + 1,
                        'instruccion': params['p_instruccion'],
                        'captura_url': params['p_captura_url'],
                        'posicion_x': params['p_posicion_x'],
                        'posicion_y': params['p_posicion_y'],
                        'elemento_html': params.get('p_elemento_html'),
                        'texto_elemento': params.get('p_texto_elemento'),
                        'pagina_url': params.get('p_pagina_url'),
                    }
                    EstadoSimulado.pasos.append(nuevo)
                    self.enviar_json(nuevo)
                    return
                for paso in EstadoSimulado.pasos:
                    if paso['id'] == paso_id:
                        paso['instruccion'] = params['p_instruccion']
                        paso['captura_url'] = params['p_captura_url']
                        paso['posicion_x'] = params['p_posicion_x']
                        paso['posicion_y'] = params['p_posicion_y']
                        paso['elemento_html'] = params.get('p_elemento_html')
                        paso['texto_elemento'] = params.get('p_texto_elemento')
                        paso['pagina_url'] = params.get('p_pagina_url')
                        self.enviar_json(paso)
                        return
                self.enviar_json({'message': 'El paso ya no está disponible.'}, 404)
                return

            if funcion == 'eliminar_paso_tutorial':
                EstadoSimulado.pasos[:] = [p for p in EstadoSimulado.pasos if p['id'] != params['p_paso_id']]
                self.enviar_json(None)
                return

            if funcion == 'enviar_tutorial_revision':
                EstadoSimulado.tutorial['estado'] = 'en_revision'
                self.enviar_json(EstadoSimulado.tutorial)
                return

            if funcion == 'registrar_revision_tutorial':
                EstadoSimulado.tutorial['estado'] = 'publicado' if params['p_resultado'] == 'Aprobado' else 'borrador'
                EstadoSimulado.tutorial['fecha_actualizacion'] = '2026-12-02T14:35:00Z'
                rev = {
                    'id': len(EstadoSimulado.revisiones) + 1,
                    'tutorial_id': params['p_tutorial_id'],
                    'revisor_id': 2,
                    'resultado': params['p_resultado'],
                    'observaciones': params.get('p_observaciones'),
                    'fecha_revision': EstadoSimulado.tutorial['fecha_actualizacion'],
                }
                EstadoSimulado.revisiones.insert(0, rev)
                self.enviar_json({'tutorial': EstadoSimulado.tutorial, 'revision': rev})
                return

            if funcion == 'registrar_baja_tutorial':
                if not self.headers.get('Authorization', '').endswith('sesion-local-dos'):
                    self.enviar_json({'message': 'permission denied'}, 403)
                    return
                tutorial = EstadoSimulado.tutorial_roto
                assert params == {
                    'p_tutorial_id': tutorial['id'],
                    'p_fecha_esperada': tutorial['fecha_actualizacion'],
                    'p_observaciones': 'Actualiza las capturas del tutorial.',
                }
                tutorial.update(estado='borrador', fecha_actualizacion='2026-12-02T14:38:00Z')
                rev = dict(id=len(EstadoSimulado.revisiones) + 1, tutorial_id=tutorial['id'],
                           revisor_id=2, resultado='Retirado', observaciones=params['p_observaciones'],
                           fecha_revision=tutorial['fecha_actualizacion'])
                EstadoSimulado.revisiones.insert(0, rev)
                self.enviar_json({'tutorial': tutorial, 'revision': rev})
                return

        self.enviar_json({'message': 'Operación no soportada'}, 404)

    def do_GET(self):
        url = urlsplit(self.path)
        if url.path.startswith('/storage/v1/object/sign/capturas-tutoriales/'):
            objeto = url.path.removeprefix('/storage/v1/object/sign/capturas-tutoriales/')
            if objeto not in EstadoSimulado.objetos:
                self.enviar_json({'message': 'Not found'}, 404)
                return
            datos, ctype = EstadoSimulado.objetos[objeto]
            self.enviar_bytes(datos, ctype, 200)
            return

        q = parse_qs(url.query)
        tabla = url.path.split('/')[-1]
        auth = self.headers.get('Authorization', '')
        uno = auth.endswith('sesion-local-uno')
        dos = auth.endswith('sesion-local-dos')

        if tabla == 'usuarios':
            self.enviar_json([{'id': 1 if uno else 2, 'rol': 'Creador' if uno else 'Revisor'}])
        elif tabla == 'categorias':
            self.enviar_json([{'id': 1, 'nombre': 'Herramientas'}])
        elif tabla == 'pasos_tutorial':
            tid = q.get('tutorial_id', [''])[0]
            if tid == 'eq.4':
                self.enviar_json(EstadoSimulado.pasos_rotos)
            else:
                self.enviar_json(sorted(EstadoSimulado.pasos, key=lambda p: p['orden']))
        elif tabla == 'revisiones':
            self.enviar_json([
                rev for rev in EstadoSimulado.revisiones
                if q.get('tutorial_id') == [f"eq.{rev['tutorial_id']}"]
            ])
        elif tabla == 'paquetes_practica':
            if espera := EstadoSimulado.espera_paquete:
                espera.wait(timeout=12)
            self.enviar_json([])
        elif tabla == 'tutoriales':
            filas = []
            if uno or dos or EstadoSimulado.tutorial_roto['estado'] == 'publicado':
                filas.append(dict(EstadoSimulado.tutorial_roto))
            if uno or dos or EstadoSimulado.tutorial['estado'] == 'publicado':
                filas.insert(0, dict(EstadoSimulado.tutorial))
            if 'estado' in q:
                filtro = q['estado'][0]
                if filtro.startswith('in.('):
                    estados = filtro[4:-1].split(',')
                    filas = [f for f in filas if f['estado'] in estados]
                else:
                    filas = [f for f in filas if 'eq.' + f['estado'] == filtro]
            if 'id' in q:
                filas = [f for f in filas if 'eq.' + str(f['id']) == q['id'][0]]
            if 'pasos_tutorial(' in q.get('select', [''])[0]:
                for f in filas:
                    f['pasos_tutorial'] = (
                        list(EstadoSimulado.pasos_rotos)
                        if f['id'] == 4
                        else sorted(EstadoSimulado.pasos, key=lambda p: p['orden'])
                    )
            if q.get('order') == ['fecha_creacion.desc']:
                filas.sort(key=lambda f: f['fecha_creacion'], reverse=True)
            self.enviar_json(filas)
        else:
            self.enviar_json({'message': 'No encontrado'}, 404)


class Sitio(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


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


def medir_marca(pagina, esperado_x: float, esperado_y: float):
    pagina.wait_for_function("""() => {
      const imagen = document.querySelector('.visor-paso-tarjeta .imagen-captura');
      return imagen && imagen.complete && imagen.naturalWidth > 0;
    }""")
    datos = pagina.evaluate("""() => {
      const img = document.querySelector('.visor-paso-tarjeta .imagen-captura');
      const marca = document.querySelector('.visor-paso-tarjeta .marca-clic');
      const rImg = img.getBoundingClientRect();
      const rMarca = marca.getBoundingClientRect();
      const cx = rMarca.left + rMarca.width / 2;
      const cy = rMarca.top + rMarca.height / 2;
      return {
        naturalWidth: img.naturalWidth,
        x: (cx - rImg.left) / rImg.width,
        y: (cy - rImg.top) / rImg.height,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      };
    }""")
    assert datos['naturalWidth'] > 0, datos
    assert abs(datos['x'] - esperado_x) < 0.015, (datos, esperado_x)
    assert abs(datos['y'] - esperado_y) < 0.015, (datos, esperado_y)
    assert datos['scrollWidth'] <= datos['innerWidth'], datos


def main():
    with tempfile.TemporaryDirectory() as tmp, servidor(API) as api:
        tmp_path = Path(tmp)
        dist = tmp_path / 'dist'
        img_esquina = tmp_path / 'captura_esquina.png'
        img_centro = tmp_path / 'captura_centro.png'
        img_esquina.write_bytes(crear_png_prueba(800, 480, (244, 246, 250), (36, 56, 170, 96, (80, 52, 139))))
        img_centro.write_bytes(crear_png_prueba(800, 480, (248, 245, 252), (320, 200, 480, 270, (22, 120, 90))))

        subprocess.run(
            ['node', 'node_modules/vite/bin/vite.js', 'build', '--outDir', str(dist)],
            cwd=RAIZ,
            env={
                **os.environ,
                'VITE_SUPABASE_URL': api,
                'VITE_SUPABASE_PUBLISHABLE_KEY': 'sb_publishable_fixture',
            },
            check=True,
        )

        with servidor(partial(Sitio, directory=str(dist))) as base, sync_playwright() as pw:
            chrome_exe = os.getenv('CHROMIUM_EXE') or r'C:\Program Files\Google\Chrome\Application\chrome.exe'
            print('Lanzando Chromium:', chrome_exe, flush=True)
            navegador = pw.chromium.launch(executable_path=chrome_exe, args=['--no-sandbox'])
            print('Chromium lanzado', flush=True)
            ctx = navegador.new_context(viewport={'width': 1280, 'height': 900})
            p = ctx.new_page()
            errores: list[str] = []
            p.on('pageerror', lambda e: errores.append(str(e)))

            # 1. Creador edita el borrador, sube captura 1 y la marca en una esquina
            iniciar_sesion(p, base, 'uno@example.invalid')
            p.goto(f'{base}/#/tutoriales/2/editar')
            secciones = p.get_by_role('group', name='Secciones del borrador')
            secciones.get_by_role('button', name='Pasos', exact=True).click()
            expect(p.locator('#subtitulo-pasos-editor')).to_be_visible()
            p.get_by_role('button', name='Agregar paso', exact=True).click()

            p.locator('#paso-instruccion').fill('Pulsa el botón morado en la esquina superior izquierda.')
            p.locator('#paso-archivo-captura').set_input_files(str(img_esquina))
            p.wait_for_function("() => { const img = document.querySelector('.marco-editable .imagen-captura'); return img && img.complete && img.naturalWidth === 800; }")
            marco = p.locator('.marco-editable')
            marco.locator('img').scroll_into_view_if_needed()
            caja = marco.locator('img').bounding_box()
            assert caja is not None
            marco.locator('img').click(position={'x': caja['width'] * 0.13, 'y': caja['height'] * 0.16})
            p.get_by_role('button', name='Agregar paso al borrador').click()
            expect(p.get_by_text('Se guardó el paso 2.')).to_be_visible()

            # 2. Captura 2: provocar fallo de subida, comprobar persistencia y reintentar
            EstadoSimulado.fallar_subida = True
            texto_paso3 = 'Haz clic en el botón verde ubicado en el centro.'
            p.get_by_role('button', name='Agregar paso', exact=True).click()
            p.locator('#paso-instruccion').fill(texto_paso3)
            p.locator('#paso-archivo-captura').set_input_files(str(img_centro))
            p.wait_for_function("() => { const img = document.querySelector('.marco-editable .imagen-captura'); return img && img.complete && img.naturalWidth === 800; }")
            marco = p.locator('.marco-editable')
            marco.locator('img').scroll_into_view_if_needed()
            caja = marco.locator('img').bounding_box()
            assert caja is not None
            marco.locator('img').click(position={'x': caja['width'] * 0.48, 'y': caja['height'] * 0.49})
            marco.focus()
            p.keyboard.press('ArrowRight')  # +0.02 con teclado -> ~0.50
            p.get_by_role('button', name='Agregar paso al borrador').click()
            expect(p.locator('#subtitulo-form-paso').locator('..').get_by_role('alert')).to_be_visible()
            assert p.locator('#paso-instruccion').input_value() == texto_paso3
            pos_x_actual = float(p.locator('#paso-pos-x').input_value())
            assert abs(pos_x_actual - 0.50) < 0.015, f'pos_x_actual={pos_x_actual}'

            EstadoSimulado.fallar_subida = False
            p.get_by_role('button', name='Agregar paso al borrador').click()
            expect(p.get_by_text('Se guardó el paso 3.')).to_be_visible()

            # 3. Recargar y verificar las imágenes guardadas
            p.reload()
            secciones.get_by_role('button', name='Pasos', exact=True).click()
            expect(p.locator('#subtitulo-pasos-editor')).to_contain_text('Pasos del borrador (3)')
            p.wait_for_function("() => [...document.querySelectorAll('.lista-pasos .imagen-captura')].length === 3 && [...document.querySelectorAll('.lista-pasos .imagen-captura')].every(i => i.complete && i.naturalWidth > 0)")
            p.get_by_role('button', name='Editar paso 2').click()
            p.wait_for_function("() => { const img = document.querySelector('.marco-editable .imagen-captura'); return img && img.complete && img.naturalWidth > 0; }")

            instruccion_paso = p.locator('#paso-instruccion')
            instruccion_paso.fill('Edición temporal del segundo paso.')
            volver_pasos = p.get_by_role('button', name='Volver a los pasos', exact=True)
            volver_pasos.click()
            agregar_paso = p.get_by_role('button', name='Agregar paso', exact=True)
            expect(agregar_paso).to_be_visible()
            p.get_by_role('button', name='Editar paso 2', exact=True).click()
            expect(instruccion_paso).to_have_value('Edición temporal del segundo paso.')
            volver_pasos.click()
            p.once('dialog', lambda dialogo: dialogo.dismiss())
            agregar_paso.click()
            expect(agregar_paso).to_be_visible()
            p.once('dialog', lambda dialogo: dialogo.accept())
            agregar_paso.click()
            expect(p.get_by_role('heading', name='Nuevo paso', exact=True)).to_be_visible()
            expect(instruccion_paso).to_have_value('')
            instruccion_paso.fill('Paso temporal para comprobar la eliminación.')
            p.get_by_text('Usar una URL de imagen', exact=True).click()
            p.locator('#paso-captura').fill('/icono-512.png')
            p.get_by_role('button', name='Agregar paso al borrador').click()
            expect(p.get_by_text('Se guardó el paso 4.')).to_be_visible()
            eliminar = p.get_by_role('button', name='Eliminar paso 4', exact=True)
            p.once('dialog', lambda dialogo: dialogo.dismiss())
            eliminar.click()
            expect(eliminar).to_be_visible()
            assert len(EstadoSimulado.pasos) == 4
            p.once('dialog', lambda dialogo: dialogo.accept())
            eliminar.click()
            expect(p.get_by_text('El paso 4 fue eliminado del borrador.')).to_be_visible()
            assert len(EstadoSimulado.pasos) == 3
            assert EstadoSimulado.pasos[1]['instruccion'] != 'Edición temporal del segundo paso.'

            secciones.get_by_role('button', name='Revisión', exact=True).click()
            p.get_by_role('button', name='Enviar tutorial a revisión').click()
            expect(p.get_by_text('fue enviado a revisión correctamente', exact=False)).to_be_visible()

            # 4. Revisor inspecciona los pasos visuales y aprueba
            p.goto(f'{base}/#/acceso')
            p.get_by_role('button', name='Mi cuenta').click()
            p.get_by_role('button', name='Cerrar sesión').click()
            expect(p.get_by_role('link', name='Iniciar sesi\u00f3n', exact=True)).to_be_visible()
            iniciar_sesion(p, base, 'dos@example.invalid')
            p.goto(f'{base}/#/revisiones/2')
            expect(p.get_by_text('Paso 1 de 3')).to_be_visible()
            siguiente_revision = p.get_by_role('button', name='Siguiente')
            anterior_revision = p.get_by_role('button', name='Anterior')
            siguiente_revision.click()
            expect(p.get_by_text('Paso 2 de 3')).to_be_visible()
            expect(siguiente_revision).to_be_focused()
            anterior_revision.press('Enter')
            expect(p.get_by_text('Paso 1 de 3')).to_be_visible()
            expect(anterior_revision).to_be_focused()
            siguiente_revision.press('Enter')
            expect(p.get_by_text('Paso 2 de 3')).to_be_visible()
            p.wait_for_function("() => document.querySelector('.visor-paso-tarjeta .imagen-captura')?.naturalWidth > 0")
            visita = navegador.new_page()
            visita.goto(f'{base}/#/inicio')
            expect(visita.locator('.portada-destacado')).to_have_attribute('href', '#/tutoriales/4')
            visita.get_by_role('link', name='Explorar biblioteca').click()
            expect(visita.get_by_text('1 resultado', exact=True)).to_be_visible()

            p.locator('#dictamen-aprobado').check()
            p.get_by_role('button', name='Confirmar dictamen de revisión').click()
            expect(p.get_by_text('fue aprobado y ahora está Publicado', exact=False)).to_be_visible()

            visita.get_by_role('link', name='Volver', exact=True).click()
            expect(visita.locator('.portada-destacado')).to_have_attribute('href', '#/tutoriales/2')
            expect(visita.locator('.portada-recientes .fichas')).to_contain_text('Guía de respaldo')
            expect(visita.locator('.portada-recientes .fichas')).not_to_contain_text('Configurar Git')
            visita.close()

            # 5. Estudiante (sin sesión) recorre el tutorial en desktop y móvil
            p.goto(f'{base}/#/acceso')
            p.get_by_role('button', name='Mi cuenta').click()
            p.get_by_role('button', name='Cerrar sesión').click()
            expect(p.get_by_role('link', name='Iniciar sesi\u00f3n', exact=True)).to_be_visible()
            p.evaluate("localStorage.setItem('tutorhub.filtro.estado', 'borrador')")
            p.goto(f'{base}/#/')
            p.reload()
            expect(p.get_by_text('2 resultados', exact=True)).to_be_visible()
            expect(p.get_by_label('Filtrar por estado')).to_have_count(0)
            buscar = p.get_by_role('searchbox', name='Buscar en la biblioteca')
            buscar.fill('guia de respaldo')
            expect(p.get_by_text('1 resultado', exact=True)).to_be_visible()
            p.get_by_role('link', name='Abrir tutorial: Guía de respaldo', exact=False).click()
            p.get_by_role('link', name='Volver', exact=True).click()
            expect(buscar).to_have_value('guia de respaldo')
            p.get_by_role('button', name='Limpiar', exact=True).click()
            expect(buscar).to_be_focused()
            expect(p.get_by_text('2 resultados', exact=True)).to_be_visible()
            p.goto(f'{base}/#/inicio')
            p.locator('.portada-destacado').click()
            regresar = p.get_by_role('link', name='Volver', exact=True)
            expect(regresar).to_have_count(1)
            regresar.click()
            expect(p).to_have_url(f'{base}/#/inicio')
            p.get_by_role('link', name='Explorar biblioteca').click()
            p.set_viewport_size({'width': 390, 'height': 844})
            fichas = p.locator('.ficha-tutorial')
            assert fichas.nth(0).bounding_box()['x'] == fichas.nth(1).bounding_box()['x']
            assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')

            espera_paquete = threading.Event()
            EstadoSimulado.espera_paquete = espera_paquete
            try:
                p.get_by_role('link', name='Abrir tutorial: Configurar Git', exact=False).click()
                expect(p.get_by_role('heading', name='Pasos del tutorial')).to_be_visible(timeout=4000)
                expect(p.get_by_text('Paso 1 de 3')).to_be_visible(timeout=4000)
                assert not espera_paquete.is_set()
            finally:
                espera_paquete.set()
                EstadoSimulado.espera_paquete = None
            p.set_viewport_size({'width': 1280, 'height': 900})
            p.goto(f'{base}/#/tutoriales/2')
            expect(p.get_by_text('Paso 1 de 3')).to_be_visible()
            medir_marca(p, 0.30, 0.40)

            p.get_by_role('button', name='Siguiente').click()
            expect(p.get_by_text('Paso 2 de 3')).to_be_visible()
            p.wait_for_function("() => document.querySelector('.visor-paso-tarjeta .imagen-captura')?.naturalWidth > 0")
            medir_marca(p, 0.13, 0.16)

            siguiente = p.get_by_role('button', name='Siguiente')
            siguiente.focus()
            p.keyboard.press('Enter')
            expect(p.get_by_text('Paso 3 de 3')).to_be_visible()
            expect(siguiente).to_be_disabled()
            expect(p.locator('.visor-tematico .paso-encabezado')).to_be_focused()
            p.wait_for_function("() => document.querySelector('.visor-paso-tarjeta .imagen-captura')?.naturalWidth > 0")
            medir_marca(p, 0.50, 0.49)

            # Comprobar cambio de tamaño a móvil (390 px) y regreso con Anterior
            p.set_viewport_size({'width': 390, 'height': 844})
            medir_marca(p, 0.50, 0.49)
            p.get_by_role('button', name='Anterior').click()
            expect(p.get_by_text('Paso 2 de 3')).to_be_visible()
            medir_marca(p, 0.13, 0.16)

            indice = p.get_by_role('navigation', name='Índice de pasos')
            primer_paso = indice.get_by_role('button', name='Ir al paso 1:', exact=False)
            primer_paso.press('Enter')
            expect(primer_paso).to_have_attribute('aria-current', 'step')
            expect(primer_paso).to_be_focused()
            expect(p.get_by_text('Paso 1 de 3')).to_be_visible()
            medir_marca(p, 0.30, 0.40)

            # 6. Comprobar degradación limpia si falta una captura o falla la carga
            p.set_viewport_size({'width': 1280, 'height': 900})
            p.goto(f'{base}/#/tutoriales/4')
            expect(p.get_by_text('Paso 1 de 2')).to_be_visible()
            expect(p.locator('.lectura-paso').get_by_text('Paso con enlace temporal faltante.')).to_be_visible()
            p.get_by_role('button', name='Siguiente').click()
            expect(p.get_by_text('Paso 2 de 2')).to_be_visible()
            expect(p.locator('.lectura-paso').get_by_text('Segundo paso sin imagen disponible.')).to_be_visible()

            # 7. Guardar sobre la copia local y recargar con el navegador sin red.
            EstadoSimulado.tutorial['estado'] = 'borrador'
            p.set_viewport_size({'width': 390, 'height': 844})
            iniciar_sesion(p, base, 'uno@example.invalid')
            p.goto(f'{base}/#/tutoriales/2/editar')
            expect(p.locator('#subtitulo-datos-borrador')).to_be_visible()
            assert p.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            p.wait_for_function('navigator.serviceWorker.controller !== null')
            titulo_servidor = EstadoSimulado.tutorial['titulo']
            texto_servidor = EstadoSimulado.pasos[0]['instruccion']
            ctx.set_offline(True)
            p.wait_for_function('!navigator.onLine')
            p.locator('#editor-titulo').fill('Borrador editado sin conexión')
            p.locator('#editor-descripcion').focus()
            p.keyboard.press('Tab')
            expect(p.get_by_role('button', name='Guardar datos del borrador')).to_be_focused()
            p.keyboard.press('Enter')
            expect(p.get_by_text('Datos generales guardados en este dispositivo.')).to_be_visible()
            secciones.get_by_role('button', name='Pasos', exact=True).click()
            p.get_by_role('button', name='Editar paso 1', exact=True).click()
            p.locator('#paso-instruccion').fill('Instrucción editada sin conexión.')
            p.locator('#subtitulo-form-paso').locator('..').get_by_role('button', name='Guardar cambios').click()
            expect(p.get_by_text('Paso guardado en este dispositivo.')).to_be_visible()

            p.reload()
            expect(p.locator('#editor-titulo')).to_have_value('Borrador editado sin conexión')
            expect(p.locator('.lista-pasos')).to_contain_text('Instrucción editada sin conexión.')
            expect(p.get_by_text('Pendiente:', exact=True)).to_be_visible()
            assert EstadoSimulado.tutorial['titulo'] == titulo_servidor
            assert EstadoSimulado.pasos[0]['instruccion'] == texto_servidor

            ctx.set_offline(False)
            expect(p.get_by_text('Cambios sincronizados con Supabase.')).to_be_visible()
            expect(p.get_by_text('Pendiente:', exact=True)).to_have_count(0)
            assert EstadoSimulado.tutorial['titulo'] == 'Borrador editado sin conexión'
            assert EstadoSimulado.pasos[0]['instruccion'] == 'Instrucción editada sin conexión.'

            # 8. Un cambio remoto impide aplicar una edición hecha sobre una versión anterior.
            ctx.set_offline(True)
            p.wait_for_function('!navigator.onLine')
            secciones.get_by_role('button', name='Datos', exact=True).click()
            p.locator('#editor-titulo').fill('Edición local en conflicto')
            p.get_by_role('button', name='Guardar datos del borrador').click()
            expect(p.get_by_text('Pendiente:', exact=True)).to_be_visible()
            EstadoSimulado.tutorial.update(
                titulo='Edición del servidor', fecha_actualizacion='2026-12-02T14:32:00Z'
            )
            ctx.set_offline(False)
            expect(p.get_by_text('Conflicto:', exact=True)).to_be_visible()
            expect(p.locator('#editor-titulo')).to_have_value('Edición local en conflicto')
            assert EstadoSimulado.tutorial['titulo'] == 'Edición del servidor'
            p.reload()
            expect(p.get_by_text('Conflicto:', exact=True)).to_be_visible()
            expect(p.locator('#editor-titulo')).to_have_value('Edición local en conflicto')
            secciones.get_by_role('button', name='Revisión', exact=True).click()
            expect(p.get_by_role('button', name='Enviar tutorial a revisión')).to_be_disabled()
            p.once('dialog', lambda dialogo: dialogo.accept())
            p.get_by_role('button', name='Cargar versión del servidor').click()
            secciones.get_by_role('button', name='Datos', exact=True).click()
            expect(p.locator('#editor-titulo')).to_have_value('Edición del servidor')
            expect(p.get_by_text('Conflicto:', exact=True)).to_have_count(0)
            p.goto(f'{base}/#/acceso')
            p.get_by_role('button', name='Mi cuenta').click()
            p.get_by_role('button', name='Cerrar sesión').click()
            expect(p.get_by_role('link', name='Iniciar sesi\u00f3n', exact=True)).to_be_visible()
            iniciar_sesion(p, base, 'dos@example.invalid')
            p.goto(f'{base}/#/tutoriales/2/editar')
            expect(p.get_by_text('Acceso denegado:', exact=False)).to_be_visible()
            ctx.set_offline(True)
            p.reload()
            expect(p.get_by_text('Abra este borrador con conexión', exact=False)).to_be_visible()
            expect(p.locator('#editor-titulo')).to_have_count(0)

            # 9. El Revisor retira un tutorial y el Creador recibe el motivo en el editor.
            ctx.set_offline(False)
            p.goto(f'{base}/#/tutoriales/4')
            baja = p.get_by_role('button', name='Dar de baja', exact=True)
            baja.click()
            modal = p.get_by_role('dialog', name='Dar de baja el tutorial')
            motivo = modal.get_by_role('textbox', name='Motivo de la baja (obligatorio)')
            expect(motivo).to_be_focused()
            motivo.fill('   ')
            modal.get_by_role('button', name='Confirmar baja').click()
            expect(modal.get_by_role('alert')).to_contain_text('Escribe un motivo')
            p.keyboard.press('Escape')
            expect(modal).not_to_be_visible()
            expect(baja).to_be_focused()
            baja.click()
            motivo.fill('Actualiza las capturas del tutorial.')
            modal.get_by_role('button', name='Confirmar baja').click()
            expect(p.get_by_text('Tutorial retirado del catálogo.', exact=False)).to_be_focused()
            expect(baja).to_have_count(0)
            historial = p.get_by_role('region', name='Historial de revisiones')
            expect(historial).to_contain_text('Retirado')
            expect(historial).to_contain_text('Actualiza las capturas del tutorial.')

            visita_publica = navegador.new_page()
            visita_publica.goto(f'{base}/#/tutoriales/4')
            expect(visita_publica.get_by_text('El tutorial solicitado no existe', exact=False)).to_be_visible()
            visita_publica.close()

            p.goto(f'{base}/#/acceso')
            p.get_by_role('button', name='Mi cuenta').click()
            p.get_by_role('button', name='Cerrar sesión').click()
            expect(p.get_by_role('link', name='Iniciar sesión', exact=True)).to_be_visible()
            iniciar_sesion(p, base, 'uno@example.invalid')
            p.goto(f'{base}/#/tutoriales/4/editar')
            expect(p.get_by_text('Motivo de la baja:', exact=True)).to_be_visible()
            expect(p.get_by_text('Actualiza las capturas del tutorial.', exact=False)).to_be_visible()

            assert not errores, errores
            navegador.close()
            print('OK pasos visuales y borrador offline: recarga, sincronización, conflicto y separación por cuenta.')


if __name__ == '__main__':
    main()
