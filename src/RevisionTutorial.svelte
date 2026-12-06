<script lang="ts">
  import { tick } from 'svelte';
  import Check from '@lucide/svelte/icons/check';
  import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
  import History from '@lucide/svelte/icons/history';
  import ListOrdered from '@lucide/svelte/icons/list-ordered';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Send from '@lucide/svelte/icons/send';
  import { traducirErrorUsuario } from './errores';
  import { mostrarFormato, nombreEstado } from './estado';
  import { listarPasosTutorial } from './pasos';
  import {
    listarRevisionesTutorial,
    registrarRevisionTutorial,
    validarDictamenRevision,
    type ErroresValidacionRevision,
  } from './revisiones';
  import { sesion } from './sesion.svelte';
  import { obtenerTutorialPorId } from './tutoriales';
  import VisorPasos from './VisorPasos.svelte';
  import type {
    PasoTutorial,
    DictamenRevision,
    Revision,
    TutorialConCategoria,
  } from './tipos';

  let {
    idTutorial,
    onRevisionRegistrada,
  }: {
    idTutorial: number;
    onRevisionRegistrada?: () => void;
  } = $props();

  let tutorial = $state<TutorialConCategoria | null>(null);
  let pasos = $state<PasoTutorial[]>([]);
  let revisiones = $state<Revision[]>([]);

  let cargando = $state(false);
  let consultado = $state(false);
  let errorCarga = $state('');

  // Formulario de dictamen
  let resultado = $state<DictamenRevision | ''>('');
  let observaciones = $state('');
  let intentoEnviar = $state(false);
  let errores = $state<ErroresValidacionRevision>({});
  let enviando = $state(false);
  let mensajeExito = $state('');
  let errorEnvio = $state('');

  let radioAprobado = $state<HTMLInputElement | null>(null);
  let textareaObservaciones = $state<HTMLTextAreaElement | null>(null);
  let avisoDictamen = $state<HTMLParagraphElement | null>(null);

  function formatearFecha(iso: string): string {
    const f = new Date(iso);
    if (Number.isNaN(f.getTime())) return iso;
    return f.toLocaleString('es-EC', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  async function cargarRevision(): Promise<void> {
    cargando = true;
    errorCarga = '';

    try {
      const encontrado = await obtenerTutorialPorId(idTutorial);

      if (!encontrado) {
        tutorial = null;
        pasos = [];
        revisiones = [];
        return;
      }

      tutorial = encontrado;
      const [listaPasos, listaRev] = await Promise.all([
        listarPasosTutorial(encontrado.id),
        listarRevisionesTutorial(encontrado.id),
      ]);

      pasos = listaPasos;
      revisiones = listaRev;
    } catch (err) {
      errorCarga = traducirErrorUsuario(
        err,
        'No se pudo cargar el tutorial para su revisión.'
      );
    } finally {
      cargando = false;
      consultado = true;
    }
  }

  $effect(() => {
    if (!sesion.cargando && sesion.perfil?.rol === 'Revisor' && !consultado) {
      void cargarRevision();
    }
  });

  function actualizarValidacionEnVivo(): void {
    if (!intentoEnviar) return;
    errores = validarDictamenRevision(resultado, observaciones);
  }

  async function enviarDictamen(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!tutorial || tutorial.estado !== 'en_revision' || enviando) return;

    intentoEnviar = true;
    mensajeExito = '';
    errorEnvio = '';

    const validacion = validarDictamenRevision(resultado, observaciones);
    errores = validacion;

    if (validacion.resultado) {
      radioAprobado?.focus();
      return;
    }

    if (validacion.observaciones) {
      textareaObservaciones?.focus();
      return;
    }

    enviando = true;

    try {
      const respuesta = await registrarRevisionTutorial(
        tutorial.id,
        resultado as DictamenRevision,
        observaciones,
        tutorial.fecha_actualizacion
      );

      tutorial = {
        ...tutorial,
        estado: respuesta.tutorial.estado,
        fecha_actualizacion: respuesta.tutorial.fecha_actualizacion,
      };
      revisiones = [respuesta.revision, ...revisiones];

      mensajeExito =
        resultado === 'Aprobado'
          ? `Dictamen registrado: «${tutorial.titulo}» fue aprobado y ahora está Publicado.`
          : `Dictamen registrado: «${tutorial.titulo}» fue devuelto a Borrador con sus observaciones.`;

      resultado = '';
      observaciones = '';
      intentoEnviar = false;
      errores = {};

      onRevisionRegistrada?.();
      await tick();
      if (document.activeElement === document.body) avisoDictamen?.focus();
    } catch (err) {
      errorEnvio = traducirErrorUsuario(
        err,
        'No se pudo registrar el dictamen de revisión.'
      );
    } finally {
      enviando = false;
    }
  }
</script>

<section class="revision-tutorial" aria-labelledby="titulo-principal">
  {#if sesion.cargando || cargando}
    <p role="status" class="bloque-estado">
      Cargando tutorial, pasos e historial para revisión...
    </p>

  {:else if !sesion.actual}
    <div role="status" class="bloque-estado">
      <p>Debe iniciar sesión con una cuenta de rol <strong>Revisor</strong> para evaluar tutoriales.</p>
      <p><a href="#/acceso">Ir a Acceso para iniciar sesión</a>.</p>
    </div>

  {:else if sesion.perfil?.rol !== 'Revisor'}
    <div role="alert" class="bloque-alerta">
      <p class="mensaje-error">
        Acceso restringido: solo el rol Revisor puede emitir dictámenes de aprobación o devolución.
      </p>
      <p>Regrese a la <a href="#/">biblioteca</a>.</p>
    </div>

  {:else if errorCarga}
    <div role="alert" class="bloque-alerta">
      <p class="mensaje-error">{errorCarga}</p>
      <button type="button" onclick={() => void cargarRevision()}>
        Reintentar carga
      </button>
    </div>

  {:else if !tutorial}
    <div role="status" class="bloque-estado">
      <p>El tutorial solicitado no existe o ya no está disponible.</p>
      <p><a href="#/revisiones">Volver a la Bandeja de revisión</a>.</p>
    </div>

  {:else}
    <article class="resumen-entrega" aria-labelledby="nombre-tut-rev">
      <span class="etiqueta-estado estado-{tutorial.estado}">{nombreEstado(tutorial.estado)}</span>
      <h2 id="nombre-tut-rev">{tutorial.titulo}</h2>
      {#if tutorial.descripcion}<p class="descripcion-lectura">{tutorial.descripcion}</p>{/if}

      <dl class="lista-metadatos">
        <div>
          <dt>Categoría</dt>
          <dd>{tutorial.categorias?.nombre ?? 'Sin categoría'}</dd>
        </div>
        <div>
          <dt>Enviado por</dt>
          <dd>{tutorial.autor?.nombre ?? 'Autor no disponible'}</dd>
        </div>
        <div>
          <dt>Formato</dt>
          <dd>{mostrarFormato(tutorial.formato)}</dd>
        </div>
      </dl>
    </article>

    <div class="revision-distribucion">
      <div class="revision-contenido">
        <section class="revision-pasos" aria-labelledby="subtitulo-pasos-rev">
          <h2 class="revision-subtitulo" id="subtitulo-pasos-rev">
            <ListOrdered size={22} aria-hidden="true" />
            Pasos del tutorial <span class="revision-conteo">{pasos.length}</span>
          </h2>

          {#if pasos.length === 0}
            <p class="bloque-estado">Este tutorial todavía no tiene pasos. Pídele al creador que los agregue al devolverlo.</p>
          {:else}
            <VisorPasos {pasos} lecturaTematica mantenerFocoEnControles />
          {/if}
        </section>

        {#if revisiones.length > 0}
          <section class="revision-historial" aria-labelledby="subtitulo-rev-anteriores">
            <h2 class="revision-subtitulo" id="subtitulo-rev-anteriores">
              <History size={22} aria-hidden="true" />
              Revisiones registradas <span class="revision-conteo">{revisiones.length}</span>
            </h2>
            <ol role="list">
              {#each revisiones as rev (rev.id)}
                <li>
                  <div class="revision-registro-meta">
                    <span class="revision-resultado" class:aprobacion={rev.resultado === 'Aprobado'}>
                      {#if rev.resultado === 'Aprobado'}<Check size={16} aria-hidden="true" />
                      {:else}<RotateCcw size={16} aria-hidden="true" />{/if}
                      {rev.resultado}
                    </span>
                    <time datetime={rev.fecha_revision}>{formatearFecha(rev.fecha_revision)}</time>
                  </div>
                  <p>{rev.observaciones ?? 'Sin observaciones adicionales.'}</p>
                </li>
              {/each}
            </ol>
          </section>
        {/if}
      </div>

      <section class="panel-dictamen" aria-labelledby="subtitulo-dictamen">
        <h2 class="revision-subtitulo" id="subtitulo-dictamen">
          <ClipboardCheck size={22} aria-hidden="true" />
          Emitir dictamen de revisión
        </h2>

        {#if mensajeExito}
          <p role="status" tabindex="-1" bind:this={avisoDictamen} class="revision-confirmacion">
            <Check size={21} aria-hidden="true" /> <span>{mensajeExito}</span>
          </p>
        {:else if tutorial.estado !== 'en_revision'}
          <p role="status" class="bloque-estado">
            El tutorial está en estado <strong>{nombreEstado(tutorial.estado)}</strong>. Solo puedes emitir un dictamen cuando está en revisión.
          </p>
        {:else}
          <form
            onsubmit={enviarDictamen}
            oninput={actualizarValidacionEnVivo}
            onchange={actualizarValidacionEnVivo}
            novalidate
            aria-labelledby="subtitulo-dictamen"
          >
            <fieldset
              disabled={enviando}
              class="revision-opciones"
              aria-describedby={errores.resultado ? 'error-resultado-rev' : undefined}
            >
              <legend>Decisión (obligatoria)</legend>

              <label class="revision-resultado aprobacion">
                <input
                  bind:this={radioAprobado}
                  id="dictamen-aprobado"
                  type="radio"
                  name="resultado"
                  value="Aprobado"
                  required
                  bind:group={resultado}
                />
                <span>
                  <strong><Check size={18} aria-hidden="true" /> Aprobar y publicar</strong>
                  <span>El tutorial queda visible en la biblioteca.</span>
                </span>
              </label>

              <label class="revision-resultado">
                <input
                  id="dictamen-devuelto"
                  type="radio"
                  name="resultado"
                  value="Devuelto"
                  required
                  bind:group={resultado}
                />
                <span>
                  <strong><RotateCcw size={18} aria-hidden="true" /> Devolver con observaciones</strong>
                  <span>Vuelve a borrador para que el creador lo corrija.</span>
                </span>
              </label>

              {#if errores.resultado}
                <p id="error-resultado-rev" class="mensaje-error" role="alert">
                  {errores.resultado}
                </p>
              {/if}
            </fieldset>

            <div class="grupo-campo">
              <label for="observaciones-revision">
                Observaciones para el creador
              </label>
              <span id="ayuda-observaciones-rev" class="ayuda-campo">
                {#if resultado === 'Devuelto'}
                  Obligatorias. Indica qué pasos o datos debe corregir el creador.
                {:else if resultado === 'Aprobado'}
                  Opcionales. Puedes dejar un comentario sobre el tutorial.
                {:else}
                  Obligatorias si devuelves el tutorial.
                {/if}
              </span>
              <textarea
                bind:this={textareaObservaciones}
                id="observaciones-revision"
                name="observaciones"
                disabled={enviando}
                rows="4"
                bind:value={observaciones}
                required={resultado === 'Devuelto'}
                aria-invalid={errores.observaciones ? 'true' : undefined}
                aria-describedby={errores.observaciones
                  ? 'ayuda-observaciones-rev error-observaciones-rev'
                  : 'ayuda-observaciones-rev'}
              ></textarea>

              {#if errores.observaciones}
                <p id="error-observaciones-rev" class="mensaje-error" role="alert">
                  {errores.observaciones}
                </p>
              {/if}
            </div>

            <button type="submit" disabled={enviando}>
              <Send size={17} aria-hidden="true" />
              {enviando ? 'Registrando dictamen...' : 'Confirmar dictamen de revisión'}
            </button>

            {#if errorEnvio}
              <p role="alert" class="mensaje-error">{errorEnvio}</p>
            {/if}
          </form>
        {/if}
      </section>
    </div>
  {/if}
</section>

<style>
  .revision-tutorial {
    --formato-fondo: #392466;
    --formato-acento: #eee8fb;
  }

  .resumen-entrega {
    padding: clamp(1.1rem, 3vw, 2.25rem);
    border-radius: 1rem;
    background: linear-gradient(115deg, var(--biblioteca-noche), var(--formato-fondo) 85%);
    color: #fff;
    overflow-wrap: anywhere;
  }

  .resumen-entrega .etiqueta-estado {
    border-radius: 999px;
    font-size: .85rem;
  }

  .resumen-entrega h2 {
    max-inline-size: 32ch;
    margin: .6rem 0 0;
    font-size: clamp(1.65rem, 3.3vw, 2.55rem);
    letter-spacing: -.035em;
    line-height: 1.12;
    text-wrap: balance;
  }

  .descripcion-lectura { margin: .6rem 0 0; }

  .resumen-entrega dl {
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
    margin-block-start: 1rem;
    padding-block-start: .9rem;
    border-block-start: 1px solid #a598bf;
  }

  .resumen-entrega dt { color: var(--formato-acento); font-size: .84rem; }
  .resumen-entrega dd { font-weight: 600; }

  .revision-distribucion {
    display: grid;
    gap: 1.25rem;
    align-items: start;
    margin-block-start: 1.35rem;
  }

  .revision-contenido {
    display: grid;
    gap: 1.25rem;
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }

  .revision-subtitulo {
    display: flex;
    align-items: center;
    gap: .55rem;
    margin: 0 0 .85rem;
    color: var(--biblioteca-tinta);
    font-size: clamp(1.16rem, 2vw, 1.38rem);
    line-height: 1.25;
  }

  .revision-subtitulo :global(svg) {
    flex: none;
    color: var(--formato-fondo);
  }

  .revision-conteo {
    min-inline-size: 1.65rem;
    padding: .2rem .45rem;
    border-radius: 99px;
    background: var(--formato-acento);
    color: var(--formato-fondo);
    font-size: .85rem;
    text-align: center;
  }

  .panel-dictamen,
  .revision-historial {
    padding: clamp(1rem, 2vw, 1.4rem);
    border: 1px solid var(--biblioteca-linea);
    border-radius: .85rem;
    background: #fff;
  }

  .panel-dictamen {
    min-inline-size: 0;
    border-block-start: .25rem solid var(--formato-fondo);
  }

  .panel-dictamen form { max-inline-size: none; }

  .revision-opciones {
    display: grid;
    gap: .5rem;
    min-inline-size: 0;
    margin: 0 0 1rem;
    padding: 0;
    border: 0;
  }

  .revision-opciones legend { margin-block-end: .5rem; padding: 0; }

  .revision-resultado {
    --resultado-fondo: #fff5e5;
    --resultado-texto: #704014;
    --resultado-borde: #ae773e;
    color: var(--resultado-texto);
  }

  .revision-resultado.aprobacion {
    --resultado-fondo: #edf8f3;
    --resultado-texto: #19543d;
    --resultado-borde: #548874;
  }

  label.revision-resultado {
    display: flex;
    align-items: start;
    gap: .65rem;
    padding: .75rem;
    border: 1px solid var(--resultado-borde);
    border-radius: .65rem;
    background: #fff;
    font-weight: 400;
  }

  label.revision-resultado:not(:has(:disabled)) { cursor: pointer; }

  .revision-resultado input {
    flex: none;
    inline-size: 1.15rem;
    block-size: 1.15rem;
    margin: .125rem 0 0;
    accent-color: var(--resultado-texto);
  }

  label.revision-resultado strong {
    display: flex;
    align-items: flex-start;
    gap: .35rem;
    line-height: 1.4;
  }

  label.revision-resultado :global(svg) { flex: none; margin-block-start: .1rem; }

  label.revision-resultado span span {
    display: block;
    margin-block-start: .25rem;
    color: #403c4c;
    font-size: .88rem;
  }

  label.revision-resultado:has(:checked) {
    border-color: var(--resultado-texto);
    background: var(--resultado-fondo);
    box-shadow: inset 0 0 0 1px var(--resultado-texto);
  }

  label.revision-resultado:has(:focus-visible) {
    outline: 2px solid var(--formato-fondo);
    outline-offset: 2px;
  }

  .panel-dictamen textarea { border-radius: .55rem; }
  .panel-dictamen :is(.mensaje-error, .bloque-estado) { margin-block: .35rem 0; }
  .panel-dictamen button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: .5rem;
    inline-size: 100%;
    min-block-size: 3rem;
    border-radius: .55rem;
    border-color: var(--formato-fondo);
    background: var(--formato-fondo);
  }

  .panel-dictamen button:hover:not(:disabled) { background: var(--biblioteca-noche); }

  .revision-confirmacion {
    display: flex;
    align-items: flex-start;
    gap: .55rem;
    margin: 0;
    padding: .85rem;
    border: 1px solid #548874;
    border-radius: .65rem;
    background: #edf8f3;
    color: #19543d;
    overflow-wrap: anywhere;
  }

  .revision-confirmacion :global(svg) { flex: none; }
  .revision-historial ol { margin: 0; padding: 0; list-style: none; }
  .revision-historial li { padding-block: .85rem; border-block-start: 1px solid var(--biblioteca-linea); }
  .revision-historial li:last-child { padding-block-end: 0; }
  .revision-historial li p { margin: .5rem 0 0; white-space: pre-wrap; }
  .revision-registro-meta { display: flex; flex-wrap: wrap; align-items: center; gap: .4rem .65rem; }
  .revision-registro-meta time { color: #514b60; font-size: .86rem; }
  span.revision-resultado {
    display: inline-flex;
    align-items: center;
    gap: .3rem;
    padding: .2rem .55rem;
    border-radius: .4rem;
    background: var(--resultado-fondo);
    font-size: .86rem;
    font-weight: 700;
  }

  @container (min-width: 49rem) {
    .revision-distribucion { grid-template-columns: minmax(0, 1.63fr) minmax(0, 1fr); }
  }

  .revision-tutorial { container-type: inline-size; }

  @media (hover: hover) and (pointer: fine) {
    label.revision-resultado:hover:not(:has(:disabled)) { background: var(--resultado-fondo); }
  }

  @media (prefers-reduced-motion: no-preference) {
    label.revision-resultado { transition: background-color 150ms ease-out, border-color 150ms ease-out; }
    .revision-confirmacion { animation: mostrar-confirmacion 180ms ease-out; }
  }

  @keyframes mostrar-confirmacion {
    from { opacity: .6; }
    to { opacity: 1; }
  }
</style>
