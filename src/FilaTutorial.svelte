<script lang="ts">
  import { nombreEstado } from './estado';
  import type {
    EstadoTutorial,
    FormatoTutorial,
    TutorialConCategoria,
  } from './tipos';

  let {
    tutorial,
    estadosPermitidos,
    cambiandoId,
    alCambiarEstado,
  }: {
    tutorial: TutorialConCategoria;
    estadosPermitidos: EstadoTutorial[];
    cambiandoId: number | null;
    alCambiarEstado: (
      tutorial: TutorialConCategoria,
      nuevo: EstadoTutorial
    ) => Promise<void>;
  } = $props();

  function mostrarFormato(formato: FormatoTutorial): string {
    if (formato === 'paso-a-paso') return 'Paso a paso';
    if (formato === 'video') return 'Video';
    return 'Interactivo';
  }
</script>

<tr>
  <td>{tutorial.titulo}</td>

  <td>{tutorial.categorias?.nombre ?? 'Sin categoría'}</td>

  <td>{mostrarFormato(tutorial.formato)}</td>

  <td>{nombreEstado(tutorial.estado)}</td>

  <td>
    <a
      href={`#/tutoriales/${tutorial.id}`}
      aria-label={`Ver detalle de ${tutorial.titulo}`}
    >
      Ver detalle
    </a>
  </td>

  <td>
    {#each estadosPermitidos as nuevo (nuevo)}
      <button
        type="button"
        disabled={cambiandoId !== null}
        onclick={() => void alCambiarEstado(tutorial, nuevo)}
      >
        {cambiandoId === tutorial.id
          ? 'Guardando...'
          : `Pasar a ${nombreEstado(nuevo)}`}
      </button>
    {:else}
      <span>Sin acciones disponibles</span>
    {/each}
  </td>
</tr>
