<script lang="ts">
  import { onMount, tick } from 'svelte';
  import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
  import EyeOff from '@lucide/svelte/icons/eye-off';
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
  import { listarRevisionesTutorial, registrarBajaTutorial } from './revisiones';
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
    onTutorialRetirado,
    encabezadoPrincipal = $bindable<HTMLHeadingElement | null>(null),
  }: {
    idTutorial: number;
    tutorialInicial?: TutorialConCategoria | null;
    cupon?: string;
    llegada?: string | null;
    onCuponGastado?: () => void;
    onTutorialRetirado?: () => void;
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
  let dialogoBaja = $state<HTMLDialogElement>();
  let motivoBaja = $state('');
  let enviandoBaja = $state(false);
  let errorBaja = $state('');
  let confirmacionBaja = $state<HTMLParagraphElement>();
  let bajaRegistrada = $state<Revision | null>(null);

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

  let puedeRetirar = $derived(
    tutorial?.estado === 'publicado' && !fechaCopia &&
      sesion.perfil?.rol === 'Revisor' && sesion.perfil.id !== tutorial.autor_id
  );

  function abrirBaja(): void {
    motivoBaja = '';
    errorBaja = '';
    dialogoBaja?.showModal();
  }

  async function confirmarBaja(evento: SubmitEvent): Promise<void> {
    evento.preventDefault();
    if (!puedeRetirar || !tutorial || enviandoBaja) return;
    const motivo = motivoBaja.trim();
    if (!motivo) {
      errorBaja = 'Escribe un motivo para dar de baja el tutorial.';
      return;
    }

    enviandoBaja = true;
    errorBaja = '';
    try {
      const { tutorial: actualizado, revision } = await registrarBajaTutorial(
        tutorial.id, motivo, tutorial.fecha_actualizacion
      );
      dialogoBaja?.close();
      tutorial = { ...tutorial, ...actualizado };
      revisiones = [revision, ...revisiones];
      bajaRegistrada = revision;
      onTutorialRetirado?.();
      await tick();
      confirmacionBaja?.focus();
    } catch (err) {
      errorBaja = traducirErrorUsuario(err, 'No se pudo dar de baja el tutorial.');
    } finally {
      enviandoBaja = false;
    }
  }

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
      const lista = await listarRevisionesTutorial(idTutorial);
      revisiones = bajaRegistrada && !lista.some(revision => revision.id === bajaRegistrada?.id)
        ? [bajaRegistrada, ...lista]
        : lista;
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

<section class={["detalle-tutorial", tutorial && `formato-${tutorial.formato}`]} aria-labelledby="titulo-principal">
  <header class="cabecera-lector" class:cabecera-lector-tematica={Boolean(tutorial)}>
    <h1 id="titulo-principal" tabindex="-1" bind:this={encabezadoPrincipal}>
      {tutorial?.titulo ?? 'Detalle del tutorial'}
    </h1>
    {#if !cargando && !error && tutorial?.descripcion}
      <p class="descripcion-lectura">{tutorial.descripcion}</p>
    {/if}
    {#if tutorial}
      <div class="pie-cabecera-lector">
        <ul class="datos-lector" aria-label="Datos del tutorial" role="list">
          {#if sesion.perfil}
            <li><span class="etiqueta-estado estado-{tutorial.estado}">{nombreEstado(tutorial.estado)}</span></li>
          {/if}
          {#if tutorial.categorias?.nombre}
            <li class="categoria-lector"><Tag size={15} aria-hidden="true" /> {tutorial.categorias.nombre}</li>
          {/if}
          {#if tutorial.autor?.nombre}<li>Por {tutorial.autor.nombre}</li>{/if}
          <li>{mostrarFormato(tutorial.formato)}</li>
          {#if sesion.perfil || pasos.length > 0}<li>{pasos.length} {pasos.length === 1 ? 'paso' : 'pasos'}</li>{/if}
        </ul>
        {#if paqueteVisible}
          <button type="button" class="boton-secundario acceso-paquete-publico"
            onclick={() => document.getElementById('titulo-paquete-practica')?.focus()}>
            <Package size={16} aria-hidden="true" /> Ver paquete de práctica
          </button>
        {/if}
      </div>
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
    {#if bajaRegistrada}
      <p class="mensaje-aviso" role="status" tabindex="-1" bind:this={confirmacionBaja}>
        Tutorial retirado del catálogo. El creador puede consultar el motivo en el historial de revisiones.
      </p>
    {/if}
    <div class="distribucion-lector" class:lector-con-paquete={Boolean(paqueteVisible)}>
      <section class="bloque-seccion seccion-pasos-tutorial" aria-labelledby="subtitulo-pasos-detalle">
        <div class="encabezado-pasos-detalle">
          <h2 id="subtitulo-pasos-detalle">Pasos del tutorial</h2>
          {#if puedeEditar}
            <a class="accion-desde-detalle" href={`#/tutoriales/${tutorial.id}/editar`}>
              <PencilLine size={18} aria-hidden="true" /> Editar borrador y pasos
            </a>
          {:else if puedeRevisar}
            <a class="accion-desde-detalle" href={`#/revisiones/${tutorial.id}`}>
              <ClipboardCheck size={18} aria-hidden="true" /> Ir a revisión del tutorial
            </a>
          {:else if puedeRetirar}
            <button type="button" class="boton-baja" aria-haspopup="dialog" onclick={abrirBaja}>
              <EyeOff size={18} aria-hidden="true" /> Dar de baja
            </button>
          {/if}
        </div>

        {#if pasos.length === 0}
          <div class="bloque-estado">
            <p>{puedeEditar
              ? 'Este borrador todavía no tiene pasos. Puedes agregar el primero desde el editor.'
              : 'Este tutorial todavía no tiene pasos registrados.'}</p>
          </div>
        {:else}
          <VisorPasos
            {pasos}
            ocultarImagenes={Boolean(fechaCopia)}
            lecturaPublica={!sesion.actual}
            lecturaTematica
            esVideo={tutorial.formato === 'video'}
            mantenerFocoEnControles={sesion.perfil?.rol === 'Revisor'}
          />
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
      <section class="bloque-seccion historial-detalle" aria-labelledby="subtitulo-historial-rev">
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

<dialog
  class="dialogo-baja"
  aria-labelledby="titulo-baja"
  aria-describedby="explicacion-baja"
  bind:this={dialogoBaja}
  oncancel={(evento) => { if (enviandoBaja) evento.preventDefault(); }}
>
  <h2 id="titulo-baja">Dar de baja el tutorial</h2>
  <p id="explicacion-baja">
    «{tutorial?.titulo}» dejará de aparecer en la biblioteca y volverá a Borrador. El creador verá el motivo en el historial.
  </p>
  <form onsubmit={confirmarBaja}>
    <div class="grupo-campo">
      <label for="motivo-baja">Motivo de la baja (obligatorio)</label>
      <textarea id="motivo-baja" bind:value={motivoBaja} required readonly={enviandoBaja} rows="4"></textarea>
      {#if errorBaja}<p role="alert" class="mensaje-error">{errorBaja}</p>{/if}
    </div>
    <div class="acciones-celda">
      <button type="button" class="boton-secundario" disabled={enviandoBaja} onclick={() => dialogoBaja?.close()}>Cancelar</button>
      <button type="submit" class="boton-baja confirmar-baja" aria-disabled={enviandoBaja}>
        {enviandoBaja ? 'Retirando tutorial…' : 'Confirmar baja'}
      </button>
    </div>
  </form>
</dialog>

<style>
  .boton-baja {
    gap: .5rem;
    border-color: #9a3451;
    border-radius: .55rem;
    background: #fcebee;
    color: #851f37;
  }
  .boton-baja:hover:not(:disabled) { background: #f8d9e0; border-color: #9a3451; }
  .dialogo-baja {
    inline-size: min(32rem, calc(100% - 2rem));
    max-block-size: calc(100% - 2rem);
    padding: clamp(1rem, 4vw, 1.6rem);
    border: 1px solid var(--biblioteca-linea);
    border-radius: .85rem;
    background: #fff;
    color: var(--biblioteca-tinta);
    overflow-wrap: anywhere;
  }
  .dialogo-baja::backdrop { background: rgb(22 25 50 / .62); }
  .dialogo-baja h2 { margin: 0; font-size: 1.45rem; }
  .dialogo-baja .acciones-celda { justify-content: flex-end; }
  .confirmar-baja,
  .confirmar-baja:hover:not(:disabled) { background: #851f37; color: #fff; }
  .confirmar-baja[aria-disabled="true"] { cursor: progress; }
</style>
