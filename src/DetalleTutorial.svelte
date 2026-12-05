<script lang="ts">
  import { onMount } from 'svelte';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
  import Layers from '@lucide/svelte/icons/layers';
  import Package from '@lucide/svelte/icons/package';
  import PencilLine from '@lucide/svelte/icons/pencil-line';
  import Tag from '@lucide/svelte/icons/tag';
  import { esErrorDeRed, traducirErrorUsuario } from './errores';
  import { mostrarFormato, nombreEstado } from './estado';
  import { leerCatalogoPublico } from './catalogoPublico';
  import PagoPaquete from './PagoPaquete.svelte';
  import {
    obtenerPaquetePorTutorial,
    obtenerPedidoPropioPaquete,
  } from './paquetes';
  import { listarPasosTutorial } from './pasos';
  import { listarRevisionesTutorial } from './revisiones';
  import { sesion } from './sesion.svelte';
  import { obtenerTutorialPorId } from './tutoriales';
  import VisorPasos from './VisorPasos.svelte';
  import type {
    PaquetePractica,
    PasoTutorial,
    PedidoPaquete,
    Revision,
    TutorialConCategoria,
  } from './tipos';

  let {
    idTutorial,
    tutorialInicial = null,
    cupon = '',
    llegada = null,
    onCuponGastado,
    encabezadoPrincipal = $bindable<HTMLHeadingElement | null>(null),
  }: {
    idTutorial: number;
    tutorialInicial?: TutorialConCategoria | null;
    cupon?: string;
    llegada?: string | null;
    onCuponGastado?: () => void;
    encabezadoPrincipal?: HTMLHeadingElement | null;
  } = $props();

  let tutorial = $state<TutorialConCategoria | null>(null);
  let pasos = $state<PasoTutorial[]>([]);
  let revisiones = $state<Revision[]>([]);
  let paquete = $state<PaquetePractica | null>(null);
  let pedidoInicial = $state<PedidoPaquete | null>(null);

  let fechaCopia = $state<string | null>(null);
  let paqueteVisible = $derived(tutorial?.estado === 'publicado' && !fechaCopia ? paquete : null);
  let cargando = $state(true);
  let error = $state('');
  let errorHistorial = $state('');
  let cargandoHistorial = $state(false);
  let encabezadoPasos = $state<HTMLHeadingElement>();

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

  
  async function obtenerContenido() {
    // Si hay una sesión activa, consultar primero con las credenciales
    // del usuario, incluso cuando el tutorial ya está publicado.
    if (sesion.actual && navigator.onLine) {
      try {
        const actual = await obtenerTutorialPorId(idTutorial);

        if (actual) {
          const lista = await listarPasosTutorial(actual.id);

          return {
            tutorial: actual,
            pasos: lista,
            fecha: null,
          };
        }
      } catch (err) {
        // Solo una caída de red permite recurrir al catálogo público.
        if (!esErrorDeRed(err)) throw err;
      }
    }

    // Los visitantes sin sesión utilizan el catálogo público.
    const publico = await leerCatalogoPublico(idTutorial);
    const fila = publico.filas[0] ?? null;

    return {
      tutorial: fila,
      pasos: fila?.pasos_tutorial ?? [],
      fecha: publico.fecha,
    };
  }


  async function cargarHistorial(): Promise<void> {
    cargandoHistorial = true;
    errorHistorial = '';
    try {
      revisiones = await listarRevisionesTutorial(idTutorial);
    } catch (err) {
      errorHistorial = traducirErrorUsuario(err, 'No se pudo consultar el historial de revisiones.');
    } finally {
      cargandoHistorial = false;
    }
  }

  async function cargarPaquete(): Promise<void> {
    if (!tutorial || tutorial.estado !== 'publicado' || fechaCopia) {
      paquete = null;
      pedidoInicial = null;
      return;
    }

    try {
      const encontrado = await obtenerPaquetePorTutorial(tutorial.id);
      pedidoInicial = encontrado && sesion.actual
        ? await obtenerPedidoPropioPaquete(encontrado.id).catch(() => null)
        : null;
      paquete = encontrado;
    } catch {
      paquete = null;
      pedidoInicial = null;
    }
  }

  async function cargarDetalle(): Promise<void> {
    cargando = true;
    error = '';
    errorHistorial = '';
    revisiones = [];
    paquete = null;
    pedidoInicial = null;
    try {
      const contenido = await obtenerContenido();
      tutorial = contenido.tutorial;
      pasos = contenido.pasos;
      fechaCopia = contenido.fecha;
      if (puedeVerRevisiones && !fechaCopia) void cargarHistorial();
      void cargarPaquete();
    } catch (err) {
      error = traducirErrorUsuario(err, 'No se pudo cargar el detalle del tutorial. Inténtelo nuevamente.');
    } finally {
      cargando = false;
    }
  }

  onMount(() => {
    void cargarDetalle();
  });
</script>

<section class="detalle-tutorial" aria-labelledby="titulo-principal">
  {#if tutorial && (puedeEditar || puedeRevisar)}
    <div class="barra-acciones-vista barra-lector">
      <div class="acciones-celda">
        {#if puedeEditar}
          <a class="enlace-boton" href={`#/tutoriales/${tutorial.id}/editar`}>
            <PencilLine size={17} /> Editar borrador y pasos
          </a>
        {/if}
        {#if puedeRevisar}
          <a class="enlace-boton" href={`#/revisiones/${tutorial.id}`}>
            <ClipboardCheck size={17} /> Ir a revisión del tutorial
          </a>
        {/if}
      </div>
    </div>
  {/if}

  <header class="cabecera-lector">
    <h1 id="titulo-principal" tabindex="-1" bind:this={encabezadoPrincipal}>
      {tutorial?.titulo ?? 'Detalle del tutorial'}
    </h1>
    {#if !cargando && !error && tutorial?.descripcion}
      <p class="descripcion-lectura">{tutorial.descripcion}</p>
    {/if}
  </header>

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
        Regrese a la <a href="#/">Biblioteca</a> para elegir un tutorial disponible.
      </p>
    </div>

  {:else}
    {#if fechaCopia}
      <p class="mensaje-aviso" role="status">Copia pública guardada el {formatearFecha(fechaCopia)}. Las referencias visuales requieren conexión.</p>
    {/if}
    <div class="resumen-lector">
      <dl class="metadatos-lector">
        <div>
          <dt><Tag size={14} /> Categoría</dt>
          <dd>{tutorial.categorias?.nombre ?? 'Sin categoría'}</dd>
        </div>
        <div>
          <dt>
            {tutorial.estado === 'en_revision'
              ? 'Enviado por'
              : tutorial.estado === 'publicado' ? 'Publicado por' : 'Creado por'}
          </dt>
          <dd>{tutorial.autor?.nombre ?? 'Autor no disponible'}</dd>
        </div>
        <div>
          <dt><Layers size={14} /> Formato</dt>
          <dd>{mostrarFormato(tutorial.formato)}</dd>
        </div>
        <div>
          <dt><BookOpen size={14} /> Estado</dt>
          <dd>
            <span class="etiqueta-estado estado-{tutorial.estado}">
              {nombreEstado(tutorial.estado)}
            </span>
          </dd>
        </div>

      </dl>
      <div class="acciones-celda accesos-lector">
        {#if pasos.length > 0}
          <button type="button" class="boton-secundario acceso-pasos" onclick={() => encabezadoPasos?.focus()}>
            Ir a los pasos <ArrowDown size={16} />
          </button>
        {/if}
        {#if paqueteVisible}
          <button type="button" class="boton-secundario" onclick={() => document.getElementById('titulo-paquete-practica')?.focus()}>
            <Package size={16} /> Ver paquete de práctica
          </button>
        {/if}
      </div>
    </div>

    <div class="distribucion-lector" class:lector-con-paquete={Boolean(paqueteVisible)}>
    <section class="bloque-seccion seccion-pasos-tutorial" aria-labelledby="subtitulo-pasos-detalle">
      <h2 id="subtitulo-pasos-detalle" tabindex="-1" bind:this={encabezadoPasos}>Pasos del tutorial</h2>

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
        <VisorPasos {pasos} ocultarImagenes={Boolean(fechaCopia)} />
      {/if}
    </section>

    {#if paqueteVisible}
      <PagoPaquete
        paquete={paqueteVisible}
        {pedidoInicial}
        {cupon}
        {llegada}
        {onCuponGastado}
      />
    {/if}
    </div>

    {#if puedeVerRevisiones && !fechaCopia}
      <section class="bloque-seccion" aria-labelledby="subtitulo-historial-rev">
        <h2 id="subtitulo-historial-rev">Historial de revisiones</h2>
        {#if cargandoHistorial}
          <p role="status">Cargando historial de revisiones…</p>
        {:else if errorHistorial}
          <p role="alert" class="mensaje-error">{errorHistorial}</p>
          <button type="button" onclick={() => void cargarHistorial()}>Reintentar historial</button>
        {:else if revisiones.length === 0}
          <p>Este tutorial todavía no tiene dictámenes registrados.</p>
        {:else}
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
        {/if}
      </section>
    {/if}
  {/if}
</section>
