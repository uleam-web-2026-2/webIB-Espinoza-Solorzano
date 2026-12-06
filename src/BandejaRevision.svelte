<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Clapperboard from '@lucide/svelte/icons/clapperboard';
  import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
  import Clock3 from '@lucide/svelte/icons/clock-3';
  import Inbox from '@lucide/svelte/icons/inbox';
  import ListOrdered from '@lucide/svelte/icons/list-ordered';
  import MousePointer2 from '@lucide/svelte/icons/mouse-pointer-2';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import UserRound from '@lucide/svelte/icons/user-round';
  import { traducirErrorUsuario } from './errores';
  import { mostrarFormato } from './estado';
  import { sesion } from './sesion.svelte';
  import { obtenerBandejaRevision } from './tutoriales';
  import type { FormatoTutorial, TutorialConCategoria } from './tipos';

  let { encabezadoPrincipal = $bindable<HTMLHeadingElement | null>(null) }:
    { encabezadoPrincipal?: HTMLHeadingElement | null } = $props();
  let tutorialesEnRevision = $state<TutorialConCategoria[]>([]);
  let fechaCopia = $state<string | null>(null);
  let cargando = $state(false);
  let error = $state('');
  let consultado = $state(false);

  const iconosFormato = {
    'paso-a-paso': ListOrdered,
    video: Clapperboard,
    interactivo: MousePointer2,
  } satisfies Record<FormatoTutorial, typeof ListOrdered>;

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

  async function cargarBandeja(): Promise<void> {
    if (cargando) return;
    cargando = true;
    error = '';

    try {
      const resultado = await obtenerBandejaRevision();
      tutorialesEnRevision = resultado.tutoriales;
      fechaCopia = resultado.fechaCopia;
    } catch (err) {
      error = traducirErrorUsuario(
        err,
        'No se pudo cargar la bandeja de revisión. Inténtelo nuevamente.'
      );
    } finally {
      cargando = false;
      consultado = true;
    }
  }

  $effect(() => {
    if (!sesion.cargando && sesion.perfil?.rol === 'Revisor' && !consultado) {
      void cargarBandeja();
    }
  });
</script>

<section class="bandeja-revision" aria-labelledby="titulo-principal">
  <header class="cabecera-bandeja">
    <div class="titulo-bandeja">
      <span class="icono-bandeja"><ClipboardCheck size={26} aria-hidden="true" /></span>
      <h1 id="titulo-principal" tabindex="-1" bind:this={encabezadoPrincipal}>Bandeja de revisión</h1>
    </div>
    {#if !sesion.cargando && sesion.perfil?.rol === 'Revisor'}
      <button
        type="button"
        class="actualizar-bandeja"
        aria-disabled={cargando}
        onclick={() => void cargarBandeja()}
      >
        <span class:giro-actualizar={cargando}><RefreshCw size={17} aria-hidden="true" /></span>
        {cargando ? 'Actualizando bandeja' : 'Actualizar bandeja'}
      </button>
    {/if}
  </header>

  {#if sesion.cargando}
    <p role="status" class="bloque-estado">
      Comprobando permisos de Revisor...
    </p>

  {:else if !sesion.actual}
    <div role="status" class="bloque-estado">
      <p>La Bandeja de revisión requiere iniciar sesión con una cuenta de rol <strong>Revisor</strong>.</p>
      <p><a href="#/acceso">Ir a Acceso para iniciar sesión</a>.</p>
    </div>

  {:else if sesion.perfil?.rol !== 'Revisor'}
    <div role="alert" class="bloque-alerta">
      <p class="mensaje-error">
        Acceso restringido: su cuenta tiene rol {sesion.perfil?.rol ?? 'sin asignar'} y esta bandeja es exclusiva para el rol Revisor.
      </p>
      <p>Regrese a la <a href="#/">biblioteca</a> para gestionar sus propios contenidos.</p>
    </div>

  {:else if error}
    <div role="alert" class="bloque-alerta">
      <p class="mensaje-error">{error}</p>
      <button type="button" onclick={() => void cargarBandeja()}>
        Reintentar carga
      </button>
    </div>

  {:else if !consultado}
    <p role="status" class="bloque-estado">Cargando tutoriales enviados a revisión…</p>

  {:else}
    {#if fechaCopia}
      <p role="status" class="mensaje-aviso">
        Mostrando una copia guardada sin conexión el {formatearFecha(fechaCopia)}.
      </p>
    {/if}

    <section aria-labelledby="pendientes-bandeja">
      <div class="cabecera-pendientes">
        <h2 id="pendientes-bandeja">Entregas pendientes</h2>
        <span class="conteo-pendientes" role="status" aria-atomic="true">
          <span class="visually-hidden">Entregas pendientes: </span>{tutorialesEnRevision.length}
        </span>
      </div>
      {#if tutorialesEnRevision.length === 0}
        <div class="bandeja-vacia">
          <span class="icono-vacio"><Inbox size={25} aria-hidden="true" /></span>
          <div>
            <h3>No hay tutoriales pendientes de revisión</h3>
            <p>Consulta los tutoriales publicados en la <a href="#/">Biblioteca</a>.</p>
          </div>
        </div>
      {:else}
        <ul class="entregas-revision" role="list">
          {#each tutorialesEnRevision as item (item.id)}
            {@const IconoFormato = iconosFormato[item.formato] ?? ListOrdered}
            {@const fechaEnvio = item.fecha_actualizacion ?? item.fecha_creacion}
            <li class={`entrega-bandeja formato-${item.formato}`}>
              <span class="icono-entrega"><IconoFormato size={24} aria-hidden="true" /></span>
              <div class="contenido-entrega">
                <p class="formato-entrega">
                  <strong>{mostrarFormato(item.formato)}</strong>
                  <span>{item.categorias?.nombre ?? 'Sin categoría'}</span>
                </p>
                <h3>{item.titulo}</h3>
                <div class="datos-entrega">
                  <span><UserRound size={15} aria-hidden="true" /> <span class="visually-hidden">Enviado por </span>{item.autor?.nombre ?? 'Autor no disponible'}</span>
                  <span><Clock3 size={15} aria-hidden="true" /> <span class="visually-hidden">Fecha de envío </span><time datetime={fechaEnvio}>{formatearFecha(fechaEnvio)}</time></span>
                </div>
              </div>
              <a class="enlace-boton accion-entrega" href={`#/revisiones/${item.id}`} aria-label={`Revisar tutorial: ${item.titulo}`}>
                Revisar tutorial
                <span class="flecha-entrega"><ArrowRight size={18} aria-hidden="true" /></span>
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
</section>

<style>
  .cabecera-bandeja {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem 1.5rem;
    margin-block-end: clamp(1.3rem, 3vw, 2rem);
    padding: clamp(1rem, 3vw, 2rem);
    border-radius: 1rem;
    background: linear-gradient(115deg, var(--biblioteca-noche) 12%, #3c2867);
    color: #fff;
  }

  .titulo-bandeja,
  .cabecera-pendientes {
    display: flex;
    align-items: center;
    gap: .75rem;
  }

  .titulo-bandeja h1 {
    margin: 0;
    color: inherit;
    font-size: clamp(1.55rem, 3.6vw, 2.6rem);
    letter-spacing: -.03em;
    line-height: 1.12;
    overflow-wrap: anywhere;
  }

  .titulo-bandeja h1:focus-visible,
  .actualizar-bandeja:focus-visible {
    outline: 3px solid #fff;
    outline-offset: 3px;
  }

  .icono-bandeja,
  .icono-entrega,
  .icono-vacio {
    display: grid;
    flex: none;
    place-items: center;
    inline-size: 3rem;
    block-size: 3rem;
    border-radius: .75rem;
  }

  .icono-bandeja {
    border: 1px solid #9e8fbc;
    background: #46346e;
    color: #f1e9ff;
  }

  .actualizar-bandeja {
    min-inline-size: min(100%, 12rem);
    gap: .55rem;
    padding-inline: .85rem;
    border-color: #bcaadf;
    border-radius: .65rem;
    background: #f2eaff;
    color: #30204c;
  }

  .actualizar-bandeja:hover {
    background: #fff;
    border-color: #bcaadf;
  }

  .actualizar-bandeja:active,
  .actualizar-bandeja[aria-disabled="true"] {
    background: #e5d8f7;
    border-color: #c8b6e7;
  }

  .actualizar-bandeja[aria-disabled="true"] { cursor: progress; }
  .actualizar-bandeja span, .flecha-entrega { display: inline-flex; flex: none; }

  .cabecera-pendientes { margin-block-end: .8rem; }
  .cabecera-pendientes h2 {
    margin: 0;
    color: var(--biblioteca-tinta);
    font-size: clamp(1.18rem, 2.5vw, 1.5rem);
    line-height: 1.25;
  }

  .conteo-pendientes {
    min-inline-size: 1.85rem;
    padding: .22rem .55rem;
    border-radius: 99px;
    background: #eae1f8;
    color: #3b2469;
    font-size: .9rem;
    font-weight: 750;
    font-variant-numeric: tabular-nums;
    text-align: center;
  }

  .entregas-revision {
    display: grid;
    gap: .7rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .entrega-bandeja,
  .bandeja-vacia {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    gap: .8rem 1rem;
    padding: clamp(.85rem, 2.5vw, 1.3rem);
    border: 1px solid var(--biblioteca-linea);
    border-radius: .85rem;
    background: #fff;
    overflow-wrap: anywhere;
  }

  .icono-entrega {
    background: var(--formato-acento);
    color: var(--formato-fondo);
  }

  .icono-vacio { background: #eaf3ee; color: #23523d; }
  .bandeja-vacia h3 { margin: 0; color: var(--biblioteca-tinta); font-size: 1.05rem; }
  .bandeja-vacia p { margin: .3rem 0 0; }

  .formato-entrega,
  .datos-entrega {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: .3rem .75rem;
    margin: 0;
    color: #514963;
    font-size: .85rem;
  }

  .formato-entrega strong { color: var(--formato-fondo); }
  .contenido-entrega h3 {
    margin: .24rem 0 .45rem;
    color: var(--biblioteca-tinta);
    font-size: clamp(1.05rem, 2.5vw, 1.22rem);
    line-height: 1.25;
  }

  .datos-entrega > span { display: inline-flex; align-items: flex-start; gap: .35rem; min-inline-size: 0; }
  .datos-entrega :global(svg) { flex: none; margin-block-start: .12rem; }

  .accion-entrega {
    grid-column: 2;
    justify-self: start;
    gap: .45rem;
    min-block-size: 2.75rem;
    padding-inline: .75rem;
    border-color: var(--formato-fondo);
    border-radius: .6rem;
    background: var(--formato-acento);
    color: var(--formato-fondo);
    font-size: .9rem;
  }

  .accion-entrega:hover {
    border-color: var(--formato-fondo);
    background: var(--formato-fondo);
    color: #fff;
  }

  .bandeja-revision { container-type: inline-size; }

  @container (min-width: 40rem) {
    .entrega-bandeja { grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; }
    .accion-entrega { grid-column: 3; }
  }

  @media (prefers-reduced-motion: no-preference) {
    .giro-actualizar { animation: actualizar-bandeja 520ms cubic-bezier(.2, .75, .25, 1); }
  }

  @media (prefers-reduced-motion: no-preference) and (hover: hover) and (pointer: fine) {
    .flecha-entrega { transition: transform 160ms cubic-bezier(.2, .7, .3, 1); }
    .accion-entrega:hover .flecha-entrega { transform: translateX(.2rem); }
  }

  @keyframes actualizar-bandeja {
    to { transform: rotate(1turn); }
  }
</style>
