<script lang="ts">
  import { onMount } from "svelte";

  import Autenticacion from "./Autenticacion.svelte";
  import BandejaRevision from "./BandejaRevision.svelte";
  import DetalleTutorial from "./DetalleTutorial.svelte";
  import EditorTutorial from "./EditorTutorial.svelte";
  import Formulario from "./Formulario.svelte";
  import Listado from "./Listado.svelte";
  import RevisionTutorial from "./RevisionTutorial.svelte";

  import { traducirErrorUsuario, traducirRespuestaHttp } from "./errores";
  import { supabase } from "./supabase";
  import {
    CLAVE_USUARIO_CACHE,
    limpiarCacheDatos,
    sesion,
  } from "./sesion.svelte";
  import type { PerfilActual } from "./sesion.svelte";

  import {
    ESTADOS_TUTORIAL,
    nombreEstado,
    puedeCambiar,
  } from "./estado";

  import { cambiarEstadoTutorial } from "./tutoriales";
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

  let ruta = $state(window.location.hash || "#/");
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

  let tutorialParaEditar = $derived(
    idTutorialEditor !== null
      ? (tutoriales.find((t) => t.id === idTutorialEditor) ?? null)
      : null
  );

  let tutorialParaRevisar = $derived(
    idTutorialRevision !== null
      ? (tutoriales.find((t) => t.id === idTutorialRevision) ?? null)
      : null
  );

  // Actualizar el título del documento en cada transición SPA (WCAG 2.4.2).
  let tituloVista = $derived.by(() => {
    if (ruta === "#/" || ruta === "") return "Mis tutoriales | TutorHub";
    if (ruta === "#/nuevo") return "Nuevo tutorial | TutorHub";
    if (ruta === "#/acceso") return "Acceso | TutorHub";
    if (ruta === "#/revisiones") return "Bandeja de revisión | TutorHub";
    if (idTutorialDetalle !== null) return "Detalle del tutorial | TutorHub";
    if (idTutorialEditor !== null) return "Editor de tutorial | TutorHub";
    if (idTutorialRevision !== null) return "Revisión del tutorial | TutorHub";
    return "Página no encontrada | TutorHub";
  });

  $effect(() => {
    document.title = tituloVista;
  });

  let usuarioActivoId = $state<string | null>(null);
  let sesionInicializada = false;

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
    cargando = true;
    error = "";
    errorPerfil = "";
    fechaCopia = null;
    sesion.perfil = null;

    try {
      if (!URL_BASE || !CLAVE_PUBLICA) {
        throw new Error(
          "Falta configurar la conexión con Supabase."
        );
      }

      const {
        data: { session: sesionGuardada },
        error: errorSesion,
      } = await supabase.auth.getSession();

      if (errorSesion) {
        throw new Error("No se pudo comprobar su sesión guardada.");
      }

      let session = sesionGuardada;

      usuarioActivoId = session?.user.id ?? null;
      sesionInicializada = true;

      if (session) {
        try {
          const {
            data: { user },
            error: errorUsuario,
          } = await supabase.auth.getUser();

          const tokenInvalido =
            Boolean(
              errorUsuario &&
                [400, 401, 403].includes(errorUsuario.status ?? 0)
            ) ||
            (!errorUsuario && !user);

          if (tokenInvalido) {
            usuarioActivoId = null;
            await supabase.auth.signOut({ scope: "local" });
            await limpiarCacheDatos();
            localStorage.setItem(CLAVE_USUARIO_CACHE, "anon");

            session = null;
            tutoriales = [];

            sesion.aviso =
              "Su sesión venció. Inicie sesión otra vez.";
          }
        } catch {
          // Sin conexión al validar el token: conservar sesión local para leer caché propia.
        }
      }

      const uidActual = session?.user.id ?? "anon";
      const uidGuardado = localStorage.getItem(CLAVE_USUARIO_CACHE);
      if (uidGuardado !== null && uidGuardado !== uidActual) {
        await limpiarCacheDatos();
      }
      localStorage.setItem(CLAVE_USUARIO_CACHE, uidActual);

      sesion.actual = session;
      sesion.cargando = false;
      usuarioActivoId = session?.user.id ?? null;

      const encabezados: Record<string, string> = {
        apikey: CLAVE_PUBLICA,
      };

      if (session) {
        encabezados.Authorization =
          `Bearer ${session.access_token}`;

        try {
          const urlPerfil =
            `${URL_BASE}/rest/v1/usuarios` +
            `?select=id,rol` +
            `&auth_user_id=eq.${session.user.id}`;

          const respuestaPerfil = await fetch(urlPerfil, {
            headers: encabezados,
          });

          if (respuestaPerfil.ok) {
            const perfiles =
              (await respuestaPerfil.json()) as PerfilActual[];

            if (perfiles.length > 0) {
              sesion.perfil = perfiles[0];
            } else {
              errorPerfil =
                "Esta cuenta no tiene un perfil de TutorHub asociado.";
            }
          } else {
            errorPerfil =
              "No se pudo comprobar el rol de la cuenta.";
          }
        } catch {
          errorPerfil =
            "No se pudo comprobar el rol de la cuenta sin conexión.";
        }
      }

      const url =
        `${URL_BASE}/rest/v1/tutoriales` +
        `?select=*,categorias(nombre)` +
        `&order=fecha_creacion.desc`;

      const respuesta = await fetch(url, {
        headers: encabezados,
      });

      if (!respuesta.ok) {
        throw new Error(
          traducirRespuestaHttp(
            respuesta.status,
            null,
            "cargar el listado de tutoriales"
          )
        );
      }

      fechaCopia = respuesta.headers.get("X-Copia-Fecha");

      tutoriales =
        (await respuesta.json()) as TutorialConCategoria[];
    } catch (err) {
      error = traducirErrorUsuario(
        err,
        "No se pudieron cargar los tutoriales en este momento."
      );
    } finally {
      cargando = false;
      sesion.cargando = false;
    }
  }

  // 3. CONTROL CENTRALIZADO DE LA SESIÓN
  onMount(() => {
    let componenteActivo = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (evento, nuevaSesion) => {
        sesion.actual = nuevaSesion;
        sesion.cargando = false;

        const nuevoUsuarioId =
          nuevaSesion?.user.id ?? null;

        if (evento === "INITIAL_SESSION") {
          if (!sesionInicializada) {
            usuarioActivoId = nuevoUsuarioId;
            sesionInicializada = true;
          }
          return;
        }

        if (
          evento !== "SIGNED_IN" &&
          evento !== "SIGNED_OUT"
        ) {
          return;
        }

        if (evento === "SIGNED_IN") {
          sesion.aviso = "";
        }

        if (!sesionInicializada) {
          usuarioActivoId = nuevoUsuarioId;
          sesionInicializada = true;
          return;
        }

        if (nuevoUsuarioId === usuarioActivoId) {
          return;
        }

        const usuarioAnteriorId = usuarioActivoId;
        usuarioActivoId = nuevoUsuarioId;

        const debeLimpiarCache =
          evento === "SIGNED_OUT" ||
          (usuarioAnteriorId !== null &&
            nuevoUsuarioId !== usuarioAnteriorId);

        setTimeout(() => {
          if (!componenteActivo) {
            return;
          }

          tutoriales = [];
          sesion.perfil = null;

          mensajeCambio = "";
          errorCambio = "";

          void (async () => {
            if (debeLimpiarCache) {
              await limpiarCacheDatos();
            }
            await cargarTutoriales();
          })();
        }, 0);
      }
    );

    filtro = leerFiltro();
    void cargarTutoriales();
    navegacionInicial = false;

    return () => {
      componenteActivo = false;
      subscription.unsubscribe();
    };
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

  // 5. COMPROBAR PASOS DEL TUTORIAL ANTES DE ENVIAR A REVISIÓN
  async function tienePasos(
    idTutorial: number
  ): Promise<boolean> {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      throw new Error(
        "Inicie sesión para enviar tutoriales a revisión."
      );
    }

    const url =
      `${URL_BASE}/rest/v1/pasos_tutorial` +
      `?select=id&tutorial_id=eq.${idTutorial}&limit=1`;

    const respuesta = await fetch(url, {
      headers: {
        apikey: CLAVE_PUBLICA,
        Authorization: `Bearer ${session.access_token}`,
      },
    });

    if (!respuesta.ok) {
      throw new Error(
        "No se pudieron comprobar los pasos del tutorial."
      );
    }

    const pasos =
      (await respuesta.json()) as { id: number }[];

    return pasos.length > 0;
  }

  // 6. CAMBIAR ESTADO EN SUPABASE (FUENTE DE VERDAD PRIMERO)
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

    try {
      if (
        tutorial.estado === "borrador" &&
        nuevo === "en_revision"
      ) {
        const tieneAlMenosUnPaso =
          await tienePasos(tutorial.id);

        if (!tieneAlMenosUnPaso) {
          errorCambio =
            "El tutorial necesita al menos un paso registrado antes " +
            "de enviarse a revisión. Use «Editar borrador» para agregarlo.";
          return;
        }
      }

      const resultado = await cambiarEstadoTutorial(
        tutorial.id,
        tutorial.estado,
        nuevo
      );

      if (resultado.codigo !== 200) {
        errorCambio = traducirRespuestaHttp(
          resultado.codigo,
          resultado.detalleError,
          "cambiar el estado del tutorial"
        );
        return;
      }

      if (resultado.filas.length !== 1) {
        await cargarTutoriales();

        errorCambio =
          "No se modificó el tutorial. Puede que no " +
          "tenga permiso o que otra persona haya " +
          "cambiado su estado. Se actualizó el listado.";

        return;
      }

      const estadoConfirmado =
        resultado.filas[0].estado;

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
      errorCambio = traducirErrorUsuario(
        err,
        "No se pudo cambiar el estado del tutorial."
      );
    } finally {
      cambiandoId = null;
    }
  }

  function saltarAlContenido(evento: MouseEvent): void {
    evento.preventDefault();
    encabezadoPrincipal?.focus();
  }
</script>

<svelte:window
  onhashchange={() => {
    ruta = window.location.hash || "#/";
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
    <a class="marca-sitio" href="#/">TutorHub</a>

    <nav aria-label="Principal" class="nav-principal">
      <ul class="lista-nav" role="list">
        <li>
          <a
            href="#/"
            aria-current={ruta === "#/" || ruta === "" || idTutorialDetalle !== null || idTutorialEditor !== null
              ? "page"
              : undefined}
          >
            Mis tutoriales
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

<main id="contenido-principal">
  <h1 id="titulo-principal" tabindex="-1" bind:this={encabezadoPrincipal}>
    TutorHub
  </h1>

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

  {#if ruta === "#/acceso"}
    <Autenticacion />

  {:else if ruta === "#/nuevo"}
    <Formulario
      onTutorialCreado={() => void cargarTutoriales()}
    />

  {:else if idTutorialEditor !== null}
    {#key idTutorialEditor}
      <EditorTutorial
        idTutorial={idTutorialEditor}
        tutorialInicial={tutorialParaEditar}
        onTutorialActualizado={() => void cargarTutoriales()}
      />
    {/key}

  {:else if ruta === "#/revisiones"}
    <BandejaRevision />

  {:else if idTutorialRevision !== null}
    {#key idTutorialRevision}
      <RevisionTutorial
        idTutorial={idTutorialRevision}
        tutorialInicial={tutorialParaRevisar}
        onRevisionRegistrada={() => void cargarTutoriales()}
      />
    {/key}

  {:else if idTutorialDetalle !== null}
    {#key idTutorialDetalle}
      <DetalleTutorial
        idTutorial={idTutorialDetalle}
        tutorialInicial={tutorialSeleccionado}
        onVolver={() => {
          window.location.hash = "#/";
        }}
      />
    {/key}

  {:else if ruta === "#/" || ruta === ""}
    {#if fechaCopia && !cargando && !error}
      <p role="status" class="mensaje-aviso">
        Mostrando una copia guardada sin conexión el {formatearFechaCopia(fechaCopia)}
      </p>
    {/if}

    <Listado
      {tutoriales}
      {filtro}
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
</main>
