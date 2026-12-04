import assert from 'node:assert/strict';
import { preview } from 'vite';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { Writable } from 'node:stream';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const ENV_PATH = path.join(RAIZ, '.env');
const OUT_HTTP = path.join(RAIZ, 'docs', 'hito3', 'fase23', 'evidencia_http_y_concurrencia.json');
const OUT_AXE = path.join(RAIZ, 'docs', 'hito3', 'accesibilidad', 'axe_sesiones_reales_fase23.json');

const CREADOR_EMAIL = 'creador.demo@tutorhub.example';
const REVISOR_EMAIL = 'revisor.demo@tutorhub.example';
const TUTORIAL_ID = 10;

const CHROME_CANDIDATES = [
  process.env.CHROMIUM_EXE,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
].filter(Boolean);

function cargarEnv() {
  if (!fs.existsSync(ENV_PATH)) {
    throw new Error('No se encontró .env en la raíz del proyecto.');
  }
  const text = fs.readFileSync(ENV_PATH, 'utf8');
  const url = text.match(/^VITE_SUPABASE_URL=(.+)$/m)?.[1]?.trim();
  const key = text.match(/^VITE_SUPABASE_PUBLISHABLE_KEY=(.+)$/m)?.[1]?.trim();
  if (!url || !key) {
    throw new Error('Falta VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en .env.');
  }
  assert.equal(new URL(url).origin, 'https://dpvakjwsgdohemwlongo.supabase.co');
  return { url, key };
}

function buscarAxeJs() {
  if (process.env.AXE_JS && fs.existsSync(process.env.AXE_JS)) {
    return process.env.AXE_JS;
  }
  const local = path.join(RAIZ, 'node_modules', 'axe-core', 'axe.min.js');
  if (fs.existsSync(local)) return local;
  const npxCache = path.join(process.env.LOCALAPPDATA ?? '', 'npm-cache', '_npx');
  if (npxCache && fs.existsSync(npxCache)) {
    for (const dir of fs.readdirSync(npxCache)) {
      const candidate = path.join(npxCache, dir, 'node_modules', 'axe-core', 'axe.min.js');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function leerSecretoOculto(promptText) {
  return new Promise((resolve) => {
    const silentOutput = new Writable({
      write(_chunk, _encoding, callback) {
        callback();
      },
    });
    const rl = readline.createInterface({
      input: process.stdin,
      output: silentOutput,
      terminal: true,
    });
    process.stdout.write(promptText);
    rl.question('', (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitForHttp(url, attempts = 30) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {}
    await sleep(350);
  }
  return false;
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    this.pageExceptions = [];
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });

    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        const txt = msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
        this.consoleErrors.push(txt);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.pageExceptions.push(msg.params.exceptionDetails?.text ?? 'exception');
      }
    });

    await this.send('Page.enable');
    await this.send('Runtime.enable');
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`Eval error: ${res.exceptionDetails.text}`);
    }
    return res.result.value;
  }

  close() {
    this.ws.close();
  }
}

async function iniciarSesionApi(supabaseUrl, apikey, email, password) {
  const res = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    throw new Error(`Fallo al autenticar ${email}: HTTP ${res.status}`);
  }
  return await res.json();
}

async function cerrarSesionApi(supabaseUrl, apikey, token) {
  await fetch(`${supabaseUrl}/auth/v1/logout?scope=local`, {
    method: 'POST',
    headers: { apikey, Authorization: `Bearer ${token}` },
  }).catch(() => {});
}

async function callApi(supabaseUrl, apikey, token, method, route, body = undefined, prefer = undefined) {
  const headers = { apikey };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (prefer) headers.Prefer = prefer;

  const res = await fetch(`${supabaseUrl}${route}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const txt = await res.text().catch(() => '');
  let data = null;
  try {
    data = txt ? JSON.parse(txt) : null;
  } catch {
    data = txt;
  }
  return { status: res.status, ok: res.ok, data };
}

async function auditarVistasEnChrome(baseUrl, axeSource, storageKey, sessionObj, rutas, rolNombre) {
  const chromeExe = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  if (!chromeExe) {
    throw new Error('No se encontró Chrome/Chromium instalado para la auditoría axe-core.');
  }

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tutorhub-f23-axe-'));
  const portFile = path.join(userDataDir, 'DevToolsActivePort');
  const chrome = spawn(
    chromeExe,
    [
      '--headless=new',
      '--window-size=1280,900',
      '--disable-gpu',
      '--no-sandbox',
      '--no-first-run',
      `--user-data-dir=${userDataDir}`,
      '--remote-debugging-port=0',
      `${baseUrl}/#/acceso`,
    ],
    { stdio: 'ignore' }
  );

  const salida = new Promise(resolve => chrome.once('close', resolve));
  let spawnError;
  chrome.once('error', error => { spawnError = error; });
  let cdp;
  try {
    for (let i = 0; !fs.existsSync(portFile) && i < 50 && !spawnError; i++) await sleep(200);
    if (spawnError) throw spawnError;
    const cdpPort = Number(fs.readFileSync(portFile, 'utf8').split('\n')[0]);
    if (!(await waitForHttp(`http://127.0.0.1:${cdpPort}/json/version`))) {
      throw new Error('No inició Chrome DevTools para auditoría.');
    }
    await sleep(900);
    const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    const pageTarget = targets.find(t => t.type === 'page' && new URL(t.url).origin === baseUrl);
    cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
    await cdp.connect();

    // Sembrar sesión autenticada en localStorage (memoria temporal de este perfil efímero)
    await cdp.eval(`(() => {
      localStorage.setItem(${JSON.stringify(storageKey)}, ${JSON.stringify(JSON.stringify(sessionObj))});
    })()`);
    await cdp.send('Page.reload');
    await sleep(1400);

    for (const r of rutas) {
      await cdp.eval(`window.location.hash = ${JSON.stringify(r.hash)}`);

      // Asegurar ancho desktop antes de validar contenido y ejecutar axe
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1280,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await cdp.eval(`document.documentElement.style.zoom = ''`);

      let estadoDom = null;
      for (let intento = 0; intento < 40; intento++) {
        await sleep(250);
        estadoDom = await cdp.eval(`({
          title: document.title,
          h2: document.querySelector('h2')?.textContent?.trim() ?? '',
          textSample: document.body.innerText
        })`);
        if (!r.mustContain || estadoDom.textSample.includes(r.mustContain)) {
          break;
        }
      }

      if (r.mustContain && !estadoDom.textSample.includes(r.mustContain)) {
        throw new Error(`La vista ${r.hash} no renderizó "${r.mustContain}". Mostró: ${estadoDom.textSample}`);
      }

      // Inyectar axe-core y evaluar WCAG 2.0 / 2.1 / 2.2 A y AA
      await cdp.eval(axeSource);
      const axeRes = await cdp.eval(`(async () => {
        const res = await axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] }
        });
        return {
          passes: res.passes.length,
          violations: res.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })),
          contrastChecked: res.passes.some(p => p.id === 'color-contrast')
        };
      })()`);
      registrar(OUT_AXE, { rol: rolNombre, ruta: r.hash, axe: axeRes });
      assert.equal(axeRes.violations.length, 0, `Violaciones axe en ${r.hash}: ${JSON.stringify(axeRes.violations)}`);

      // Reflujo 390 px
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 390,
        height: 844,
        deviceScaleFactor: 1,
        mobile: true,
      });
      await sleep(250);
      const reflow390 = await cdp.eval(`({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth
      })`);
      assert.ok(
        reflow390.scrollWidth <= reflow390.innerWidth,
        `Desbordamiento horizontal a 390px en ${r.hash}: ${reflow390.scrollWidth}/${reflow390.innerWidth}`
      );

      // Aproximación de reflujo. El zoom real del navegador requiere prueba manual.
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 640,
        height: 450,
        deviceScaleFactor: 2,
        mobile: false,
      });
      await sleep(250);
      const zoom200 = await cdp.eval(`({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth
      })`);
      assert.ok(
        zoom200.scrollWidth <= zoom200.innerWidth,
        `Desbordamiento al 200% en ventana 1280px en ${r.hash}: ${zoom200.scrollWidth}/${zoom200.innerWidth}`
      );

      registrar(OUT_AXE, {
        rol: rolNombre,
        vista: r.nombre,
        ruta: r.hash,
        title: estadoDom.title,
        h2: estadoDom.h2,
        axePasses: axeRes.passes,
        axeViolations: axeRes.violations.length,
        contrastChecked: axeRes.contrastChecked,
        reflow390: `${reflow390.scrollWidth}/${reflow390.innerWidth}`,
        viewportSimulado640: `${zoom200.scrollWidth}/${zoom200.innerWidth}`,
      });
    }

    assert.equal(cdp.pageExceptions.length, 0, `Excepciones no capturadas (${rolNombre}): ${cdp.pageExceptions.join('; ')}`);
    assert.equal(cdp.consoleErrors.length, 0, `Errores de consola (${rolNombre}): ${cdp.consoleErrors.join('; ')}`);
  } finally {
    cdp?.close();
    chrome.kill();
    await Promise.race([salida, sleep(3000)]);
    try {
      await fs.promises.rm(userDataDir, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 });
    } catch (error) {
      console.warn('Perfil temporal pendiente de limpieza:', userDataDir, error.code);
    }
  }
}

const ejecucion = new Date().toISOString();
function registrar(destino, observacion) {
  const archivo = destino.replace('.json', '-' + ejecucion.replace(/[:.]/g, '-') + '.jsonl');
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.appendFileSync(archivo, JSON.stringify({ fecha: new Date().toISOString(), ...observacion }) + '\n');
}

async function main() {
  const { url, key } = cargarEnv();
  const axe = buscarAxeJs();
  assert.ok(axe, 'Indica la ruta de axe.min.js mediante AXE_JS.');
  const fuente = fs.readFileSync(axe, 'utf8');
  const servidor = await preview({ root: RAIZ, preview: { host: '127.0.0.1', port: 0 } });
  const base = 'http://127.0.0.1:' + servidor.httpServer.address().port;
  const sesiones = [];
  try {
    for (const [correo, rol, id] of [[CREADOR_EMAIL, 'Creador', 5], [REVISOR_EMAIL, 'Revisor', 4]]) {
      const sesion = await iniciarSesionApi(url, key, correo, await leerSecretoOculto('Contraseña de ' + correo + ': '));
      sesiones.push(sesion);
      const perfil = await callApi(url, key, sesion.access_token, 'GET', '/rest/v1/usuarios?select=id,rol&auth_user_id=eq.' + sesion.user.id);
      assert.deepEqual(perfil.data, [{ id, rol }]);
    }
    async function api(rol, metodo, ruta, cuerpo) {
      const r = await callApi(url, key, sesiones[rol].access_token, metodo, '/rest/v1/' + ruta, cuerpo);
      registrar(OUT_HTTP, { rol: rol ? 'Revisor' : 'Creador', metodo, ruta, status: r.status });
      assert.ok(r.ok, 'HTTP ' + r.status + ' en ' + ruta);
      return r.data;
    }
    const tutorial = async () => {
      const [t] = await api(0, 'GET', 'tutoriales?id=eq.10&select=id,autor_id,titulo,estado,fecha_actualizacion');
      assert.equal(t?.autor_id, 5);
      assert.equal(t.titulo, 'Configuración de Git y control de versiones en VS Code');
      return t;
    };
    const historial = () => api(0, 'GET', 'revisiones?tutorial_id=eq.10&select=resultado,revisor_id&order=id.asc');
    const pasos = await api(0, 'GET', 'pasos_tutorial?tutorial_id=eq.10&select=id,orden,instruccion&order=orden.asc');
    assert.equal(pasos.length, 2);
    assert.match(pasos[1].instruccion, /git config --list/);
    let t = await tutorial();
    if (t.estado !== 'publicado') assert.deepEqual(await historial(), [{ resultado: 'Devuelto', revisor_id: 4 }]);
    async function auditar(indice, rutas) {
      await auditarVistasEnChrome(base, fuente, 'sb-dpvakjwsgdohemwlongo-auth-token', sesiones[indice], rutas, indice ? 'Revisor' : 'Creador');
    }
    if (t.estado === 'borrador') {
      await auditar(0, [
        { nombre: 'Mis tutoriales', hash: '#/', mustContain: t.titulo },
        { nombre: 'Nuevo tutorial', hash: '#/nuevo', mustContain: 'Crear tutorial en borrador' },
        { nombre: 'Editor', hash: '#/tutoriales/10/editar', mustContain: 'Últimas observaciones de revisión (Devuelto)' },
        { nombre: 'Detalle', hash: '#/tutoriales/10', mustContain: 'Historial de revisiones' }
      ]);
      await api(0, 'POST', 'rpc/enviar_tutorial_revision', { p_tutorial_id: TUTORIAL_ID });
      t = await tutorial();
      assert.equal(t.estado, 'en_revision');
    }
    if (t.estado === 'en_revision') {
      await auditar(1, [
        { nombre: 'Bandeja', hash: '#/revisiones', mustContain: t.titulo },
        { nombre: 'Revisión', hash: '#/revisiones/10', mustContain: 'Emitir dictamen de revisión' },
        { nombre: 'Acceso', hash: '#/acceso', mustContain: REVISOR_EMAIL }
      ]);
      console.log('Tutorial listo para el dictamen humano en la bandeja del Revisor.');
      return;
    }
    assert.equal(t.estado, 'publicado');
    assert.deepEqual(await historial(), [{ resultado: 'Devuelto', revisor_id: 4 }, { resultado: 'Aprobado', revisor_id: 4 }]);
    registrar(OUT_HTTP, { tutorial: TUTORIAL_ID, estado: t.estado, historial: ['Devuelto', 'Aprobado'] });
    console.log('Publicación e historial verificados.');
  } finally {
    await Promise.all(sesiones.map(s => cerrarSesionApi(url, key, s.access_token)));
    await servidor.close();
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });