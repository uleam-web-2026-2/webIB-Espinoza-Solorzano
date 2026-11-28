
<script lang="ts">
  import { onMount } from "svelte";

  import Autenticacion from "./Autenticacion.svelte";
  import DetalleTutorial from "./DetalleTutorial.svelte";
  import Formulario from "./Formulario.svelte";
  import Listado from "./Listado.svelte";

  import { supabase } from "./supabase";
  import { sesion } from "./sesion.svelte";
  import type { PerfilActual } from "./sesion.svelte";

  // Taller 10: máquina de estados.
  import {
    ESTADOS_TUTORIAL,
    nombreEstado,
    puedeCambiar,
  } from "./estado";

  // Taller 10: petición PATCH a Supabase.
  import { cambiarEstadoTutorial } from "./tutoriales";
  import { leerFiltro, guardarFiltro } from "./filtro";
  import type { FiltroTutorial } from "./filtro";

  import type {
    EstadoTutorial,
    TutorialConCategoria,
  } from "./tipos";

  // Datos de conexión con Supabase.
  const URL_BASE = import.meta.env.VITE_SUPABASE_URL;
  const CLAVE_PUBLICA =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;


  // 1. ESTADO DE LA APLICACIÓN


  let tutoriales = $state<TutorialConCategoria[]>([]);

  // Fase 3: filtro persistente de tutoriales.
  let filtro = $state<FiltroTutorial>("todos");

  // La URL determina qué pantalla se muestra.
  let ruta = $state(window.location.hash || "#/");

  let coincidenciaDetalle = $derived(
    /^#\/tutoriales\/(\d+)$/.exec(ruta)
  );

  let idTutorial = $derived(
    coincidenciaDetalle
      ? Number(coincidenciaDetalle[1])
      : null
  );

  let tutorialSeleccionado = $derived(
    tutoriales.find(
      (tutorial) => tutorial.id === idTutorial
    ) ?? null
  );

  // Identifica al usuario para evitar recargas
  // innecesarias al cambiar de pestaña.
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

  // Estado para las modificaciones de tutoriales.
  let cambiandoId = $state<number | null>(null);
  let mensajeCambio = $state("");
  let errorCambio = $state("");


  // 2. CARGAR TUTORIALES DESDE SUPABASE


  // Eliminar copias cacheadas de Supabase al cerrar o vencer la sesión
  // para no exponer datos privados de otro usuario.
  async function limpiarCacheDatos(): Promise<void> {
    if (!URL_BASE || !("caches" in window)) {
      return;
    }

    try {
      const nombres = await caches.keys();
      for (const nombre of nombres) {
        const cache = await caches.open(nombre);
        const peticiones = await cache.keys();
        await Promise.all(
          peticiones
            .filter((peticion) => peticion.url.startsWith(URL_BASE))
            .map((peticion) => cache.delete(peticion))
        );
      }
    } catch {
      // Si el navegador restringe Cache API, continuar sin bloquear.
    }
  }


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

      // Recuperar la sesión guardada en el navegador.
      const {
        data: { session: sesionGuardada },
        error: errorSesion,
      } = await supabase.auth.getSession();

      if (errorSesion) {
        throw errorSesion;
      }

      let session = sesionGuardada;

      usuarioActivoId = session?.user.id ?? null;
      sesionInicializada = true;

      // Comprobar que el token sea válido en Supabase.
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

          // Si el token es inválido, limpiar la sesión local.
          // Si falla la red o el servidor, conservar la sesión para consultar caché.
          if (tokenInvalido) {
            usuarioActivoId = null;
            await supabase.auth.signOut({ scope: "local" });
            await limpiarCacheDatos();

            session = null;
            tutoriales = [];

            // Avisar y continuar con el listado público.
            sesion.aviso =
              "Su sesión venció. Inicie sesión otra vez.";
          }
        } catch {
          // Sin conexión al validar el token: continuar con la sesión local.
        }
      }

      sesion.actual = session;
      sesion.cargando = false;

      // Guardar el identificador de la sesión.
      usuarioActivoId = session?.user.id ?? null;

      const encabezados: Record<string, string> = {
        apikey: CLAVE_PUBLICA,
      };

      // Si existe sesión, enviar el token.
      if (session) {
        encabezados.Authorization =
          `Bearer ${session.access_token}`;

        try {
          // Consultar el perfil y rol del usuario.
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

      // Consultar tutoriales y sus categorías.
      const url =
        `${URL_BASE}/rest/v1/tutoriales` +
        `?select=*,categorias(nombre)` +
        `&order=fecha_creacion.desc`;

      const respuesta = await fetch(url, {
        headers: encabezados,
      });

      if (!respuesta.ok) {
        throw new Error(
          `Supabase respondió con error ${respuesta.status}`
        );
      }
      
      fechaCopia = respuesta.headers.get("X-Copia-Fecha");

      tutoriales =
        (await respuesta.json()) as TutorialConCategoria[];

    } catch (err) {
      error =
        err instanceof Error
          ? err.message
          : "No se pudieron cargar los tutoriales.";
    } finally {
      cargando = false;
      sesion.cargando = false;
    }
  }


  // 3. CONTROL DE LA SESIÓN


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

        // Registrar la sesión inicial recuperada sin recargar ni limpiar caché.
        if (evento === "INITIAL_SESSION") {
          if (!sesionInicializada) {
            usuarioActivoId = nuevoUsuarioId;
            sesionInicializada = true;
          }
          return;
        }

        // Solo atender cambios de inicio o cierre.
        if (
          evento !== "SIGNED_IN" &&
          evento !== "SIGNED_OUT"
        ) {
          return;
        }

        // Al iniciar sesión otra vez, quitar el aviso.
        if (evento === "SIGNED_IN") {
          sesion.aviso = "";
        }

        // Si la sesión inicial aún no se había registrado, tomar este usuario
        // sin duplicar la carga inicial ni borrar la caché.
        if (!sesionInicializada) {
          usuarioActivoId = nuevoUsuarioId;
          sesionInicializada = true;
          return;
        }

        // Si sigue siendo el mismo usuario,
        // no reconstruir el listado ni limpiar caché.
        if (nuevoUsuarioId === usuarioActivoId) {
          return;
        }

        const usuarioAnteriorId = usuarioActivoId;
        usuarioActivoId = nuevoUsuarioId;

        const debeLimpiarCache =
          evento === "SIGNED_OUT" ||
          (usuarioAnteriorId !== null &&
            nuevoUsuarioId !== usuarioAnteriorId);

        // Recargar únicamente cuando cambie
        // realmente el usuario autenticado.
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

    // Recuperar el filtro guardado.
    filtro = leerFiltro();

    // Carga inicial de la aplicación.
    void cargarTutoriales();

    // Limpiar la suscripción al desmontar.
    return () => {
      componenteActivo = false;
      subscription.unsubscribe();
    };
  });

  // 5. TRANSICIONES PERMITIDAS POR ROL

  function estadosPermitidos(
    tutorial: TutorialConCategoria
  ): EstadoTutorial[] {
    const perfil = sesion.perfil;

    if (!perfil) {
      return [];
    }

    // El Creador solo puede modificar
    // sus propios tutoriales.
    if (
      perfil.rol === "Creador" &&
      perfil.id !== tutorial.autor_id
    ) {
      return [];
    }

    // Consultar la máquina de estados.
    return ESTADOS_TUTORIAL.filter((nuevo) =>
      puedeCambiar(
        tutorial.estado,
        nuevo,
        perfil.rol
      )
    );
  }


  // 6. COMPROBAR PASOS DEL TUTORIAL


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


  // 7. CAMBIAR ESTADO EN SUPABASE


  async function cambiarEstado(
    tutorial: TutorialConCategoria,
    nuevo: EstadoTutorial
  ): Promise<void> {

    // Evitar modificaciones simultáneas
    // desde esta pantalla.
    if (cambiandoId !== null) {
      return;
    }

    mensajeCambio = "";
    errorCambio = "";

    // Comprobar que la transición esté permitida.
    if (!estadosPermitidos(tutorial).includes(nuevo)) {
      errorCambio =
        "Su cuenta no puede realizar este cambio de estado.";
      return;
    }

    cambiandoId = tutorial.id;

    try {
      // Regla del Hito 1:
      // un tutorial debe tener al menos un paso
      // antes de enviarse a revisión.
      if (
        tutorial.estado === "borrador" &&
        nuevo === "en_revision"
      ) {
        const tieneAlMenosUnPaso =
          await tienePasos(tutorial.id);

        if (!tieneAlMenosUnPaso) {
          errorCambio =
            "El tutorial necesita al menos un paso antes " +
            "de enviarse a revisión.";
          return;
        }
      }

      // Primero modificar la fuente de verdad:
      // Supabase.
      const resultado = await cambiarEstadoTutorial(
        tutorial.id,
        tutorial.estado,
        nuevo
      );

      // Comprobar la respuesta HTTP.
      if (resultado.codigo !== 200) {
        errorCambio =
          "Supabase no permitió cambiar el tutorial " +
          `(HTTP ${resultado.codigo}). ` +
          (resultado.detalleError ?? "");

        return;
      }

      // HTTP 200 con [] no significa éxito.
      if (resultado.filas.length !== 1) {

        // Actualizar el listado desde la base.
        await cargarTutoriales();

        errorCambio =
          "No se modificó el tutorial. Puede que no " +
          "tenga permiso o que otra persona haya " +
          "cambiado su estado. Se actualizó el listado.";

        return;
      }

      // Supabase confirmó una fila modificada.
      const estadoConfirmado =
        resultado.filas[0].estado;

      // Ahora sí actualizar la copia en memoria.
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
      errorCambio =
        err instanceof Error
          ? err.message
          : "No se pudo cambiar el estado del tutorial.";
    } finally {
      cambiandoId = null;
    }
  }
</script>

<svelte:window
  onhashchange={() => {
    ruta = window.location.hash || "#/";
  }}
/>

<header>
  <p>TutorHub</p>

  <nav aria-label="Principal">
    <a href="#/">Tutoriales</a>
    <a href="#/acceso">Acceso</a>
    <a href="#/nuevo">Nuevo tutorial</a>
  </nav>
</header>

<main>
  <h1>TutorHub</h1>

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

  {:else if idTutorial !== null}

    {#if cargando}
      <p role="status">Cargando tutorial...</p>

    {:else if error}
      <p role="alert" class="mensaje-error">
        No se pudo cargar el tutorial: {error}
      </p>

      <button
        type="button"
        onclick={() => void cargarTutoriales()}
      >
        Reintentar
      </button>

      <a href="#/">Volver al listado</a>

    {:else if tutorialSeleccionado}
      {#key tutorialSeleccionado.id}
        <DetalleTutorial
          tutorial={tutorialSeleccionado}
          onVolver={() => {
            window.location.hash = "#/";
          }}
        />
      {/key}

    {:else}
      <p role="status">
        El tutorial no está disponible o no tiene permiso
        para verlo.
      </p>

      <a href="#/">Volver al listado</a>
    {/if}

  {:else if ruta === "#/"}
    {#if fechaCopia && !cargando && !error}
      <p role="status">
        Mostrando una copia guardada sin conexión el {formatearFechaCopia(fechaCopia)}.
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

    <h2>Página no encontrada</h2>
    <a href="#/">Volver al listado</a>

  {/if}
</main>
