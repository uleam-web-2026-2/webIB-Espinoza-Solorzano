<script lang="ts">
  import { mostrarFormato } from './estado';
  import type { TutorialConCategoria } from './tipos';

  let { tutorial }: { tutorial: TutorialConCategoria } = $props();
</script>

<article class={`ficha-tutorial formato-${tutorial.formato}`}>
  <div class="ficha-visual" aria-hidden="true"><span></span></div>
  <p class="ficha-meta">
    <strong>{tutorial.categorias?.nombre ?? 'Sin categoría'}</strong>
    <span>{mostrarFormato(tutorial.formato)}</span>
  </p>
  <h3>{tutorial.titulo}</h3>
  {#if tutorial.descripcion}<p class="ficha-descripcion">{tutorial.descripcion}</p>{/if}
  <p class="ficha-meta">Publicado por: <strong>{tutorial.autor?.nombre ?? 'Autor no disponible'}</strong></p>
  <a class="ficha-accion" href={`#/tutoriales/${tutorial.id}`} aria-label={`Abrir tutorial: ${tutorial.titulo}`}>
    Abrir tutorial
  </a>
</article>
