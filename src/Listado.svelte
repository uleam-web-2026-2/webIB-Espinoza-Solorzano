<script lang="ts">
  import Search from "@lucide/svelte/icons/search";
  import X from "@lucide/svelte/icons/x";
  import FichaTutorial from "./FichaTutorial.svelte";
  import FilaTutorial from "./FilaTutorial.svelte";
  import { sesion } from "./sesion.svelte";

  import { ESTADOS_TUTORIAL, mostrarFormato, nombreEstado } from "./estado";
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
  let soloConPaquete = $state(false);
  let esCreador = $derived(sesion.perfil?.rol === "Creador");
  let esRevisor = $derived(sesion.perfil?.rol === "Revisor");
  let vistaGestion = $derived(esCreador || esRevisor);
  let tutorialesVisibles = $derived(
    esRevisor ? tutoriales.filter(tutorial => tutorial.estado !== "borrador") : tutoriales
  );
  let opcionesEstado = $derived<FiltroTutorial[]>(
    esRevisor ? ["todos", "en_revision", "publicado"] : ["todos", ...ESTADOS_TUTORIAL]
  );
  let totalesEstado = $derived.by(() => {
    const totales = { todos: tutorialesVisibles.length, borrador: 0, en_revision: 0, publicado: 0 };
    for (const tutorial of tutorialesVisibles) totales[tutorial.estado] += 1;
    return totales;
  });
  let categorias = $derived(
    [...new Set(tutorialesVisibles.map(tutorial => tutorial.categorias?.nombre ?? "").filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "es")),
  );
  let categoriaSeleccionada = $derived(categorias.includes(categoriaActiva) ? categoriaActiva : "");
  // El Revisor nunca puede filtrar ni mostrar borradores, aunque tenga un filtro antiguo guardado.
  let filtroActivo = $derived(
    esRevisor
      ? (filtro === "en_revision" || filtro === "publicado" ? filtro : "todos")
      : sesion.actual ? filtro : "todos"
  );
  let terminos = $derived([...new Set(palabrasDe(busqueda))]);
  let hayPaquetes = $derived(tutorialesVisibles.some(tutorial => tutorial.paquetes_practica != null));
  let hayFiltros = $derived(Boolean(busqueda || categoriaSeleccionada || formatoActivo || filtroActivo !== "todos" || orden !== "relevancia" || soloConPaquete));
  let tutorialesFiltrados = $derived.by(() => {
    const candidatos = tutorialesVisibles.filter((tutorial) =>
      (filtroActivo === "todos" || tutorial.estado === filtroActivo) &&
      (!categoriaSeleccionada || tutorial.categorias?.nombre === categoriaSeleccionada) &&
      (!formatoActivo || tutorial.formato === formatoActivo) &&
      (!soloConPaquete || tutorial.paquetes_practica != null),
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
  let filas = $derived(
    tutorialesFiltrados.map(tutorial => ({
      tutorial,
      puedeEditarBorrador: esCreador && tutorial.estado === "borrador" && tutorial.autor_id === sesion.perfil?.id,
      puedeRevisar: esRevisor && tutorial.estado === "en_revision" && tutorial.autor_id !== sesion.perfil?.id,
      transiciones: esCreador ? estadosPermitidos(tutorial) : [],
    }))
  );
  let mostrarColumnaAcciones = $derived(
    !vistaGestion || filas.some(fila => fila.puedeEditarBorrador || fila.puedeRevisar || fila.transiciones.length > 0)
  );

  function palabrasDe(texto: string): string[] {
    return texto.toLocaleLowerCase("es").normalize("NFD").replace(/\p{M}/gu, "")
      .match(/[\p{L}\p{N}]+[+#]*/gu) ?? [];
  }

  function coincidencia(tutorial: TutorialConCategoria, palabras: string[]): number {
    if (!palabras.length) return 0;
    const titulo = palabrasDe(tutorial.titulo);
    const categoria = palabrasDe(tutorial.categorias?.nombre ?? "");
    const recursos = tutorial.paquetes_practica ? "recursos descargables paquete de práctica" : "";
    const detalles = palabrasDe(`${tutorial.descripcion ?? ""} ${mostrarFormato(tutorial.formato)} ${recursos}`);
    let puntos = 0;
    for (const palabra of palabras) {
      if (titulo.includes(palabra)) puntos += 5;
      else if (titulo.some(termino => termino.startsWith(palabra))) puntos += 4;
      else if (categoria.some(termino => termino.startsWith(palabra))) puntos += 2;
      else if (detalles.some(termino => termino.startsWith(palabra))) puntos += 1;
      else return -1;
    }
    return puntos;
  }

  function limpiarBusqueda(): void {
    busqueda = "";
    categoriaActiva = "";
    formatoActivo = "";
    soloConPaquete = false;
    orden = "relevancia";
    if (filtroActivo !== "todos") alCambiarFiltro("todos");
    entradaBusqueda?.focus();
  }
</script>

<section class:listado-gestion={vistaGestion} aria-labelledby="titulo-listado">
  <div class="biblioteca-cabecera">
    <div class="biblioteca-texto">
      <h2 id="titulo-listado">
        {esRevisor ? "Tutoriales para revisar y publicados" : sesion.actual ? "Mis tutoriales y catálogo visible" : "Tutoriales publicados"}
      </h2>

      <p class="introduccion-biblioteca texto-secundario">
        {#if esCreador}
          Gestione sus borradores, agregue pasos desde «Editar borrador» y envíelos
          a revisión cuando estén listos.
        {:else if esRevisor}
          Consulte las guías que están en revisión y las que ya fueron publicadas.
        {:else}
          Explore los tutoriales aprobados por la comunidad o <a href="#/acceso">inicie sesión</a>
          para gestionar contenido.
        {/if}
      </p>
    </div>

    {#if vistaGestion && !cargando && !error}
      <div class="filtros-estado-gestion" role="group" aria-label="Filtrar tutoriales por estado">
        {#each opcionesEstado as estado (estado)}
          <button type="button" class="filtro-estado-gestion estado-{estado}"
            aria-pressed={filtroActivo === estado}
            onclick={() => alCambiarFiltro(estado)}>
            <span>{estado === "todos" ? "Todos" : nombreEstado(estado)}</span>
            <strong>{totalesEstado[estado]}</strong>
          </button>
        {/each}
      </div>
    {/if}

    <search aria-label="Buscar tutoriales" class="buscador-biblioteca">
      <div class="grupo-campo campo-busqueda">
        <div class="cabecera-busqueda-biblioteca">
          <label for="buscar-tutorial">Buscar en la biblioteca</label>
          {#if hayFiltros}
            <button type="button" class="boton-secundario limpiar-biblioteca" onclick={limpiarBusqueda}>
              <X size={16} aria-hidden="true" /> Limpiar filtros
            </button>
          {/if}
        </div>
        <div class="entrada-busqueda">
          <Search size={20} aria-hidden="true" />
          <input id="buscar-tutorial" type="search" placeholder="Ej. Git, ramas o diseño web"
            bind:value={busqueda} bind:this={entradaBusqueda} />
        </div>
      </div>
      <div class="controles-biblioteca">
        <div class="grupo-campo filtro-categoria">
          <label for="filtro-categoria">Categoría</label>
          <select id="filtro-categoria" value={categoriaSeleccionada} disabled={!categorias.length}
            onchange={(evento) => categoriaActiva = evento.currentTarget.value}>
            <option value="">Todas las categorías</option>
            {#each categorias as categoria (categoria)}
              <option value={categoria}>{categoria}</option>
            {/each}
          </select>
        </div>
        <div class="grupo-campo">
          <label for="filtro-formato">Formato</label>
          <select id="filtro-formato" bind:value={formatoActivo}>
            <option value="">Todos</option>
            <option value="paso-a-paso">Paso a paso</option>
            <option value="video">Video</option>
            <option value="interactivo">Interactivo</option>
          </select>
        </div>
        {#if sesion.actual && !vistaGestion}
          <div class="grupo-campo">
            <label for="filtro-estado">Filtrar por estado</label>
            <select
              id="filtro-estado"
              name="filtro-estado"
              value={filtroActivo}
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
        <div class="grupo-campo">
          <label for="orden-biblioteca">Ordenar por</label>
          <select id="orden-biblioteca" bind:value={orden}>
            <option value="relevancia">Relevancia</option>
            <option value="recientes">Más recientes</option>
            <option value="titulo">Título A–Z</option>
          </select>
        </div>
        {#if hayPaquetes && !cargando && !error}
          <label class="filtro-recursos">
            <input type="checkbox" bind:checked={soloConPaquete} />
            <span>Solo con recursos descargables</span>
          </label>
        {/if}
      </div>
    </search>
  </div>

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
  {:else if tutorialesVisibles.length === 0}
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
        {sesion.actual || categoriaSeleccionada || formatoActivo || soloConPaquete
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
            <th scope="col">{vistaGestion ? "Tutorial" : "Título"}</th>
            {#if !vistaGestion}<th scope="col">Autor</th>{/if}
            <th scope="col">{vistaGestion ? "Categoría y formato" : "Categoría"}</th>
            {#if !vistaGestion}<th scope="col">Formato</th>{/if}
            <th scope="col">Estado</th>
            {#if mostrarColumnaAcciones}
              <th scope="col">{vistaGestion ? "Acciones" : "Navegación"}</th>
            {/if}
          </tr>
        </thead>

        <tbody>
          {#each filas as fila (fila.tutorial.id)}
            <FilaTutorial
              tutorial={fila.tutorial}
              {vistaGestion}
              {mostrarColumnaAcciones}
              puedeEditarBorrador={fila.puedeEditarBorrador}
              puedeRevisar={fila.puedeRevisar}
              estadosPermitidos={fila.transiciones}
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
