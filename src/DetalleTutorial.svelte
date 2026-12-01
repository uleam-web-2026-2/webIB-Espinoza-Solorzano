<script lang="ts">
  import { onMount } from 'svelte';
  import { traducirErrorUsuario } from './errores';
  import { mostrarFormato, nombreEstado } from './estado';
  import { listarPasosTutorial } from './pasos';
  import { listarRevisionesTutorial } from './revisiones';
  import { sesion } from './sesion.svelte';
  import { obtenerTutorialPorId } from './tutoriales';
  import { obtenerUrlSegura } from './validaciones';
  import type {
    PasoTutorial,
    Revision,
    TutorialConCategoria,
  } from './tipos';

  let {
    idTutorial,
    tutorialInicial = null,
    onVolver,
  }: {
    idTutorial: number;
    tutorialInicial?: TutorialConCategoria | null;
    onVolver: () => void;
  } = $props();

  let tutorial = $state<TutorialConCategoria | null>(null);
  let pasos = $state<PasoTutorial[]>([]);
  let revisiones = $state<Revision[]>([]);

  let cargando = $state(true);
  let error = $state('');

  let puedeVerRevisiones = $derived(
    Boolean(
      tutorial &&
        sesion.perfil &&
        (sesion.perfil.rol === 'Revisor' ||
          (sesion.perfil.rol === 'Creador' &&
            sesion.perfil.id === tutorial.autor_id))
    )
  );

  let puedeEditar = $derived(
    Boolean(
      tutorial &&
        sesion.perfil?.rol === 'Creador' &&
        sesion.perfil.id === tutorial.autor_id &&
        tutorial.estado === 'borrador'
    )
  );

  let puedeRevisar = $derived(
    Boolean(
      tutorial &&
        sesion.perfil?.rol === 'Revisor' &&
        tutorial.estado === 'en_revision'
    )
  );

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

  async function cargarDetalle(): Promise<void> {
    cargando = true;
    error = '';

    try {
      const encontrado =
        tutorialInicial ?? (await obtenerTutorialPorId(idTutorial));

      if (!encontrado) {
        tutorial = null;
        pasos = [];
        revisiones = [];
        return;
      }

      tutorial = encontrado;
      pasos = await listarPasosTutorial(encontrado.id);

      if (
        sesion.perfil &&
        (sesion.perfil.rol === 'Revisor' ||
          sesion.perfil.id === encontrado.autor_id)
      ) {
        revisiones = await listarRevisionesTutorial(encontrado.id);
      } else {
        revisiones = [];
      }
    } catch (err) {
      error = traducirErrorUsuario(
        err,
        'No se pudo cargar el detalle del tutorial. Inténtelo nuevamente.'
      );
    } finally {
      cargando = false;
    }
  }

  onMount(() => {
    void cargarDetalle();
  });
</script>

<section class="detalle-tutorial" aria-labelledby="titulo-detalle">
  <div class="barra-acciones-vista">
    <h2 id="titulo-detalle">Detalle del tutorial</h2>

    <div class="acciones-celda">
      <button type="button" class="boton-secundario" onclick={onVolver}>
        Volver al listado
      </button>

      {#if puedeEditar && tutorial}
        <a class="enlace-boton" href={`#/tutoriales/${tutorial.id}/editar`}>
          Editar borrador y pasos
        </a>
      {/if}

      {#if puedeRevisar && tutorial}
        <a class="enlace-boton" href={`#/revisiones/${tutorial.id}`}>
          Ir a revisión del tutorial
        </a>
      {/if}
    </div>
  </div>

  {#if cargando}
    <p role="status" class="bloque-estado">Cargando información y pasos del tutorial...</p>

  {:else if error}
    <div role="alert" class="bloque-alerta">
      <p class="mensaje-error">{error}</p>
      <button type="button" onclick={() => void cargarDetalle()}>
        Reintentar
      </button>
    </div>

  {:else if !tutorial}
    <div role="status" class="bloque-estado">
      <p>
        El tutorial solicitado no existe o su cuenta no tiene permiso para consultarlo.
      </p>
      <p>
        Regrese a <a href="#/">Mis tutoriales</a> para elegir un tutorial disponible.
      </p>
    </div>

  {:else}
    <article class="tarjeta-resumen" aria-labelledby="nombre-tutorial-detalle">
      <h3 id="nombre-tutorial-detalle">{tutorial.titulo}</h3>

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
          <dt>Estado</dt>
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

    <section class="bloque-seccion" aria-labelledby="subtitulo-pasos-detalle">
      <h3 id="subtitulo-pasos-detalle">Pasos del tutorial ({pasos.length})</h3>

      {#if pasos.length === 0}
        <div class="bloque-estado">
          <p>Este tutorial todavía no tiene pasos registrados.</p>
          {#if puedeEditar}
            <p>
              Abra el <a href={`#/tutoriales/${tutorial.id}/editar`}>Editor de tutorial</a> para agregar el primer paso antes de enviarlo a revisión.
            </p>
          {/if}
        </div>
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
                  <strong>Referencia visual:</strong>
                  {#if urlCapturaSegura}
                    <a href={urlCapturaSegura} target="_blank" rel="noopener noreferrer">
                      Abrir imagen del paso {idx + 1}
                    </a>
                  {:else}
                    <span class="texto-secundario">Ruta de referencia no válida</span>
                  {/if}
                  <span class="texto-secundario">
                    (punto focal X: {Number(paso.posicion_x).toFixed(2)}, Y: {Number(paso.posicion_y).toFixed(2)})
                  </span>
                </li>

                {#if paso.elemento_html || paso.texto_elemento}
                  <li>
                    <strong>Elemento indicado:</strong>
                    {#if paso.elemento_html}<code>{paso.elemento_html}</code>{/if}
                    {#if paso.texto_elemento} «{paso.texto_elemento}»{/if}
                  </li>
                {/if}

                {#if paso.pagina_url}
                  <li>
                    <strong>Página objetivo:</strong>
                    <span class="url-ajustable">{paso.pagina_url}</span>
                  </li>
                {/if}
              </ul>
            </li>
          {/each}
        </ol>
      {/if}
    </section>

    {#if puedeVerRevisiones && revisiones.length > 0}
      <section class="bloque-seccion" aria-labelledby="subtitulo-historial-rev">
        <h3 id="subtitulo-historial-rev">Historial de revisiones ({revisiones.length})</h3>

        <ul class="lista-revisiones">
          {#each revisiones as rev (rev.id)}
            <li class="item-revision">
              <p>
                <strong>Dictamen:</strong> {rev.resultado}
                <span class="texto-secundario"> · {formatearFecha(rev.fecha_revision)}</span>
              </p>
              <p>
                <strong>Observaciones:</strong>
                {rev.observaciones ?? 'Sin observaciones adicionales.'}
              </p>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {/if}
</section>
