<script lang="ts">
  import { mostrarFormato, nombreEstado } from './estado';
  import { sesion } from './sesion.svelte';
  import type {
    EstadoTutorial,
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

  let puedeEditarBorrador = $derived(
    sesion.perfil?.rol === 'Creador' &&
      sesion.perfil.id === tutorial.autor_id &&
      tutorial.estado === 'borrador'
  );

  let puedeRevisar = $derived(
    sesion.perfil?.rol === 'Revisor' &&
      tutorial.estado === 'en_revision'
  );
</script>

<tr>
  <th scope="row" data-label="Título">{tutorial.titulo}</th>

  <td data-label="Autor">
    {tutorial.autor?.nombre ?? 'Autor no disponible'}
  </td>

  <td data-label="Categoría">
    {tutorial.categorias?.nombre ?? 'Sin categoría'}
  </td>

  <td data-label="Formato">{mostrarFormato(tutorial.formato)}</td>

  <td data-label="Estado">
    <span class="etiqueta-estado estado-{tutorial.estado}">
      {nombreEstado(tutorial.estado)}
    </span>
  </td>

  <td data-label="Navegación">
    <div class="acciones-celda">
      <a
        href={`#/tutoriales/${tutorial.id}`}
        aria-label={`Ver detalle de ${tutorial.titulo}`}
      >
        Ver detalle
      </a>

      {#if puedeEditarBorrador}
        <a
          href={`#/tutoriales/${tutorial.id}/editar`}
          aria-label={`Editar borrador: ${tutorial.titulo}`}
        >
          Editar borrador
        </a>
      {/if}

      {#if puedeRevisar}
        <a
          href={`#/revisiones/${tutorial.id}`}
          aria-label={`Revisar tutorial: ${tutorial.titulo}`}
        >
          Revisar tutorial
        </a>
      {/if}
    </div>
  </td>

  <td data-label="Cambiar estado">
    <div class="acciones-celda">
      {#if estadosPermitidos.length > 0}
        {#each estadosPermitidos as nuevo (nuevo)}
          <button
            type="button"
            disabled={cambiandoId !== null}
            aria-label={cambiandoId === tutorial.id
              ? `Guardando cambio de ${tutorial.titulo}`
              : `Pasar a ${nombreEstado(nuevo)}: ${tutorial.titulo}`}
            onclick={() => void alCambiarEstado(tutorial, nuevo)}
          >
            {cambiandoId === tutorial.id
              ? 'Guardando...'
              : `Pasar a ${nombreEstado(nuevo)}`}
          </button>
        {/each}
      {:else if puedeRevisar}
        <a
          class="enlace-boton boton-secundario"
          href={`#/revisiones/${tutorial.id}`}
          aria-label={`Emitir dictamen para ${tutorial.titulo}`}
        >
          Emitir dictamen
        </a>
      {:else}
        <span class="texto-secundario">Sin acciones rápidas</span>
      {/if}
    </div>
  </td>
</tr>
