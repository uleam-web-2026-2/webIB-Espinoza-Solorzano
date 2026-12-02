<script lang="ts">
  import { mostrarFormato } from './estado';
  import type { TutorialConCategoria } from './tipos';

  let { tutorial }: { tutorial: TutorialConCategoria } = $props();
</script>

<article class="ficha-tutorial">
  <p class="ficha-meta">{tutorial.categorias?.nombre ?? 'Sin categoría'} · {mostrarFormato(tutorial.formato)}</p>
  <h3>{tutorial.titulo}</h3>
  {#if tutorial.descripcion}<p>{tutorial.descripcion}</p>{/if}
  <a href={`#/tutoriales/${tutorial.id}`} aria-label={`Ver detalle de ${tutorial.titulo}`}>Ver detalle <span aria-hidden="true">→</span></a>
</article>
