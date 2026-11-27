<script lang="ts">
  import FilaTutorial from './FilaTutorial.svelte';
  import { sesion } from './sesion.svelte';

  import type { FiltroTutorial } from './filtro';
  import type {
    EstadoTutorial,
    TutorialConCategoria,
  } from './tipos';

  let {
    tutoriales,
    filtro,
    cargando,
    error,
    cambiandoId,
    mensajeCambio,
    errorCambio,
    alCambiarFiltro,
    alReintentar,
    estadosPermitidos,
    alCambiarEstado,
  }: {
    tutoriales: TutorialConCategoria[];
    filtro: FiltroTutorial;
    cargando: boolean;
    error: string;
    cambiandoId: number | null;
    mensajeCambio: string;
    errorCambio: string;
    alCambiarFiltro: (filtro: FiltroTutorial) => void;
    alReintentar: () => Promise<void>;
    estadosPermitidos: (
      tutorial: TutorialConCategoria
    ) => EstadoTutorial[];
    alCambiarEstado: (
      tutorial: TutorialConCategoria,
      nuevo: EstadoTutorial
    ) => Promise<void>;
  } = $props();

  let tutorialesFiltrados = $derived(
    filtro === 'todos'
      ? tutoriales
      : tutoriales.filter(
          (tutorial) => tutorial.estado === filtro
        )
  );
</script>

<section aria-labelledby="titulo-listado">

  <h2 id="titulo-listado">
    {sesion.actual
      ? 'Tutoriales visibles para mí'
      : 'Tutoriales publicados'}
  </h2>

  <div>
    <label for="filtro-estado">Filtrar por estado:</label>

    <select
      id="filtro-estado"
      value={filtro}
      onchange={(evento) =>
        alCambiarFiltro(
          evento.currentTarget.value as FiltroTutorial
        )}
    >
      <option value="todos">Todos</option>
      <option value="borrador">Borrador</option>
      <option value="en_revision">En revisión</option>
      <option value="publicado">Publicado</option>
    </select>
  </div>

  {#if cargando}
    <p role="status">
      Cargando tutoriales desde Supabase...
    </p>

  {:else if error}
    <p role="alert" class="mensaje-error">
      Error al cargar: {error}
    </p>

    <button
      type="button"
      onclick={() => void alReintentar()}
    >
      Reintentar
    </button>

  {:else if tutoriales.length === 0}
    <p>
      {sesion.actual
        ? 'No hay tutoriales disponibles.'
        : 'No hay tutoriales publicados.'}
    </p>

  {:else if tutorialesFiltrados.length === 0}
    <p role="status">
      Ningún tutorial coincide con el filtro seleccionado.
    </p>

  {:else}
    <table>
      <caption>
        Listado de tutoriales obtenidos desde Supabase
      </caption>

      <thead>
        <tr>
          <th scope="col">Título</th>
          <th scope="col">Categoría</th>
          <th scope="col">Formato</th>
          <th scope="col">Estado</th>
          <th scope="col">Acción</th>
          <th scope="col">Cambiar estado</th>
        </tr>
      </thead>

      <tbody>
        {#each tutorialesFiltrados as tutorial (tutorial.id)}
          <FilaTutorial
            {tutorial}
            estadosPermitidos={estadosPermitidos(tutorial)}
            {cambiandoId}
            {alCambiarEstado}
          />
        {/each}
      </tbody>
    </table>
  {/if}

  {#if mensajeCambio}
    <p role="status" class="mensaje-exito">
      {mensajeCambio}
    </p>
  {/if}

  {#if errorCambio}
    <p role="alert" class="mensaje-error">
      {errorCambio}
    </p>
  {/if}

</section>
