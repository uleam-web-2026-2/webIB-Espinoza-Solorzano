<script lang="ts">
  import BookOpen from '@lucide/svelte/icons/book-open';
  import Play from '@lucide/svelte/icons/play';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import { mostrarFormato } from './estado';
  import type { TutorialConCategoria } from './tipos';

  let { tutorial, compacta = false }: { tutorial: TutorialConCategoria; compacta?: boolean } = $props();
  const iconosFormato = {
    'paso-a-paso': BookOpen,
    video: Play,
    interactivo: MousePointerClick,
  };
  let IconoFormato = $derived(iconosFormato[tutorial.formato]);
</script>

<article class={`ficha-tutorial formato-${tutorial.formato}`} class:ficha-compacta={compacta}>
  {#if compacta}
    <div class="ficha-formato">
      <IconoFormato size={18} aria-hidden="true" />
      {mostrarFormato(tutorial.formato)}
    </div>
    <p class="ficha-categoria">{tutorial.categorias?.nombre ?? 'Sin categoría'}</p>
  {:else}
    <div class="ficha-visual" aria-hidden="true"><span></span></div>
    <p class="ficha-meta">
    <strong>{tutorial.categorias?.nombre ?? 'Sin categoría'}</strong>
    <span>{mostrarFormato(tutorial.formato)}</span>
    </p>
  {/if}
  <h3>{tutorial.titulo}</h3>
  {#if tutorial.paquetes_practica}<p class="indicador-paquete-listado">Recursos descargables</p>{/if}
  {#if compacta}
    {#if tutorial.autor?.nombre}<p class="ficha-autor">Por {tutorial.autor.nombre}</p>{/if}
  {:else}
    {#if tutorial.descripcion}<p class="ficha-descripcion">{tutorial.descripcion}</p>{/if}
    <p class="ficha-meta">Publicado por: <strong>{tutorial.autor?.nombre ?? 'Autor no disponible'}</strong></p>
  {/if}
  <a class="ficha-accion" href={`#/tutoriales/${tutorial.id}`} aria-label={`Abrir tutorial: ${tutorial.titulo}`}>
    Abrir tutorial
  </a>
</article>
