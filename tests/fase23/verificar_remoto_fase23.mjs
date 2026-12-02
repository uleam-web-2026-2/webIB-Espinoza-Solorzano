import assert from 'node:assert/strict';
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
const FECHA_ENTREGA_1 = '2026-12-01T02:56:12.576658+00:00';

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
  return { url, key };
}

function buscarAxeJs() {
  if (process.env.AXE_JS && fs.existsSync(process.env.AXE_JS)) {
    return process.env.AXE_JS;
  }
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

function resumenRechazo(nombre, res) {
  const rejected = !res.ok || (Array.isArray(res.data) && res.data.length === 0);
  assert.equal(rejected, true, `Se esperaba rechazo para ${nombre}, pero devolvió HTTP ${res.status}`);
  return {
    prueba: nombre,
    status: res.status,
    rejected: true,
    rowsModified: Array.isArray(res.data) ? res.data.length : null,
    code: res.data?.code ?? null,
    message: res.data?.message ?? null,
  };
}

async function auditarVistasEnChrome(baseUrl, axeSource, storageKey, sessionObj, rutas, rolNombre) {
  const chromeExe = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
  if (!chromeExe) {
    throw new Error('No se encontró Chrome/Chromium instalado para la auditoría axe-core.');
  }

  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tutorhub-f23-axe-'));
  const cdpPort = rolNombre === 'Creador' ? 9251 : 9252;
  const chrome = spawn(
    chromeExe,
    [
      '--headless=new',
      '--window-size=1280,900',
      '--disable-gpu',
      '--no-sandbox',
      '--no-first-run',
      `--user-data-dir=${userDataDir}`,
      `--remote-debugging-port=${cdpPort}`,
      `${baseUrl}/#/acceso`,
    ],
    { stdio: 'ignore' }
  );

  const resultados = [];
  try {
    if (!(await waitForHttp(`http://127.0.0.1:${cdpPort}/json/version`))) {
      throw new Error('No inició Chrome DevTools para auditoría.');
    }
    await sleep(900);
    const targets = await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json();
    const pageTarget = targets.find((t) => t.type === 'page');
    const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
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
          textSample: document.body.innerText.slice(0, 800)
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

      // Zoom real al 200 % sobre ventana de 1280 px (viewport CSS efectivo 640x450 con escala 2 + CSS zoom)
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

      resultados.push({
        rol: rolNombre,
        vista: r.nombre,
        ruta: r.hash,
        title: estadoDom.title,
        h2: estadoDom.h2,
        axePasses: axeRes.passes,
        axeViolations: axeRes.violations.length,
        contrastChecked: axeRes.contrastChecked,
        reflow390: `${reflow390.scrollWidth}/${reflow390.innerWidth}`,
        zoom200En1280: `${zoom200.scrollWidth}/${zoom200.innerWidth}`,
      });
    }

    assert.equal(cdp.pageExceptions.length, 0, `Excepciones no capturadas (${rolNombre}): ${cdp.pageExceptions.join('; ')}`);
    assert.equal(cdp.consoleErrors.length, 0, `Errores de consola (${rolNombre}): ${cdp.consoleErrors.join('; ')}`);
    cdp.close();
  } finally {
    chrome.kill('SIGKILL');
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
  return resultados;
}

async function main() {
  const { url: supabaseUrl, key: apikey } = cargarEnv();
  const axePath = buscarAxeJs();
  if (!axePath) {
    throw new Error('No se encontró axe.min.js. Ejecuta primero npx lighthouse --version o define AXE_JS.');
  }
  const axeSource = fs.readFileSync(axePath, 'utf8');

  const passCreador = await leerSecretoOculto(`Contraseña de ${CREADOR_EMAIL}: `);
  const passRevisor = await leerSecretoOculto(`Contraseña de ${REVISOR_EMAIL}: `);

  // Asegurar servidor preview en http://localhost:4173
  let previewProc = null;
  const baseUrl = 'http://localhost:4173';
  if (!(await waitForHttp(baseUrl, 2))) {
    previewProc = spawn('npx.cmd', ['vite', 'preview', '--port', '4173', '--strictPort'], {
      cwd: RAIZ,
      shell: true,
      stdio: 'ignore',
    });
    if (!(await waitForHttp(baseUrl, 30))) {
      throw new Error('No se pudo iniciar vite preview en 4173.');
    }
  }

  let creadorSession = null;
  let revisorSession = null;

  try {
    creadorSession = await iniciarSesionApi(supabaseUrl, apikey, CREADOR_EMAIL, passCreador);
    const tokC = creadorSession.access_token;
    const uidC = creadorSession.user.id;
    const storageKey = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;

    // ===== BLOQUE A: Creador HTTP + Concurrencia + Seguridad (tutorial 10 en borrador) =====
    const rPerfilC = await callApi(supabaseUrl, apikey, tokC, 'GET', `/rest/v1/usuarios?select=id,rol&auth_user_id=eq.${uidC}`);
    assert.equal(rPerfilC.data?.[0]?.id, 5);
    assert.equal(rPerfilC.data?.[0]?.rol, 'Creador');

    const rTutPre = await callApi(supabaseUrl, apikey, tokC, 'GET', `/rest/v1/tutoriales?id=eq.${TUTORIAL_ID}&select=id,estado,fecha_actualizacion,autor_id`);
    assert.equal(rTutPre.data?.[0]?.estado, 'borrador', `El tutorial ${TUTORIAL_ID} debe estar en borrador al iniciar el script.`);

    const rPasosPre = await callApi(supabaseUrl, apikey, tokC, 'GET', `/rest/v1/pasos_tutorial?tutorial_id=eq.${TUTORIAL_ID}&select=*&order=orden.asc`);
    assert.equal(rPasosPre.data?.length, 2, 'Deben existir exactamente 2 pasos corregidos en el tutorial 10.');
    const [paso1, paso2] = rPasosPre.data;

    // Concurrencia segura en borrador: intercambiar_orden_pasos + guardar_paso_tutorial en paralelo
    const [resConcSwap, resConcSave] = await Promise.all([
      callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/rpc/intercambiar_orden_pasos', {
        p_tutorial_id: TUTORIAL_ID,
        p_paso_a: paso1.id,
        p_paso_b: paso2.id,
      }),
      callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/rpc/guardar_paso_tutorial', {
        p_tutorial_id: TUTORIAL_ID,
        p_paso_id: paso2.id,
        p_instruccion: paso2.instruccion,
        p_captura_url: paso2.captura_url,
        p_posicion_x: paso2.posicion_x,
        p_posicion_y: paso2.posicion_y,
        p_elemento_html: paso2.elemento_html,
        p_texto_elemento: paso2.texto_elemento,
        p_pagina_url: paso2.pagina_url,
      }),
    ]);
    assert.equal(resConcSwap.ok, true, `Fallo concurrencia swap: ${JSON.stringify(resConcSwap)}`);
    assert.equal(resConcSave.ok, true, `Fallo concurrencia save: ${JSON.stringify(resConcSave)}`);

    // Restaurar orden original (paso1 = orden 1, paso2 = orden 2)
    await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/rpc/intercambiar_orden_pasos', {
      p_tutorial_id: TUTORIAL_ID,
      p_paso_a: paso1.id,
      p_paso_b: paso2.id,
    });
    const rPasosPost = await callApi(supabaseUrl, apikey, tokC, 'GET', `/rest/v1/pasos_tutorial?tutorial_id=eq.${TUTORIAL_ID}&select=id,orden,instruccion&order=orden.asc`);
    assert.equal(rPasosPost.data?.[0]?.id, paso1.id);
    assert.equal(rPasosPost.data?.[1]?.id, paso2.id);

    // Pruebas negativas HTTP del Creador
    const rechazosCreador = [
      resumenRechazo('creador_patch_ajeno_id1', await callApi(supabaseUrl, apikey, tokC, 'PATCH', '/rest/v1/tutoriales?id=eq.1&select=*', { titulo: 'Alteracion ajena' }, 'return=representation')),
      resumenRechazo('creador_rpc_guardar_paso_ajeno_id1', await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/rpc/guardar_paso_tutorial', { p_tutorial_id: 1, p_paso_id: null, p_instruccion: 'Ajeno', p_captura_url: '/icono-512.png', p_posicion_x: 0.5, p_posicion_y: 0.5, p_elemento_html: null, p_texto_elemento: null, p_pagina_url: null })),
      resumenRechazo('creador_rpc_eliminar_paso_ajeno_id1', await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/rpc/eliminar_paso_tutorial', { p_tutorial_id: 1, p_paso_id: 1 })),
      resumenRechazo('creador_rpc_enviar_ajeno_id1', await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/rpc/enviar_tutorial_revision', { p_tutorial_id: 1 })),
      resumenRechazo('creador_post_suplantar_autor_id4', await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/tutoriales?select=*', { titulo: 'Suplantacion', formato: 'paso-a-paso', autor_id: 4, categoria_id: 1 }, 'return=representation')),
      resumenRechazo('creador_post_forzar_publicado', await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/tutoriales?select=*', { titulo: 'Autopublicado directo', formato: 'paso-a-paso', estado: 'publicado', autor_id: 5, categoria_id: 1 }, 'return=representation')),
      resumenRechazo('creador_patch_autor_id_propio', await callApi(supabaseUrl, apikey, tokC, 'PATCH', `/rest/v1/tutoriales?id=eq.${TUTORIAL_ID}`, { autor_id: 1 })),
      resumenRechazo('creador_patch_estado_publicado_directo', await callApi(supabaseUrl, apikey, tokC, 'PATCH', `/rest/v1/tutoriales?id=eq.${TUTORIAL_ID}`, { estado: 'publicado' })),
      resumenRechazo('creador_post_pasos_directo', await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/pasos_tutorial', { tutorial_id: TUTORIAL_ID, orden: 99, instruccion: 'Bypass', captura_url: '/icono-512.png', posicion_x: 0.5, posicion_y: 0.5 })),
      resumenRechazo('creador_post_revisiones_directo', await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/revisiones', { tutorial_id: TUTORIAL_ID, revisor_id: 4, resultado: 'Aprobado' })),
      resumenRechazo('creador_patch_usuarios_escalar_rol', await callApi(supabaseUrl, apikey, tokC, 'PATCH', '/rest/v1/usuarios?id=eq.5', { rol: 'Revisor' })),
      resumenRechazo('creador_rpc_registrar_revision', await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/rpc/registrar_revision_tutorial', { p_tutorial_id: TUTORIAL_ID, p_resultado: 'Aprobado', p_observaciones: null, p_fecha_esperada: null })),
      resumenRechazo('creador_rpc_paso_url_y_coord_invalida', await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/rpc/guardar_paso_tutorial', { p_tutorial_id: TUTORIAL_ID, p_paso_id: null, p_instruccion: 'Paso invalido', p_captura_url: 'javascript:alert(1)', p_posicion_x: 1.5, p_posicion_y: 0.5, p_elemento_html: null, p_texto_elemento: null, p_pagina_url: null })),
    ];

    // ===== BLOQUE B: Auditoría axe-core + 390px + 200% zoom en vistas reales del Creador =====
    const axeCreador = await auditarVistasEnChrome(
      baseUrl,
      axeSource,
      storageKey,
      creadorSession,
      [
        { nombre: 'Mis tutoriales (Creador)', hash: '#/', mustContain: 'Configuración de Git y control de versiones en VS Code' },
        { nombre: 'Nuevo tutorial', hash: '#/nuevo', mustContain: 'Crear tutorial en borrador' },
        { nombre: 'Editor de tutorial (borrador devuelto con 2 pasos)', hash: `#/tutoriales/${TUTORIAL_ID}/editar`, mustContain: 'Últimas observaciones de revisión (Devuelto)' },
        { nombre: 'Detalle del tutorial propio', hash: `#/tutoriales/${TUTORIAL_ID}`, mustContain: 'Historial de revisiones' },
      ],
      'Creador'
    );

    // ===== BLOQUE C: Reenvío válido del Creador a revisión + bloqueo posterior =====
    const resEnvio2 = await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/rpc/enviar_tutorial_revision', {
      p_tutorial_id: TUTORIAL_ID,
    });
    assert.equal(resEnvio2.ok, true, `Fallo reenvío a revisión: ${JSON.stringify(resEnvio2)}`);
    assert.equal(resEnvio2.data?.estado, 'en_revision');
    const fechaEntrega2 = resEnvio2.data?.fecha_actualizacion;
    assert.ok(fechaEntrega2 && fechaEntrega2 !== FECHA_ENTREGA_1, 'fechaEntrega2 debe actualizarse tras el reenvío.');

    const bloqueosPosEnvioCreador = [
      resumenRechazo('creador_editar_paso_en_revision', await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/rpc/guardar_paso_tutorial', { p_tutorial_id: TUTORIAL_ID, p_paso_id: paso2.id, p_instruccion: 'Intento tras envio', p_captura_url: '/icono-512.png', p_posicion_x: 0.5, p_posicion_y: 0.5, p_elemento_html: null, p_texto_elemento: null, p_pagina_url: null })),
      resumenRechazo('creador_eliminar_paso_en_revision', await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/rpc/eliminar_paso_tutorial', { p_tutorial_id: TUTORIAL_ID, p_paso_id: paso2.id })),
      resumenRechazo('creador_intercambiar_en_revision', await callApi(supabaseUrl, apikey, tokC, 'POST', '/rest/v1/rpc/intercambiar_orden_pasos', { p_tutorial_id: TUTORIAL_ID, p_paso_a: paso1.id, p_paso_b: paso2.id })),
      resumenRechazo('creador_patch_titulo_en_revision', await callApi(supabaseUrl, apikey, tokC, 'PATCH', `/rest/v1/tutoriales?id=eq.${TUTORIAL_ID}&select=*`, { titulo: 'Alteracion en revision' }, 'return=representation')),
    ];

    // ===== BLOQUE D: Revisor HTTP + Dictamen obsoleto (40001) + Atomicidad =====
    revisorSession = await iniciarSesionApi(supabaseUrl, apikey, REVISOR_EMAIL, passRevisor);
    const tokR = revisorSession.access_token;
    const uidR = revisorSession.user.id;

    const rPerfilR = await callApi(supabaseUrl, apikey, tokR, 'GET', `/rest/v1/usuarios?select=id,rol&auth_user_id=eq.${uidR}`);
    assert.equal(rPerfilR.data?.[0]?.id, 4);
    assert.equal(rPerfilR.data?.[0]?.rol, 'Revisor');

    const rechazosRevisor = [
      resumenRechazo('revisor_patch_contenido_autor', await callApi(supabaseUrl, apikey, tokR, 'PATCH', `/rest/v1/tutoriales?id=eq.${TUTORIAL_ID}&select=*`, { titulo: 'Cambio por revisor' }, 'return=representation')),
      resumenRechazo('revisor_patch_estado_publicado_directo', await callApi(supabaseUrl, apikey, tokR, 'PATCH', `/rest/v1/tutoriales?id=eq.${TUTORIAL_ID}`, { estado: 'publicado' })),
      resumenRechazo('revisor_patch_estado_borrador_directo', await callApi(supabaseUrl, apikey, tokR, 'PATCH', `/rest/v1/tutoriales?id=eq.${TUTORIAL_ID}`, { estado: 'borrador' })),
      resumenRechazo('revisor_post_revisiones_directo', await callApi(supabaseUrl, apikey, tokR, 'POST', '/rest/v1/revisiones', { tutorial_id: TUTORIAL_ID, revisor_id: 4, resultado: 'Aprobado' })),
      resumenRechazo('revisor_post_tutoriales', await callApi(supabaseUrl, apikey, tokR, 'POST', '/rest/v1/tutoriales?select=*', { titulo: 'Tutorial de revisor', formato: 'paso-a-paso', autor_id: 4, categoria_id: 1 }, 'return=representation')),
      resumenRechazo('revisor_rpc_guardar_paso', await callApi(supabaseUrl, apikey, tokR, 'POST', '/rest/v1/rpc/guardar_paso_tutorial', { p_tutorial_id: TUTORIAL_ID, p_paso_id: null, p_instruccion: 'Intruso', p_captura_url: '/icono-512.png', p_posicion_x: 0.5, p_posicion_y: 0.5, p_elemento_html: null, p_texto_elemento: null, p_pagina_url: null })),
      resumenRechazo('revisor_rpc_devolver_sin_observaciones', await callApi(supabaseUrl, apikey, tokR, 'POST', '/rest/v1/rpc/registrar_revision_tutorial', { p_tutorial_id: TUTORIAL_ID, p_resultado: 'Devuelto', p_observaciones: '   ', p_fecha_esperada: fechaEntrega2 })),
      resumenRechazo('revisor_rpc_resultado_invalido', await callApi(supabaseUrl, apikey, tokR, 'POST', '/rest/v1/rpc/registrar_revision_tutorial', { p_tutorial_id: TUTORIAL_ID, p_resultado: 'Otro', p_observaciones: 'No valido', p_fecha_esperada: fechaEntrega2 })),
      resumenRechazo('revisor_rpc_tutorial_inexistente', await callApi(supabaseUrl, apikey, tokR, 'POST', '/rest/v1/rpc/registrar_revision_tutorial', { p_tutorial_id: 999999, p_resultado: 'Aprobado', p_observaciones: null, p_fecha_esperada: fechaEntrega2 })),
      resumenRechazo('revisor_rpc_sobre_publicado_id1', await callApi(supabaseUrl, apikey, tokR, 'POST', '/rest/v1/rpc/registrar_revision_tutorial', { p_tutorial_id: 1, p_resultado: 'Devuelto', p_observaciones: 'Intento', p_fecha_esperada: null })),
      resumenRechazo('revisor_rpc_dictamen_obsoleto_fechaEntrega1', await callApi(supabaseUrl, apikey, tokR, 'POST', '/rest/v1/rpc/registrar_revision_tutorial', { p_tutorial_id: TUTORIAL_ID, p_resultado: 'Aprobado', p_observaciones: null, p_fecha_esperada: FECHA_ENTREGA_1 })),
    ];

    assert.equal(
      rechazosRevisor.find((r) => r.prueba === 'revisor_rpc_dictamen_obsoleto_fechaEntrega1')?.code,
      '40001',
      'El dictamen con fecha de entrega anterior debe rechazarse con SQLSTATE 40001.'
    );

    // Verificar atomicidad tras todos los rechazos: sigue en 'en_revision' y con 1 sola revisión
    const rTutVerif = await callApi(supabaseUrl, apikey, tokR, 'GET', `/rest/v1/tutoriales?id=eq.${TUTORIAL_ID}&select=id,estado,fecha_actualizacion`);
    const rRevVerif = await callApi(supabaseUrl, apikey, tokR, 'GET', `/rest/v1/revisiones?tutorial_id=eq.${TUTORIAL_ID}&select=id,resultado`);
    assert.equal(rTutVerif.data?.[0]?.estado, 'en_revision');
    assert.equal(rTutVerif.data?.[0]?.fecha_actualizacion, fechaEntrega2);
    assert.equal(rRevVerif.data?.length, 1);

    // ===== BLOQUE E: Auditoría axe-core + 390px + 200% zoom en vistas reales del Revisor =====
    const axeRevisor = await auditarVistasEnChrome(
      baseUrl,
      axeSource,
      storageKey,
      revisorSession,
      [
        { nombre: 'Bandeja de revisión (con ID 10 en revisión)', hash: '#/revisiones', mustContain: 'Configuración de Git y control de versiones en VS Code' },
        { nombre: 'Revisión del tutorial (ID 10 con 2 pasos y formulario)', hash: `#/revisiones/${TUTORIAL_ID}`, mustContain: 'Emitir dictamen de revisión' },
        { nombre: 'Acceso (sesión activa)', hash: '#/acceso', mustContain: 'revisor.demo@tutorhub.example' },
      ],
      'Revisor'
    );

    const resumenHttp = {
      fechaUtc: new Date().toISOString(),
      proyectoRef: 'dpvakjwsgdohemwlongo',
      tutorialPruebaId: TUTORIAL_ID,
      fechaEntrega1: FECHA_ENTREGA_1,
      fechaEntrega2,
      concurrenciaBorrador: {
        operacion: 'Promise.all([intercambiar_orden_pasos, guardar_paso_tutorial]) + restauracion orden',
        swapOk: resConcSwap.ok,
        saveOk: resConcSave.ok,
        ordenFinalIds: rPasosPost.data.map((p) => ({ id: p.id, orden: p.orden })),
      },
      rechazosCreador,
      bloqueosPosEnvioCreador,
      rechazosRevisor,
      atomicidadPosRechazos: {
        estadoTutorial: rTutVerif.data[0].estado,
        totalRevisiones: rRevVerif.data.length,
      },
    };

    const resumenAxe = {
      fechaUtc: new Date().toISOString(),
      herramienta: 'axe-core 4.14.0 (wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa)',
      vistas: [...axeCreador, ...axeRevisor],
    };

    fs.mkdirSync(path.dirname(OUT_HTTP), { recursive: true });
    fs.mkdirSync(path.dirname(OUT_AXE), { recursive: true });
    fs.writeFileSync(OUT_HTTP, JSON.stringify(resumenHttp, null, 2));
    fs.writeFileSync(OUT_AXE, JSON.stringify(resumenAxe, null, 2));

    console.log('\n=== VERIFICACION REMOTA FASE 2.3 COMPLETADA CON EXITO ===');
    console.log(`- Concurrencia borrador OK y orden restaurado.`);
    console.log(`- Rechazos Creador: ${rechazosCreador.length}/${rechazosCreador.length} bloqueados.`);
    console.log(`- Bloqueos posenvío Creador: ${bloqueosPosEnvioCreador.length}/${bloqueosPosEnvioCreador.length} bloqueados.`);
    console.log(`- Rechazos Revisor (incluye 40001 obsoleto): ${rechazosRevisor.length}/${rechazosRevisor.length} bloqueados.`);
    console.log(`- Tutorial ${TUTORIAL_ID} reenviado a en_revision (fechaEntrega2: ${fechaEntrega2}).`);
    console.log(`- Auditorías axe-core + 390px + 200% zoom: ${resumenAxe.vistas.length}/${resumenAxe.vistas.length} con 0 violaciones.`);
    console.log(`- Evidencias guardadas en docs/hito3/fase23/evidencia_http_y_concurrencia.json y docs/hito3/accesibilidad/axe_sesiones_reales_fase23.json.`);
  } finally {
    if (creadorSession?.access_token) await cerrarSesionApi(supabaseUrl, apikey, creadorSession.access_token);
    if (revisorSession?.access_token) await cerrarSesionApi(supabaseUrl, apikey, revisorSession.access_token);
    if (previewProc) previewProc.kill('SIGKILL');
  }
}

main().catch((err) => {
  console.error('\nERROR EN VERIFICACION REMOTA FASE 2.3:', err);
  process.exit(1);
});
