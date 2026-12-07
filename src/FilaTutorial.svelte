<script lang="ts">
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { mostrarFormato, nombreEstado } from './estado';
  import type {
    EstadoTutorial,
    TutorialConCategoria,
  } from './tipos';

  let {
    tutorial,
    vistaGestion,
    mostrarColumnaAcciones,
    puedeEditarBorrador,
    puedeRevisar,
    estadosPermitidos,
    cambiandoId,
    alCambiarEstado,
  }: {
    tutorial: TutorialConCategoria;
    vistaGestion: boolean;
    mostrarColumnaAcciones: boolean;
    puedeEditarBorrador: boolean;
    puedeRevisar: boolean;
    estadosPermitidos: EstadoTutorial[];
    cambiandoId: number | null;
    alCambiarEstado: (
      tutorial: TutorialConCategoria,
      nuevo: EstadoTutorial
    ) => Promise<void>;
  } = $props();
</script>

<tr data-estado={vistaGestion ? tutorial.estado : undefined}>
  <th scope="row" data-label="Título">
    {#if vistaGestion}
      <a class="titulo-tutorial-gestion" href={`#/tutoriales/${tutorial.id}`}>
        <span>{tutorial.titulo}</span>
        <ChevronRight size={16} aria-hidden="true" />
      </a>
      <span class="dato-secundario-gestion">{tutorial.autor?.nombre ?? 'Autor no disponible'}</span>
      {#if tutorial.paquetes_practica}<span class="indicador-paquete-listado">Recursos descargables</span>{/if}
    {:else}
      {tutorial.titulo}
    {/if}
  </th>

  {#if !vistaGestion}
    <td data-label="Autor">{tutorial.autor?.nombre ?? 'Autor no disponible'}</td>
  {/if}
  <td data-label="Categoría">
    {tutorial.categorias?.nombre ?? 'Sin categoría'}
    {#if vistaGestion}<span class="dato-secundario-gestion">{mostrarFormato(tutorial.formato)}</span>{/if}
  </td>
  {#if !vistaGestion}
    <td data-label="Formato">{mostrarFormato(tutorial.formato)}</td>
  {/if}

  <td data-label="Estado">
    <span class="etiqueta-estado estado-{tutorial.estado}">
      {nombreEstado(tutorial.estado)}
    </span>
  </td>

  {#if mostrarColumnaAcciones}
  <td data-label={vistaGestion ? 'Acciones' : 'Navegación'}>
    <div class="acciones-celda">
      {#if !vistaGestion}
      <a
        href={`#/tutoriales/${tutorial.id}`}
        aria-label={`Ver detalle de ${tutorial.titulo}`}
      >
        Ver detalle
      </a>
      {/if}

      {#if puedeEditarBorrador}
        <a
          class="accion-principal-listado"
          href={`#/tutoriales/${tutorial.id}/editar`}
          aria-label={`Editar borrador: ${tutorial.titulo}`}
        >
          Editar
        </a>
      {/if}

      {#if puedeRevisar}
        <a
          class="accion-principal-listado"
          href={`#/revisiones/${tutorial.id}`}
          aria-label={`Revisar tutorial: ${tutorial.titulo}`}
        >
          Revisar tutorial
        </a>
      {/if}
      {#each estadosPermitidos as nuevo (nuevo)}
          {@const accion = nuevo === 'en_revision' ? 'Enviar a revisión' : `Pasar a ${nombreEstado(nuevo)}`}
          <button
            type="button"
            class="boton-secundario"
            disabled={cambiandoId !== null}
            aria-label={cambiandoId === tutorial.id
              ? `Guardando cambio de ${tutorial.titulo}`
              : `${accion}: ${tutorial.titulo}`}
            onclick={() => void alCambiarEstado(tutorial, nuevo)}
          >
            {cambiandoId === tutorial.id
              ? 'Guardando...'
              : accion}
          </button>
      {/each}
    </div>
  </td>
  {/if}
</tr>
