<script lang="ts">
  import Search from "@lucide/svelte/icons/search";
  import X from "@lucide/svelte/icons/x";
  import FichaTutorial from "./FichaTutorial.svelte";
  import FilaTutorial from "./FilaTutorial.svelte";
  import { sesion } from "./sesion.svelte";

  import { mostrarFormato } from "./estado";
  import type { FiltroTutorial, OrdenBiblioteca } from "./filtro";
  import type { EstadoTutorial, TutorialConCategoria } from "./tipos";

  let {
    tutoriales,
    filtro,
    busqueda = $bindable(""),
    categoriaActiva = $bindable(""),
    formatoActivo = $bindable(""),
    orden = $bindable("relevancia"),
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
    categoriaActiva: string;
    formatoActivo: TutorialConCategoria["formato"] | "";
    orden: OrdenBiblioteca;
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
  let categorias = $derived(
    [...new Set(tutoriales.map(tutorial => tutorial.categorias?.nombre ?? "").filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "es")),
  );
  let categoriaSeleccionada = $derived(categorias.includes(categoriaActiva) ? categoriaActiva : "");
  // El Revisor nunca puede filtrar ni mostrar borradores, aunque tenga un filtro antiguo guardado.
  let filtroActivo = $derived(
    sesion.perfil?.rol === "Revisor"
      ? (filtro === "en_revision" || filtro === "publicado" ? filtro : "todos")
      : sesion.actual ? filtro : "todos"
  );
  let terminos = $derived([...new Set(normalizarBusqueda(busqueda).split(/\s+/).filter(Boolean))]);
  let hayFiltros = $derived(Boolean(busqueda || categoriaSeleccionada || formatoActivo || filtroActivo !== "todos" || orden !== "relevancia"));
  let tutorialesFiltrados = $derived.by(() => {
    const candidatos = tutoriales.filter((tutorial) =>
      (sesion.perfil?.rol !== "Revisor" || tutorial.estado !== "borrador") &&
      (filtroActivo === "todos" || tutorial.estado === filtroActivo) &&
      (!categoriaSeleccionada || tutorial.categorias?.nombre === categoriaSeleccionada) &&
      (!formatoActivo || tutorial.formato === formatoActivo),
    );
    const coincidencias = candidatos.map(tutorial => ({ tutorial, puntos: coincidencia(tutorial, terminos) }))
      .filter(({ puntos }) => puntos >= 0);
    coincidencias.sort((a, b) => {
      if (orden === "titulo") return a.tutorial.titulo.localeCompare(b.tutorial.titulo, "es", { sensitivity: "base" });
      if (orden === "recientes") return (Date.parse(b.tutorial.fecha_creacion) || 0) - (Date.parse(a.tutorial.fecha_creacion) || 0);
      return b.puntos - a.puntos;
    });
    return coincidencias.map(({ tutorial }) => tutorial);
  });

  function normalizarBusqueda(texto: string): string {
    return texto.trim().toLocaleLowerCase("es").normalize("NFD").replace(/\p{M}/gu, "");
  }

  function coincidencia(tutorial: TutorialConCategoria, palabras: string[]): number {
    if (!palabras.length) return 0;
    const titulo = normalizarBusqueda(tutorial.titulo);
    const categoria = normalizarBusqueda(tutorial.categorias?.nombre ?? "");
    const descripcion = normalizarBusqueda(tutorial.descripcion ?? "");
    const formato = normalizarBusqueda(mostrarFormato(tutorial.formato));
    let puntos = 0;
    for (const palabra of palabras) {
      if (titulo.includes(palabra)) puntos += 4;
      else if (categoria.includes(palabra)) puntos += 2;
      else if (descripcion.includes(palabra) || formato.includes(palabra)) puntos += 1;
      else return -1;
    }
    return puntos;
  }

  function limpiarBusqueda(): void {
    busqueda = "";
    categoriaActiva = "";
    formatoActivo = "";
    orden = "relevancia";
    if (filtroActivo !== "todos") alCambiarFiltro("todos");
    entradaBusqueda?.focus();
  }
</script>

<section aria-labelledby="titulo-listado">
  <div class="biblioteca-cabecera">
    <div class="biblioteca-texto">
      <h2 id="titulo-listado">
        {sesion.actual
          ? "Mis tutoriales y catálogo visible"
          : "Tutoriales publicados"}
      </h2>

      <p class="introduccion-biblioteca texto-secundario">
        {#if sesion.perfil?.rol === "Creador"}
          Gestione sus borradores, agregue pasos desde «Editar borrador» y envíelos
          a revisión cuando estén listos.
        {:else if sesion.perfil?.rol === "Revisor"}
          Consulte las guías que están en revisión y las que ya fueron publicadas. Abra la
          <a href="#/revisiones">Bandeja de revisión</a> para evaluar entregas pendientes.
        {:else}
          Explore los tutoriales aprobados por la comunidad o <a href="#/acceso">inicie sesión</a>
          para gestionar contenido.
        {/if}
      </p>
    </div>

    <search aria-label="Buscar tutoriales" class="buscador-biblioteca">
      <div class="grupo-campo campo-busqueda">
        <label for="buscar-tutorial">Buscar en la biblioteca</label>
        <div class="entrada-busqueda">
          <Search size={18} />
          <input id="buscar-tutorial" type="search" placeholder="Ej. Git, ramas o diseño web"
            bind:value={busqueda} bind:this={entradaBusqueda} />
        </div>
      </div>
      <div class="grupo-campo filtro-barra">
        <label for="filtro-formato">Formato</label>
        <select id="filtro-formato" bind:value={formatoActivo}>
          <option value="">Todos los formatos</option>
          <option value="paso-a-paso">Paso a paso</option>
          <option value="video">Video</option>
          <option value="interactivo">Interactivo</option>
        </select>
      </div>
      {#if sesion.actual}
        <div class="grupo-campo filtro-barra">
          <label for="filtro-estado">Filtrar por estado</label>
          <select
            id="filtro-estado"
            name="filtro-estado"
            value={filtroActivo}
            onchange={(evento) =>
              alCambiarFiltro(evento.currentTarget.value as FiltroTutorial)}
          >
            <option value="todos">Todos</option>
            {#if sesion.perfil?.rol !== "Revisor"}
              <option value="borrador">Borrador</option>
            {/if}
            <option value="en_revision">En revisión</option>
            <option value="publicado">Publicado</option>
          </select>
        </div>
      {/if}
      <div class="grupo-campo filtro-barra">
        <label for="orden-biblioteca">Ordenar por</label>
        <select id="orden-biblioteca" bind:value={orden}>
          <option value="relevancia">Relevancia</option>
          <option value="recientes">Más recientes</option>
          <option value="titulo">Título A–Z</option>
        </select>
      </div>
      {#if hayFiltros}
        <button type="button" class="boton-secundario limpiar-biblioteca" onclick={limpiarBusqueda}><X size={15} /> Limpiar</button>
      {/if}
    </search>
  </div>

  {#if !cargando && !error && categorias.length > 1}
    <div class="biblioteca-categorias" role="group" aria-label="Filtrar por categoría">
      <button type="button" aria-pressed={!categoriaSeleccionada} onclick={() => categoriaActiva = ""}>Todas las categorías</button>
      {#each categorias as categoria (categoria)}
        <button type="button" aria-pressed={categoriaSeleccionada === categoria} onclick={() => categoriaActiva = categoria}>
          {categoria}
        </button>
      {/each}
    </div>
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
        {sesion.actual || categoriaSeleccionada || formatoActivo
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
            <th scope="col">Autor</th>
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
