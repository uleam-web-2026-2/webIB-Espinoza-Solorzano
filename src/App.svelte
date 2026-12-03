<script lang="ts">
  import { onMount } from "svelte";

  import Autenticacion from "./Autenticacion.svelte";
  import BandejaRevision from "./BandejaRevision.svelte";
  import DetalleTutorial from "./DetalleTutorial.svelte";
  import EditorTutorial from "./EditorTutorial.svelte";
  import Formulario from "./Formulario.svelte";
  import FichaTutorial from "./FichaTutorial.svelte";
  import Listado from "./Listado.svelte";
  import Privacidad from "./Privacidad.svelte";
  import Registro from "./Registro.svelte";
  import RevisionTutorial from "./RevisionTutorial.svelte";

  import { traducirErrorUsuario, traducirRespuestaHttp } from "./errores";
  import {
    recibirCupon,
    registrarLlegadaEmbudo,
    type Cupon,
  } from "./cupon";
  import { supabase } from "./supabase";
  import {
    prepararAlmacenDeSesion,
    sesion,
  } from "./sesion.svelte";
  import type { PerfilActual } from "./sesion.svelte";

  import {
    ESTADOS_TUTORIAL,
    nombreEstado,
    puedeCambiar,
  } from "./estado";

  import { enviarTutorialRevision } from "./tutoriales";
  import { leerCatalogoPublico } from "./catalogoPublico";
  import { leerFiltro, guardarFiltro } from "./filtro";
  import type { FiltroTutorial } from "./filtro";

  import type {
    EstadoTutorial,
    TutorialConCategoria,
  } from "./tipos";

  const URL_BASE = import.meta.env.VITE_SUPABASE_URL;
  const CLAVE_PUBLICA =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  // 1. ESTADO DE LA APLICACIÓN Y ENRUTADOR POR HASH
  let tutoriales = $state<TutorialConCategoria[]>([]);
  let filtro = $state<FiltroTutorial>("todos");
  let busquedaBiblioteca = $state("");

  const retornoRegistro = new URL(window.location.href).searchParams.get("confirmacion") === "registro";
  let ruta = $state(retornoRegistro ? "#/acceso" : window.location.hash || "#/inicio");
  let cupon = $state<Cupon | null>(recibirCupon());
  let errorConfirmacionRegistro = $state(false);
  let encabezadoPrincipal = $state<HTMLHeadingElement | null>(null);
  let navegacionInicial = true;

  let coincidenciaDetalle = $derived(
    /^#\/tutoriales\/(\d+)$/.exec(ruta)
  );

  let coincidenciaEditor = $derived(
    /^#\/tutoriales\/(\d+)\/editar$/.exec(ruta)
  );

  let coincidenciaRevision = $derived(
    /^#\/revisiones\/(\d+)$/.exec(ruta)
  );

  let idTutorialDetalle = $derived(
    coincidenciaDetalle ? Number(coincidenciaDetalle[1]) : null
  );

  let idTutorialEditor = $derived(
    coincidenciaEditor ? Number(coincidenciaEditor[1]) : null
  );

  let idTutorialRevision = $derived(
    coincidenciaRevision ? Number(coincidenciaRevision[1]) : null
  );

  let tutorialSeleccionado = $derived(
    idTutorialDetalle !== null
      ? (tutoriales.find((t) => t.id === idTutorialDetalle) ?? null)
      : null
  );

  // Actualizar el título del documento en cada transición SPA (WCAG 2.4.2).
  let tituloVista = $derived.by(() => {
    if (ruta === "#/inicio") return "Inicio | TutorHub";
    if (ruta === "#/" || ruta === "") return "Biblioteca | TutorHub";
    if (ruta === "#/nuevo") return "Nuevo tutorial | TutorHub";
    if (ruta === "#/acceso") return "Acceso | TutorHub";
    if (ruta === "#/registro") return "Crear cuenta | TutorHub";
    if (ruta === "#/privacidad") return "Aviso de privacidad | TutorHub";
    if (ruta === "#/revisiones") return "Bandeja de revisión | TutorHub";
    if (idTutorialDetalle !== null) return "Detalle del tutorial | TutorHub";
    if (idTutorialEditor !== null) return "Editor de tutorial | TutorHub";
    if (idTutorialRevision !== null) return "Revisión del tutorial | TutorHub";
    return "Página no encontrada | TutorHub";
  });

  let tituloPrincipal = $derived.by(() => {
    if (ruta === "#/inicio") return "Aprende, crea y comparte tutoriales";
    if (ruta === "#/acceso") return "Acceso a TutorHub";
    return tituloVista.split(" | ")[0];
  });

  $effect(() => {
    document.title = tituloVista;
  });

  let propietario: string | null | undefined;
  let generacion = 0;
  let identidad = $state(0);

  let cargando = $state(true);
  let error = $state("");
  let errorPerfil = $state("");

  let fechaCopia = $state<string | null>(null);

  function formatearFechaCopia(iso: string): string {
    const fecha = new Date(iso);
    if (Number.isNaN(fecha.getTime())) {
      return iso;
    }
    return fecha.toLocaleString("es-EC", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  }

  let cambiandoId = $state<number | null>(null);
  let mensajeCambio = $state("");
  let errorCambio = $state("");

  // 2. CARGA DE TUTORIALES DESDE SUPABASE Y AISLAMIENTO DE CACHÉ POR CUENTA
  async function cargarTutoriales(): Promise<void> {
    const carga = ++generacion;
    const session = sesion.actual;
    cargando = true;
    error = "";
    errorPerfil = "";
    fechaCopia = null;
    try {
      if (session) {
        const encabezados = { apikey: CLAVE_PUBLICA, Authorization: `Bearer ${session.access_token}` };
        let perfil: PerfilActual | null = null;
        try {
          const r = await fetch(`${URL_BASE}/rest/v1/usuarios?select=id,rol&auth_user_id=eq.${session.user.id}`,
            { headers: encabezados, cache: "no-store" });
          if (carga !== generacion) return;
          if (!r.ok) throw new Error(traducirRespuestaHttp(r.status, null, "comprobar el rol de la cuenta"));
          perfil = ((await r.json()) as PerfilActual[])[0] ?? null;
          if (carga !== generacion) return;
          if (!perfil) errorPerfil = "Esta cuenta no tiene un perfil de TutorHub asociado.";
        } catch (err) {
          if (carga !== generacion) return;
          errorPerfil = traducirErrorUsuario(err, "No se pudo comprobar el rol de la cuenta.");
        }
        sesion.perfil = perfil;
        if (perfil && cupon) {
          await registrarLlegadaEmbudo(
            URL_BASE,
            CLAVE_PUBLICA,
            session.access_token,
            perfil.id,
            cupon
          );
          if (carga !== generacion) return;
        }
        let r;
        try {
          r = await fetch(`${URL_BASE}/rest/v1/tutoriales?select=*,categorias(nombre)&order=fecha_creacion.desc`,
            { headers: encabezados, cache: "no-store" });
        } catch (err) {
          if (!(err instanceof TypeError)) throw err;
          // Solo una caída de red habilita el catálogo anónimo. Un rechazo HTTP se muestra.
        }
        if (carga !== generacion) return;
        if (r) {
          if (!r.ok) {
            if (r.status === 401) {
              sesion.aviso = "Su sesión venció. Inicie sesión otra vez.";
              const { data } = await supabase.auth.getSession();
              if (carga === generacion && data.session?.access_token === session.access_token) {
                await supabase.auth.signOut({ scope: "local" });
              }
            }
            throw new Error(traducirRespuestaHttp(r.status, null, "cargar el listado de tutoriales"));
          }
          const filas = await r.json() as TutorialConCategoria[];
          if (carga !== generacion) return;
          tutoriales = filas;
          // Calentar solo la consulta anónima, incluso si la persona visitó el sitio con sesión.
          void leerCatalogoPublico().catch(() => {});
          return;
        }
      }
      const copia = await leerCatalogoPublico();
      if (carga !== generacion) return;
      tutoriales = copia.filas;
      fechaCopia = copia.fecha;
    } catch (err) {
      if (carga !== generacion) return;
      error = traducirErrorUsuario(err, "No se pudieron cargar los tutoriales.");
    } finally {
      if (carga === generacion) {
        cargando = false;
        sesion.cargando = false;
      }
    }
  }

  onMount(() => {
    filtro = leerFiltro();
    if (retornoRegistro) {
      void supabase.auth.initialize().then(({ error }) => {
        errorConfirmacionRegistro = Boolean(error);
        const acceso = new URL(window.location.pathname, window.location.origin);
        acceso.hash = "/acceso";
        window.history.replaceState(window.history.state, "", acceso);
        ruta = acceso.hash;
      });
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((evento, actual) => {
      const uid = actual?.user.id ?? null;
      sesion.actual = actual;
      if (uid === propietario && evento !== "TOKEN_REFRESHED") return;
      if (uid !== propietario) {
        propietario = uid;
        ++identidad;
        prepararAlmacenDeSesion(uid);
        tutoriales = [];
        sesion.perfil = null;
        sesion.cargando = true;
        if (uid) sesion.aviso = "";
        mensajeCambio = ""; errorCambio = ""; cambiandoId = null;
      }
      // Salir primero del callback del SDK, que mantiene el bloqueo de Auth.
      const pendiente = ++generacion;
      setTimeout(() => { if (pendiente === generacion) void cargarTutoriales(); }, 0);
    });
    navegacionInicial = false;
    return () => { ++generacion; subscription.unsubscribe(); };
  });

  // 4. TRANSICIONES RÁPIDAS DESDE EL LISTADO (EXCLUSIVAS DEL CREADOR AUTOR)
  // El rol Revisor nunca cambia estados por PATCH directo: debe usar Revisión del tutorial
  // para registrar atómicamente el dictamen y las observaciones mediante RPC.
  function estadosPermitidos(
    tutorial: TutorialConCategoria
  ): EstadoTutorial[] {
    const perfil = sesion.perfil;

    if (!perfil || perfil.rol !== "Creador") {
      return [];
    }

    if (perfil.id !== tutorial.autor_id) {
      return [];
    }

    return ESTADOS_TUTORIAL.filter((nuevo) =>
      puedeCambiar(
        tutorial.estado,
        nuevo,
        perfil.rol
      )
    );
  }

  async function cambiarEstado(
    tutorial: TutorialConCategoria,
    nuevo: EstadoTutorial
  ): Promise<void> {
    if (cambiandoId !== null) {
      return;
    }

    mensajeCambio = "";
    errorCambio = "";

    if (!estadosPermitidos(tutorial).includes(nuevo)) {
      errorCambio =
        "Su cuenta no puede realizar este cambio de estado.";
      return;
    }

    cambiandoId = tutorial.id;

    const cuenta = identidad;
    try {
      const confirmado = await enviarTutorialRevision(tutorial.id);
      if (cuenta !== identidad) return;
      const estadoConfirmado = confirmado.estado;
      tutoriales = tutoriales.map((item) =>
        item.id === tutorial.id
          ? {
              ...item,
              estado: estadoConfirmado,
            }
          : item
      );

      mensajeCambio =
        `El tutorial «${tutorial.titulo}» pasó a ` +
        `«${nombreEstado(estadoConfirmado)}».`;
    } catch (err) {
      if (cuenta !== identidad) return;
      errorCambio = traducirErrorUsuario(
        err,
        "No se pudo cambiar el estado del tutorial."
      );
    } finally {
      if (cuenta === identidad) cambiandoId = null;
    }
  }

  function saltarAlContenido(evento: MouseEvent): void {
    evento.preventDefault();
    encabezadoPrincipal?.focus();
  }
</script>

<svelte:window
  onpageshow={(evento) => { if (evento.persisted) window.location.reload(); }}
  onhashchange={() => {
    ruta = window.location.hash || "#/inicio";
    if (!navegacionInicial) {
      setTimeout(() => encabezadoPrincipal?.focus(), 0);
    }
  }}
/>

<header class="cabecera-sitio">
  <a
    href="#titulo-principal"
    class="enlace-saltar visually-hidden"
    onclick={saltarAlContenido}
  >
    Saltar al contenido principal
  </a>

  <div class="cabecera-interior">
    <a class="marca-sitio" href="#/inicio">TutorHub</a>

    <nav aria-label="Principal" class="nav-principal">
      <ul class="lista-nav" role="list">
        <li><a href="#/inicio" aria-current={ruta === "#/inicio" ? "page" : undefined}>Inicio</a></li>
        <li>
          <a
            href="#/"
            aria-current={ruta === "#/" || ruta === "" || idTutorialDetalle !== null || idTutorialEditor !== null
              ? "page"
              : undefined}
          >
            Biblioteca
          </a>
        </li>
        <li>
          <a
            href="#/nuevo"
            aria-current={ruta === "#/nuevo" ? "page" : undefined}
          >
            Nuevo tutorial
          </a>
        </li>
        <li>
          <a
            href="#/revisiones"
            aria-current={ruta === "#/revisiones" || idTutorialRevision !== null
              ? "page"
              : undefined}
          >
            Bandeja de revisión
          </a>
        </li>
        <li>
          <a
            href="#/acceso"
            aria-current={ruta === "#/acceso" ? "page" : undefined}
          >
            {sesion.actual
              ? `Acceso (${sesion.perfil?.rol ?? "Sesión"})`
              : "Acceso"}
          </a>
        </li>
      </ul>
    </nav>
  </div>
</header>

<main id="contenido-principal" class:portada={ruta === "#/inicio"} class:pagina-acceso={ruta === "#/acceso" || ruta === "#/registro"} class:pagina-lectura={idTutorialDetalle !== null || idTutorialRevision !== null} class:pagina-creacion={ruta === "#/nuevo" || idTutorialEditor !== null}>
  <h1 id="titulo-principal" tabindex="-1" bind:this={encabezadoPrincipal}>
    {tituloPrincipal}
  </h1>

  {#if cupon?.codigo === "BIENVENIDA10"}
    <p class="aviso-cupon" data-cupon={cupon.codigo}>
      Llegó por nuestra publicación: tiene el cupón
      <strong>{cupon.codigo}</strong>, 10 % menos en su primer pago.
    </p>
  {/if}

  {#if sesion.aviso}
    <p role="alert" class="mensaje-error">
      {sesion.aviso}
    </p>
  {/if}

  {#if sesion.perfil === null && errorPerfil}
    <p role="alert" class="mensaje-error">
      {errorPerfil}
    </p>
  {/if}

  {#key identidad}
  {#if ruta === "#/privacidad"}
    <Privacidad />
  {:else if sesion.cargando}
    <p role="status">Comprobando la sesión de TutorHub...</p>
  {:else if ruta === "#/inicio"}
    <div class="intro-acciones">
      <p>Encuentra una guía paso a paso o comparte lo que sabes creando tu propio tutorial.</p>
      <a class="enlace-boton" href="#/">Explorar biblioteca</a>
      <a href={sesion.actual ? "#/nuevo" : "#/acceso"}>Crear un tutorial</a>
    </div>
    <section aria-labelledby="recientes">
      <h2 id="recientes">Tutoriales publicados recientemente</h2>
      {#if cargando}<p role="status">Cargando tutoriales…</p>
      {:else if error}<p role="alert">{error}</p><button onclick={() => void cargarTutoriales()}>Reintentar carga</button>
      {:else}
        {#if fechaCopia}<p role="status">Copia guardada el {formatearFechaCopia(fechaCopia)}</p>{/if}
        <div class="fichas">{#each tutoriales.filter(t => t.estado === "publicado").slice(0, 3) as tutorial (tutorial.id)}
          <FichaTutorial {tutorial} />
        {:else}<p>Todavía no hay tutoriales publicados.</p>{/each}</div>
      {/if}
    </section>
  {:else if ruta === "#/acceso"}
    {#if errorConfirmacionRegistro}
      <p role="alert" class="mensaje-error">
        El enlace de confirmación no pudo validarse. Si ya confirmaste tu correo, inicia sesión.
      </p>
    {/if}
    <Autenticacion />

  {:else if ruta === "#/registro"}
    <Registro />

  {:else if ruta === "#/nuevo"}
    <Formulario
      onTutorialCreado={() => void cargarTutoriales()}
    />

  {:else if idTutorialEditor !== null}
    {#key idTutorialEditor}
      <EditorTutorial
        idTutorial={idTutorialEditor}
        onTutorialActualizado={() => void cargarTutoriales()}
      />
    {/key}

  {:else if ruta === "#/revisiones"}
    <BandejaRevision />

  {:else if idTutorialRevision !== null}
    {#key idTutorialRevision}
      <RevisionTutorial
        idTutorial={idTutorialRevision}
        onRevisionRegistrada={() => void cargarTutoriales()}
      />
    {/key}

  {:else if idTutorialDetalle !== null}
    {#key idTutorialDetalle}
      <DetalleTutorial
        idTutorial={idTutorialDetalle}
        tutorialInicial={tutorialSeleccionado}
        cupon={cupon?.codigo ?? ""}
        llegada={cupon?.fechaLlegada ?? null}
        onCuponGastado={() => {
          cupon = null;
        }}
        onVolver={() => {
          window.location.hash = "#/";
        }}
      />
    {/key}

  {:else if ruta === "#/" || ruta === ""}
    {#if fechaCopia && !cargando && !error}
      <p role="status" class="mensaje-aviso">
        Mostrando solo el catálogo público. Copia guardada el {formatearFechaCopia(fechaCopia)}
      </p>
    {/if}

    <Listado
      {tutoriales}
      {filtro}
      bind:busqueda={busquedaBiblioteca}
      {cargando}
      {error}
      {cambiandoId}
      {mensajeCambio}
      {errorCambio}
      alCambiarFiltro={(seleccionado) => {
        filtro = seleccionado;
        guardarFiltro(seleccionado);
      }}
      alReintentar={cargarTutoriales}
      {estadosPermitidos}
      alCambiarEstado={cambiarEstado}
    />

  {:else}
    <section aria-labelledby="titulo-404" class="bloque-estado">
      <h2 id="titulo-404">Página no encontrada</h2>
      <p>La dirección solicitada no corresponde a ninguna vista de TutorHub.</p>
      <p><a href="#/">Volver a Mis tutoriales</a></p>
    </section>
  {/if}
  {/key}
</main>

<footer class="pie-sitio">
  <a href="#/privacidad">Aviso de privacidad</a>
</footer>
