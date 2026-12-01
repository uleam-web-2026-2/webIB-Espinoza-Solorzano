<script lang="ts">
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
  import { obtenerUrlSegura } from './validaciones';
  import type {
    PasoTutorial,
    ResultadoRevision,
    Revision,
    TutorialConCategoria,
  } from './tipos';

  let {
    idTutorial,
    tutorialInicial = null,
    onRevisionRegistrada,
  }: {
    idTutorial: number;
    tutorialInicial?: TutorialConCategoria | null;
    onRevisionRegistrada?: () => void;
  } = $props();

  let tutorial = $state<TutorialConCategoria | null>(null);
  let pasos = $state<PasoTutorial[]>([]);
  let revisiones = $state<Revision[]>([]);

  let cargando = $state(false);
  let consultado = $state(false);
  let errorCarga = $state('');

  // Formulario de dictamen
  let resultado = $state<ResultadoRevision | ''>('');
  let observaciones = $state('');
  let intentoEnviar = $state(false);
  let errores = $state<ErroresValidacionRevision>({});
  let enviando = $state(false);
  let mensajeExito = $state('');
  let errorEnvio = $state('');

  let radioAprobado = $state<HTMLInputElement | null>(null);
  let textareaObservaciones = $state<HTMLTextAreaElement | null>(null);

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
      const encontrado =
        (await obtenerTutorialPorId(idTutorial)) ?? tutorialInicial;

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
        resultado as ResultadoRevision,
        observaciones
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

<section class="revision-tutorial" aria-labelledby="titulo-revision">
  <div class="barra-acciones-vista">
    <h2 id="titulo-revision">Revisión del tutorial</h2>

    <div class="acciones-celda">
      <a class="enlace-boton boton-secundario" href="#/revisiones">
        Volver a Bandeja de revisión
      </a>
      <a class="enlace-boton boton-secundario" href="#/">
        Ir a Mis tutoriales
      </a>
    </div>
  </div>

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
      <p>Regrese a <a href="#/">Mis tutoriales</a>.</p>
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
    {#if mensajeExito}
      <p role="status" class="mensaje-exito">{mensajeExito}</p>
    {/if}

    <article class="tarjeta-resumen" aria-labelledby="nombre-tut-rev">
      <h3 id="nombre-tut-rev">{tutorial.titulo}</h3>

      <dl class="lista-metadatos">
        <div>
          <dt>Categoría</dt>
          <dd>{tutorial.categorias?.nombre ?? 'Sin categoría'}</dd>
        </div>
        <div>
          <dt>Formato</dt>
          <dd>{mostrarFormato(tutorial.formato)}</dd>
        </div>
        <div>
          <dt>Estado actual</dt>
          <dd>
            <span class="etiqueta-estado estado-{tutorial.estado}">
              {nombreEstado(tutorial.estado)}
            </span>
          </dd>
        </div>
        <div>
          <dt>Descripción</dt>
          <dd>{tutorial.descripcion ?? 'Sin descripción registrada.'}</dd>
        </div>
      </dl>
    </article>

    <section class="bloque-seccion" aria-labelledby="subtitulo-pasos-rev">
      <h3 id="subtitulo-pasos-rev">Pasos enviados por el autor ({pasos.length})</h3>

      {#if pasos.length === 0}
        <p class="bloque-estado">
          Este tutorial no tiene pasos registrados. Se recomienda devolverlo a borrador solicitando completar sus pasos.
        </p>
      {:else}
        <ol class="lista-pasos">
          {#each pasos as paso, idx (paso.id)}
            {@const urlCapturaSegura = obtenerUrlSegura(paso.captura_url)}
            <li class="item-paso">
              <p class="paso-encabezado">
                <strong>Paso {idx + 1}:</strong> {paso.instruccion}
              </p>
              <ul class="paso-metadatos">
                <li>
                  <strong>Captura:</strong>
                  {#if urlCapturaSegura}
                    <a href={urlCapturaSegura} target="_blank" rel="noopener noreferrer">
                      Abrir referencia del paso {idx + 1}
                    </a>
                  {:else}
                    <span class="texto-secundario">Ruta de referencia no válida</span>
                  {/if}
                  <span class="texto-secundario">
                    (X: {Number(paso.posicion_x).toFixed(2)}, Y: {Number(paso.posicion_y).toFixed(2)})
                  </span>
                </li>
                {#if paso.elemento_html || paso.texto_elemento}
                  <li>
                    <strong>Control señalado:</strong>
                    {#if paso.elemento_html}<code>{paso.elemento_html}</code>{/if}
                    {#if paso.texto_elemento} «{paso.texto_elemento}»{/if}
                  </li>
                {/if}
                {#if paso.pagina_url}
                  <li>
                    <strong>Página:</strong> <span class="url-ajustable">{paso.pagina_url}</span>
                  </li>
                {/if}
              </ul>
            </li>
          {/each}
        </ol>
      {/if}
    </section>

    <section class="bloque-seccion tarjeta-resumen" aria-labelledby="subtitulo-dictamen">
      <h3 id="subtitulo-dictamen">Emitir dictamen de revisión</h3>

      {#if tutorial.estado !== 'en_revision'}
        <p role="status" class="bloque-estado">
          Este tutorial se encuentra en estado <strong>{nombreEstado(tutorial.estado)}</strong> y ya no admite un nuevo dictamen desde esta pantalla.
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
            class="grupo-campo fieldset-opciones"
            aria-describedby={errores.resultado ? 'error-resultado-rev' : undefined}
          >
            <legend>Resultado de la evaluación (obligatorio)</legend>

            <div class="opcion-radio">
              <input
                bind:this={radioAprobado}
                id="dictamen-aprobado"
                type="radio"
                name="resultado"
                value="Aprobado"
                required
                bind:group={resultado}
              />
              <label for="dictamen-aprobado">
                <strong>Aprobar y publicar</strong> — El tutorial cumple los criterios técnicos y pasa a Publicado.
              </label>
            </div>

            <div class="opcion-radio">
              <input
                id="dictamen-devuelto"
                type="radio"
                name="resultado"
                value="Devuelto"
                required
                bind:group={resultado}
              />
              <label for="dictamen-devuelto">
                <strong>Devolver con observaciones</strong> — Regresa a Borrador para que el creador corrija lo indicado.
              </label>
            </div>

            {#if errores.resultado}
              <p id="error-resultado-rev" class="mensaje-error" role="alert">
                {errores.resultado}
              </p>
            {/if}
          </fieldset>

          <div class="grupo-campo">
            <label for="observaciones-revision">
              Observaciones para el creador {resultado === 'Devuelto' ? '(obligatorio al devolver)' : '(opcional al aprobar)'}
            </label>
            <span id="ayuda-observaciones-rev" class="ayuda-campo">
              Detalle con claridad los ajustes requeridos o comentarios sobre el contenido revisado.
            </span>
            <textarea
              bind:this={textareaObservaciones}
              id="observaciones-revision"
              name="observaciones"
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
            {enviando ? 'Registrando dictamen...' : 'Confirmar dictamen de revisión'}
          </button>

          {#if errorEnvio}
            <p role="alert" class="mensaje-error">{errorEnvio}</p>
          {/if}
        </form>
      {/if}
    </section>

    {#if revisiones.length > 0}
      <section class="bloque-seccion" aria-labelledby="subtitulo-rev-anteriores">
        <h3 id="subtitulo-rev-anteriores">Revisiones registradas ({revisiones.length})</h3>
        <ul class="lista-revisiones">
          {#each revisiones as rev (rev.id)}
            <li class="item-revision">
              <p>
                <strong>{rev.resultado}</strong>
                <span class="texto-secundario"> · {formatearFecha(rev.fecha_revision)}</span>
              </p>
              <p>{rev.observaciones ?? 'Sin observaciones adicionales.'}</p>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {/if}
</section>
