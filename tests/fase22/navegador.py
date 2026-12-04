"""Playwright + Chromium. API de prueba en loopback; la build temporal solo conoce esa API."""
import json
import os
import socket
import subprocess
import tempfile
import threading
from contextlib import contextmanager
from functools import partial
from http.server import BaseHTTPRequestHandler, SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from uuid import UUID

from playwright.sync_api import expect, sync_playwright

RAIZ = Path(__file__).resolve().parents[2]
FECHA = '2026-11-30T15:00:00Z'
PRIVADO = 'Borrador exclusivo de la creadora'
PUBLICO = 'Preparar el aula virtual'
esperando = threading.Event()
liberar = threading.Event()

def tutorial(i, titulo, estado):
    return dict(id=i, titulo=titulo, estado=estado, descripcion='Material docente', formato='paso-a-paso',
                fecha_creacion=FECHA, fecha_actualizacion=None, categoria_id=1, autor_id=1,
                categorias={'nombre':'Docencia'})

class API(BaseHTTPRequestHandler):
    historial_denegado = False
    red = True
    pausar_listado = False
    rpc_recibidas = []
    asistente_falla = False
    asistente_peticiones = []
    tutoriales_creados = []
    def log_message(self, *args):
        pass
    def respuesta(self, datos, status=200):
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.send_header('Access-Control-Allow-Origin','*')
        self.send_header('Access-Control-Allow-Headers','*')
        self.send_header('Access-Control-Allow-Methods','GET,POST,OPTIONS,PATCH,DELETE')
        self.send_header('Vary','Origin')
        self.end_headers()
        if status!=204:
            try: self.wfile.write(json.dumps(datos,ensure_ascii=False).encode())
            except (BrokenPipeError,ConnectionError): pass
    def do_OPTIONS(self):
        self.respuesta(None,204)
    def do_POST(self):
        url=urlsplit(self.path)
        if url.path=='/auth/v1/token':
            datos=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            revisor=datos['email']=='dos@example.invalid'
            user=dict(id=str(UUID(int=2 if revisor else 1)),email=datos['email'],aud='authenticated',
                      role='authenticated',app_metadata={},user_metadata={},created_at=FECHA)
            self.respuesta(dict(user=user,access_token='sesion-local-dos' if revisor else 'sesion-local-uno',
                                refresh_token='solo-fixture',token_type='bearer',expires_in=3600))
        elif url.path=='/auth/v1/logout': self.respuesta(None,204)
        elif url.path=='/functions/v1/asistente-tutorial':
            largo=int(self.headers.get('Content-Length','0'))
            datos=json.loads(self.rfile.read(largo)) if largo>0 else {}
            auth=self.headers.get('Authorization','')
            API.asistente_peticiones.append((auth,datos))
            if auth.endswith('sesion-local-dos'):
                self.respuesta({'error':'El asistente está disponible para cuentas con rol Creador.'},403)
            elif not auth.endswith('sesion-local-uno'):
                self.respuesta({'error':'Inicia sesión para usar el asistente de IA.'},401)
            elif API.asistente_falla:
                self.respuesta({'error':'El servicio de sugerencias no respondió correctamente. Puedes completar el tutorial manualmente.'},503)
            else:
                self.respuesta({'titulo':'Ramas en Git desde VS Code',
                                'descripcion':'Aprende a crear una rama y publicar cambios sin afectar main.'})
        elif url.path=='/rest/v1/tutoriales':
            largo=int(self.headers.get('Content-Length','0'))
            datos=json.loads(self.rfile.read(largo)) if largo>0 else {}
            auth=self.headers.get('Authorization','')
            if not auth.endswith('sesion-local-uno'):
                self.respuesta({'message':'permission denied'},403)
            else:
                creado={**tutorial(4,datos['titulo'],'borrador'),
                        'descripcion':datos.get('descripcion'),
                        'formato':datos['formato'],
                        'categoria_id':datos['categoria_id']}
                API.tutoriales_creados.append(creado)
                self.respuesta([creado],201)
        elif '/rest/v1/rpc/' in url.path:
            funcion=url.path.rsplit('/',1)[-1]
            params=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            API.rpc_recibidas.append((funcion,params))
            if funcion=='guardar_paso_tutorial':
                self.respuesta({**{k[2:]:v for k,v in params.items()},'id':9,'orden':2})
            elif funcion=='enviar_tutorial_revision': self.respuesta(tutorial(2,PRIVADO,'en_revision'))
            elif funcion=='registrar_revision_tutorial':
                self.respuesta(dict(tutorial=tutorial(3,'Compartir materiales','publicado'),revision=dict(
                    id=1,resultado='Aprobado',observaciones=None,tutorial_id=3,revisor_id=2,fecha_revision=FECHA)))
            else: self.respuesta(None,404)
        else: self.respuesta({'message':'Operación fuera de la fixture'},404)
    def do_GET(self):
        if not API.red:
            self.connection.shutdown(socket.SHUT_RDWR)
            self.connection.close()
            return
        url=urlsplit(self.path)
        q=parse_qs(url.query)
        tabla=url.path.split('/')[-1]
        auth=self.headers.get('Authorization','')
        uno=auth.endswith('sesion-local-uno')
        dos=auth.endswith('sesion-local-dos')
        publicado=tutorial(1,PUBLICO,'publicado')
        borrador=tutorial(2,PRIVADO,'borrador')
        entrega=tutorial(3,'Compartir materiales','en_revision')
        paso=dict(id=1,tutorial_id=1,orden=1,instruccion='Abra el aula',captura_url='/adjunto?firma=solo-fixture',
                  posicion_x=.1,posicion_y=.2,elemento_html='marca-dom-privada',texto_elemento=None,pagina_url=None)
        if tabla=='usuarios': self.respuesta([dict(id=1 if uno else 2,rol='Creador' if uno else 'Revisor')])
        elif tabla=='categorias': self.respuesta([dict(id=1,nombre='Docencia')])
        elif tabla=='pasos_tutorial': self.respuesta([paso])
        elif tabla=='revisiones':
            if API.historial_denegado: self.respuesta({'message':'permission denied'},403)
            else: self.respuesta([])
        elif tabla=='tutoriales':
            if API.pausar_listado and uno and 'id' not in q:
                esperando.set()
                liberar.wait(7)
            filas=[publicado] + ([borrador,entrega] if uno or dos else [])
            if 'estado' in q: filas=[f for f in filas if 'eq.'+f['estado']==q['estado'][0]]
            if 'id' in q: filas=[f for f in filas if 'eq.'+str(f['id'])==q['id'][0]]
            if 'pasos_tutorial(' in q.get('select',[''])[0]:
                for f in filas: f['pasos_tutorial']=[paso]
            self.respuesta(filas)
        else: self.respuesta({'message':'Desconocido'},404)

class Sitio(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

@contextmanager
def servidor(handler):
    with ThreadingHTTPServer(('127.0.0.1',0),handler) as http:
        hilo=threading.Thread(target=http.serve_forever,daemon=True)
        hilo.start()
        try: yield 'http://127.0.0.1:'+str(http.server_port)
        finally: http.shutdown(); hilo.join()

def ir(pagina, base, ruta):
    pagina.goto(base+'/#/'+ruta)

def ingreso(pagina, base, correo):
    ir(pagina,base,'acceso')
    pagina.locator('#correo-auth').fill(correo)
    pagina.locator('#contrasena-auth').fill('solo-navegador-local')
    pagina.get_by_role('button', name='Iniciar sesión', exact=True).click()
    expect(pagina.get_by_role('button', name='Mi cuenta')).to_be_visible()
    expect(pagina).to_have_url(f'{base}/#/')

def accesibilidad(pagina):
    for ancho in (390,640,1280):
        pagina.set_viewport_size({'width':ancho,'height':800})
        assert pagina.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if os.getenv('AXE_JS'):
        pagina.add_script_tag(path=os.environ['AXE_JS'])
        fallas=pagina.evaluate("""async () => (await axe.run(document,{runOnly:{type:'tag',values:[
            'wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}})).violations.map(v=>v.id)""")
        assert not fallas, fallas

with tempfile.TemporaryDirectory() as dist, servidor(API) as api:
    subprocess.run(['node','node_modules/vite/bin/vite.js','build','--outDir',dist],
                   cwd=RAIZ,env={**os.environ,'VITE_SUPABASE_URL':api,
                                 'VITE_SUPABASE_PUBLISHABLE_KEY':'sb_publishable_fixture'},check=True)
    with servidor(partial(Sitio,directory=dist)) as base, sync_playwright() as pw:
        navegador=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_EXE'))
        ctx=navegador.new_context()
        print('Chromium',navegador.version)
        p=ctx.new_page()
        errores=[]
        p.on('pageerror',lambda e:errores.append(str(e)))
        ir(p,base,'')
        p.wait_for_function('!!navigator.serviceWorker.controller')
        p.reload()
        expect(p.get_by_text(PUBLICO,exact=True)).to_be_visible()
        accesibilidad(p)
        ir(p,base,'tutoriales/1')
        expect(p.get_by_text('Abra el aula',exact=False)).to_be_visible()
        accesibilidad(p)
        ir(p,base,'nuevo')
        p.get_by_role('button',name='Crear tutorial en borrador').click()
        expect(p.locator('#titulo')).to_be_focused()
        accesibilidad(p)
        ir(p,base,'revisiones')
        expect(p.get_by_text('La Bandeja de revisión requiere iniciar sesión',exact=False)).to_be_visible()
        p.evaluate("""async () => {
            await caches.open('tutorhub-v2'); await caches.open('otra-aplicacion');
        }""")
        ingreso(p,base,'uno@example.invalid')
        avatar = p.get_by_role('button', name='Mi cuenta')
        panel = p.get_by_role('region', name='Mi cuenta')
        p.set_viewport_size({'width':320,'height':800})
        avatar.focus()
        avatar.press('Enter')
        expect(panel.get_by_text('uno@example.invalid')).to_be_visible()
        expect(panel.get_by_text('Creador', exact=True)).to_be_visible()
        expect(panel.get_by_role('link')).to_have_count(0)
        assert p.evaluate('document.querySelector("#panel-cuenta").getBoundingClientRect().left >= 0')
        avatar.press('Tab')
        expect(panel.get_by_role('button', name='Cerrar sesión')).to_be_focused()
        p.keyboard.press('Escape')
        expect(panel).to_be_hidden()
        expect(avatar).to_be_focused()
        p.set_viewport_size({'width':1280,'height':800})
        expect(p.get_by_role('navigation', name='Principal').get_by_role('link', name='Biblioteca')).to_be_visible()
        expect(p.get_by_role('link', name='Crear tutorial', exact=True)).to_be_visible()
        avatar.click()
        p.locator('#busqueda-global').click()
        expect(panel).to_be_hidden()
        p.wait_for_function("async () => !(await caches.has('tutorhub-v2'))")
        assert p.evaluate("caches.has('otra-aplicacion')")
        ir(p,base,'tutoriales/2/editar')
        expect(p.locator('#subtitulo-datos-borrador')).to_be_visible()
        accesibilidad(p)
        p.locator('#paso-instruccion').fill('Guarde los cambios')
        p.locator('#paso-captura').fill('/icono-192.png')
        p.locator('#paso-pos-x').fill('0.5')
        p.locator('#paso-pos-y').fill('0.5')
        p.get_by_role('button',name='Agregar paso al borrador').click()
        expect(p.get_by_text('Se guardó el paso 2.')).to_be_visible()
        p.get_by_role('button',name='Enviar tutorial a revisión').click()
        expect(p.get_by_text('fue enviado a revisión correctamente',exact=False)).to_be_visible()
        assert [(n,v['p_tutorial_id']) for n,v in API.rpc_recibidas]==[
            ('guardar_paso_tutorial',2),('enviar_tutorial_revision',2)]
        API.historial_denegado=True
        p.reload()
        expect(p.get_by_role('alert').filter(has_text='permisos')).to_be_visible()
        ir(p,base,'tutoriales/1')
        expect(p.get_by_role('heading',name=PUBLICO)).to_be_visible()
        expect(p.get_by_role('alert').filter(has_text='permisos')).to_be_visible()
        API.historial_denegado=False
        p.get_by_role('button',name='Reintentar historial').click()
        expect(p.get_by_text('Este tutorial todavía no tiene dictámenes registrados.')).to_be_visible()
        ir(p,base,'nuevo')
        p.locator('#titulo').fill('Mi borrador previo')
        p.locator('#descripcion').fill('Descripción escrita por el usuario')
        p.locator('#idea-asistente').fill('Cómo crear una rama en Git desde VS Code')
        p.get_by_role('button',name='Generar sugerencia').click()
        expect(p.get_by_role('heading',name='Propuesta sugerida')).to_be_visible()
        expect(p.get_by_text('Ramas en Git desde VS Code')).to_be_visible()
        expect(p.get_by_text('Aprende a crear una rama y publicar cambios sin afectar main.')).to_be_visible()
        expect(p.locator('#titulo')).to_have_value('Mi borrador previo')
        expect(p.locator('#descripcion')).to_have_value('Descripción escrita por el usuario')
        assert len(API.tutoriales_creados)==0
        assert len(API.asistente_peticiones)==1 and API.asistente_peticiones[0][0]=='Bearer sesion-local-uno'

        p.get_by_role('button',name='Aplicar al formulario').click()
        expect(p.get_by_text('Ya escribiste contenido en el formulario',exact=False)).to_be_visible()
        expect(p.get_by_role('button',name='Sí, reemplazar contenido')).to_be_visible()
        expect(p.get_by_role('button',name='Cancelar y conservar mi texto')).to_be_visible()
        expect(p.locator('#titulo')).to_have_value('Mi borrador previo')
        expect(p.locator('#descripcion')).to_have_value('Descripción escrita por el usuario')
        assert len(API.tutoriales_creados)==0
        p.get_by_role('button',name='Cancelar y conservar mi texto').click()
        expect(p.get_by_role('button',name='Sí, reemplazar contenido')).to_have_count(0)
        expect(p.locator('#titulo')).to_have_value('Mi borrador previo')
        expect(p.locator('#descripcion')).to_have_value('Descripción escrita por el usuario')
        assert len(API.tutoriales_creados)==0

        p.get_by_role('button',name='Aplicar al formulario').click()
        p.get_by_role('button',name='Sí, reemplazar contenido').click()
        expect(p.locator('#titulo')).to_have_value('Ramas en Git desde VS Code')
        expect(p.locator('#descripcion')).to_have_value('Aprende a crear una rama y publicar cambios sin afectar main.')
        expect(p.locator('#titulo')).to_be_focused()
        assert len(API.tutoriales_creados)==0

        API.asistente_falla=True
        p.locator('#idea-asistente').fill('Segunda idea cuando falla el asistente')
        p.get_by_role('button',name='Generar sugerencia').click()
        expect(p.locator('.asistente-alerta[role="alert"]')).to_contain_text('El servicio de sugerencias no respondió correctamente. Puedes completar el tutorial manualmente.')
        p.locator('#titulo').fill('Tutorial guardado manualmente tras fallo del asistente')
        p.locator('#categoria').select_option('1')
        p.locator('#formato').select_option('paso-a-paso')
        p.locator('#descripcion').fill('Escrito manualmente aunque la IA falló.')
        p.get_by_role('button',name='Crear tutorial en borrador').click()
        expect(p.get_by_text('se guardó como borrador.',exact=False)).to_be_visible()
        assert len(API.tutoriales_creados)==1
        assert API.tutoriales_creados[0]['titulo']=='Tutorial guardado manualmente tras fallo del asistente'
        API.asistente_falla=False

        p.locator('#titulo').fill('Texto exclusivo de la cuenta uno')

        otra=ctx.new_page()
        ir(otra,base,'')
        expect(otra.get_by_text(PRIVADO,exact=True)).to_be_visible()
        API.pausar_listado=True
        # Recarga con petición anterior pendiente en esta pestaña.
        otra.reload(wait_until='domcontentloaded')
        assert esperando.wait(4)
        ir(p,base,'acceso')
        p.get_by_role('button', name='Mi cuenta').click()
        p.get_by_role('button',name='Cerrar sesión').click()
        expect(p.get_by_role('link', name='Iniciar sesi\u00f3n', exact=True)).to_be_visible()
        p.get_by_role('link', name='Iniciar sesi\u00f3n', exact=True).click()
        expect(p.locator('#correo-auth')).to_be_visible()
        assert p.evaluate("sessionStorage.getItem('tutorhub.borrador')") is None
        expect(otra.get_by_role('heading',name='Tutoriales publicados')).to_be_visible()
        API.pausar_listado=False
        liberar.set()
        expect(otra.get_by_text(PRIVADO,exact=True)).to_have_count(0)
        ingreso(p,base,'dos@example.invalid')
        avatar.click()
        expect(panel.get_by_text('Revisor', exact=True)).to_be_visible()
        expect(panel.get_by_role('link')).to_have_count(0)
        expect(p.get_by_role('navigation', name='Principal').get_by_role('link', name='Bandeja de revisión')).to_be_visible()
        p.keyboard.press('Escape')
        ir(p,base,'revisiones')
        expect(p.get_by_text('Compartir materiales',exact=True)).to_be_visible()
        accesibilidad(p)
        ir(p,base,'revisiones/3')
        expect(p.locator('#dictamen-aprobado')).to_be_visible()
        p.get_by_role('button', name='Confirmar dictamen de revisión').click()
        expect(p.locator('#dictamen-aprobado')).to_be_focused()
        accesibilidad(p)
        p.locator('#dictamen-aprobado').check()
        p.get_by_role('button',name='Confirmar dictamen de revisión').click()
        expect(p.get_by_text('fue aprobado y ahora está Publicado',exact=False)).to_be_visible()
        assert API.rpc_recibidas[-1]==('registrar_revision_tutorial',
               {'p_tutorial_id':3,'p_resultado':'Aprobado','p_observaciones':None,'p_fecha_esperada':None})
        ir(p,base,'acceso')
        p.get_by_role('button', name='Mi cuenta').click()
        p.get_by_role('button',name='Cerrar sesión').click()
        expect(p.get_by_role('link', name='Iniciar sesi\u00f3n', exact=True)).to_be_visible()
        p.get_by_role('link', name='Iniciar sesi\u00f3n', exact=True).click()
        expect(p.locator('#correo-auth')).to_be_visible()

        # Examinar sólo las cachés de esta prueba. Las claves de petición carecen de credenciales.
        entradas=p.evaluate("""async () => {
            let filas=[];
            for(const nombre of await caches.keys()){
                const c=await caches.open(nombre);
                for(const r of await c.keys()){
                    if(!nombre.startsWith('tutorhub-publico-'))continue;
                    filas.push({url:r.url,headers:[...r.headers],body:await (await c.match(r)).text()});
                }
            } return filas;
        }""")
        assert len(entradas)==2, [x['url'] for x in entradas]
        for x in entradas:
            assert 'estado=eq.publicado' in x['url'] and not x['headers']
            assert all(v not in x['body'] for v in [PRIVADO,'solo-fixture','marca-dom-privada'])
        ir(p,base,'')
        API.red=False
        ctx.set_offline(True)
        p.reload()
        expect(p.get_by_text(PUBLICO,exact=True)).to_be_visible()
        expect(p.get_by_text('Copia guardada el',exact=False)).to_be_visible()
        ir(p,base,'tutoriales/1')
        expect(p.get_by_text('Copia pública guardada el',exact=False)).to_be_visible()
        expect(p.get_by_text('Abra el aula',exact=False)).to_be_visible()
        # El mismo URL con Authorization o una consulta fuera de la lista nunca recibe copia.
        url=next(x['url'] for x in entradas if '&order=' in x['url'])
        for cabeceras,sufijo in [({'Authorization':'Bearer sesion-local-caducada'},''),
                                 ({},'&limit=1')]:
            recibida=p.evaluate("""async ([url,h]) => {
                try { return (await fetch(url,{credentials:'omit',cache:'no-store',
                  headers:{apikey:'sb_publishable_fixture',...h}})).ok; } catch { return false; }
            }""",[url+sufijo,cabeceras])
            assert not recibida
        ir(p,base,'tutoriales/99')
        expect(p.get_by_role('alert')).to_be_visible()
        assert not errores, errores
        navegador.close()
        print('OK seis vistas, asistente de IA, foco, reflujo, roles, 403, dos pestañas, logout, cambio de cuenta y lectura pública offline.')
        if os.getenv('AXE_JS'): print('OK axe-core WCAG A/AA en las seis vistas con datos controlados.')
