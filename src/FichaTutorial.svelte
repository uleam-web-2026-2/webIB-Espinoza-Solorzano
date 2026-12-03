<script lang="ts">
  import { mostrarFormato } from './estado';
  import type { TutorialConCategoria } from './tipos';

  let { tutorial }: { tutorial: TutorialConCategoria } = $props();
</script>

<article class="ficha-tutorial">
  <p class="ficha-meta"><strong>{tutorial.categorias?.nombre ?? 'Sin categoría'}</strong> <span>· {mostrarFormato(tutorial.formato)}</span></p>
  <h3>{tutorial.titulo}</h3>
  {#if tutorial.descripcion}<p>{tutorial.descripcion}</p>{/if}
  <a class="ficha-accion" href={`#/tutoriales/${tutorial.id}`} aria-label={`Abrir tutorial: ${tutorial.titulo}`}>Abrir tutorial <span aria-hidden="true">→</span></a>
</article>
