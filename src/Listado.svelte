<script lang="ts">
  import FichaTutorial from "./FichaTutorial.svelte";
  import FilaTutorial from "./FilaTutorial.svelte";
  import { sesion } from "./sesion.svelte";

  import type { FiltroTutorial } from "./filtro";
  import type { EstadoTutorial, TutorialConCategoria } from "./tipos";

  let {
    tutoriales,
    filtro,
    busqueda = $bindable(""),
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
    busqueda: string;
    cargando: boolean;
    error: string;
    cambiandoId: number | null;
    mensajeCambio: string;
    errorCambio: string;
    alCambiarFiltro: (filtro: FiltroTutorial) => void;
    alReintentar: () => Promise<void>;
    estadosPermitidos: (tutorial: TutorialConCategoria) => EstadoTutorial[];
    alCambiarEstado: (
      tutorial: TutorialConCategoria,
      nuevo: EstadoTutorial,
    ) => Promise<void>;
  } = $props();

  let entradaBusqueda = $state<HTMLInputElement>();
  let filtroActivo = $derived(sesion.actual ? filtro : "todos");
  let consulta = $derived(normalizarBusqueda(busqueda));
  let tutorialesFiltrados = $derived(tutoriales.filter((tutorial) =>
    (filtroActivo === "todos" || tutorial.estado === filtroActivo) &&
    [tutorial.titulo, tutorial.categorias?.nombre ?? ""].some((texto) =>
      normalizarBusqueda(texto).includes(consulta),
    ),
  ));

  function normalizarBusqueda(texto: string): string {
    return texto.trim().toLocaleLowerCase("es").normalize("NFD").replace(/\p{M}/gu, "");
  }

  function limpiarBusqueda(): void {
    busqueda = "";
    entradaBusqueda?.focus();
  }
</script>

<section aria-labelledby="titulo-listado">
  <h2 id="titulo-listado">
    {sesion.actual
      ? "Mis tutoriales y catálogo visible"
      : "Tutoriales publicados"}
  </h2>

  <p class="texto-secundario">
    {#if sesion.perfil?.rol === "Creador"}
      Gestione sus borradores, agregue pasos desde «Editar borrador» y envíelos
      a revisión cuando estén listos.
    {:else if sesion.perfil?.rol === "Revisor"}
      Consulte todos los tutoriales o abra la <a href="#/revisiones"
        >Bandeja de revisión</a
      > para evaluar entregas pendientes.
    {:else}
      Explore los tutoriales aprobados por la comunidad o <a href="#/acceso"
        >inicie sesión</a
      > para gestionar contenido.
    {/if}
  </p>

  <search aria-label="Buscar tutoriales" class="buscador-biblioteca">
    <div class="grupo-campo campo-busqueda">
      <label for="buscar-tutorial">Buscar por título o categoría</label>
      <div class="entrada-busqueda">
        <input id="buscar-tutorial" type="search" bind:value={busqueda} bind:this={entradaBusqueda} />
        {#if busqueda}
          <button type="button" class="boton-secundario" onclick={limpiarBusqueda}>Limpiar</button>
        {/if}
      </div>
    </div>
    {#if sesion.actual}
      <div class="grupo-campo filtro-barra">
        <label for="filtro-estado">Filtrar por estado</label>
        <select
          id="filtro-estado"
          name="filtro-estado"
          value={filtro}
          onchange={(evento) =>
            alCambiarFiltro(evento.currentTarget.value as FiltroTutorial)}
        >
          <option value="todos">Todos</option>
          <option value="borrador">Borrador</option>
          <option value="en_revision">En revisión</option>
          <option value="publicado">Publicado</option>
        </select>
      </div>
    {/if}
  </search>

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

  {#if cargando}
    <p role="status" class="bloque-estado">
      Cargando tutoriales disponibles...
    </p>
  {:else if error}
    <div role="alert" class="bloque-alerta">
      <p class="mensaje-error">{error}</p>
      <button type="button" onclick={() => void alReintentar()}>
        Reintentar carga
      </button>
    </div>
  {:else if tutoriales.length === 0}
    <div class="bloque-estado">
      {#if sesion.perfil?.rol === "Creador"}
        <p>
          Todavía no hay tutoriales disponibles. Cree su primer borrador en <a
            href="#/nuevo">Nuevo tutorial</a
          >.
        </p>
      {:else if sesion.actual}
        <p>No hay tutoriales registrados en este momento.</p>
      {:else}
        <p>
          Todavía no hay tutoriales publicados. Puede <a href="#/acceso"
            >iniciar sesión</a
          > si cuenta con un perfil de Creador o Revisor.
        </p>
      {/if}
    </div>
  {:else if tutorialesFiltrados.length === 0}
    <div role="status" class="bloque-estado">
      <p>
        {sesion.actual
          ? "Ningún tutorial coincide con la búsqueda y el filtro seleccionados."
          : "Ningún tutorial coincide con la búsqueda."}
      </p>
    </div>
  {:else}
    {#if !sesion.actual}
      <p class="conteo-resultados" role="status">{tutorialesFiltrados.length} {tutorialesFiltrados.length === 1 ? "resultado" : "resultados"}</p>
      <div class="fichas">
        {#each tutorialesFiltrados as tutorial (tutorial.id)}<FichaTutorial {tutorial} />{/each}
      </div>
    {:else}
    <div
      class="tabla-contenedor"
      role="region"
      aria-labelledby="caption-tutoriales"
    >
      <table>
        <caption id="caption-tutoriales">
          Listado de tutoriales ({tutorialesFiltrados.length}
          {tutorialesFiltrados.length === 1 ? "resultado" : "resultados"})
        </caption>

        <thead>
          <tr>
            <th scope="col">Título</th>
            <th scope="col">Categoría</th>
            <th scope="col">Formato</th>
            <th scope="col">Estado</th>
            <th scope="col">Navegación</th>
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
    </div>
    {/if}
  {/if}
</section>
