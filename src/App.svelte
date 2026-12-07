
<script lang="ts">
  import { onMount, tick } from "svelte";
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
  import CodeXml from '@lucide/svelte/icons/code-xml';
  import BriefcaseBusiness from '@lucide/svelte/icons/briefcase-business';
  import Camera from '@lucide/svelte/icons/camera';
  import ChefHat from '@lucide/svelte/icons/chef-hat';
  import CircleEllipsis from '@lucide/svelte/icons/circle-ellipsis';
  import Cpu from '@lucide/svelte/icons/cpu';
  import Database from '@lucide/svelte/icons/database';
  import FolderOpen from '@lucide/svelte/icons/folder-open';
  import GraduationCap from '@lucide/svelte/icons/graduation-cap';
  import House from '@lucide/svelte/icons/house';
  import Languages from '@lucide/svelte/icons/languages';
  import LibraryBig from '@lucide/svelte/icons/library-big';
  import LogOut from '@lucide/svelte/icons/log-out';
  import Menu from '@lucide/svelte/icons/menu';
  import Megaphone from '@lucide/svelte/icons/megaphone';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Palette from '@lucide/svelte/icons/palette';
  import Plus from '@lucide/svelte/icons/plus';
  import Search from '@lucide/svelte/icons/search';
  import Scissors from '@lucide/svelte/icons/scissors';
  import ShieldCheck from '@lucide/svelte/icons/shield-check';
  import Table2 from '@lucide/svelte/icons/table-2';
  import UserRound from '@lucide/svelte/icons/user-round';
  import X from '@lucide/svelte/icons/x';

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
    mostrarFormato,
    nombreEstado,
    puedeCambiar,
  } from "./estado";

  import { enviarTutorialRevision } from "./tutoriales";
  import { leerCatalogoPublico } from "./catalogoPublico";
  import { leerFiltro, guardarFiltro } from "./filtro";
  import type { FiltroTutorial, OrdenBiblioteca } from "./filtro";

  import type {
    EstadoTutorial,
    TutorialConCategoria,
  } from "./tipos";

  const URL_BASE = import.meta.env.VITE_SUPABASE_URL;
  const CLAVE_PUBLICA =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  // 1. ESTADO DE LA APLICACIÓN Y ENRUTADOR POR HASH
  let tutoriales = $state<TutorialConCategoria[]>([]);
  // La aprobación actualiza la fecha del tutorial. Las publicaciones antiguas pueden no tenerla.
  let publicados = $derived(
    tutoriales
      .filter(tutorial => tutorial.estado === "publicado")
      .sort((a, b) =>
        Date.parse(b.fecha_actualizacion ?? b.fecha_creacion)
        - Date.parse(a.fecha_actualizacion ?? a.fecha_creacion)
        || b.id - a.id
      )
  );
  let destacado = $derived(publicados[0]);
  let publicacionesRecientes = $derived(publicados.slice(1));
  let categoriaReciente = $state("");
  let categoriasRecientes = $derived(
    [...new Set(publicacionesRecientes.flatMap(tutorial =>
      tutorial.categorias?.nombre ? [tutorial.categorias.nombre] : []
    ))].sort((a, b) => a.localeCompare(b, "es"))
  );
  let categoriaRecienteActiva = $derived(categoriasRecientes.includes(categoriaReciente) ? categoriaReciente : "");
  let recientes = $derived(
    publicacionesRecientes
      .filter(tutorial => !categoriaRecienteActiva || tutorial.categorias?.nombre === categoriaRecienteActiva)
      .slice(0, 4)
  );
  const iconosTema = new Map([
    ["programación", CodeXml],
    ["bases de datos", Database],
    ["arte y manualidades", Scissors],
    ["ciencia y electrónica", Cpu],
    ["cocina y gastronomía", ChefHat],
    ["diseño y creatividad", Palette],
    ["educación y aprendizaje", GraduationCap],
    ["fotografía y video", Camera],
    ["hogar y mantenimiento", House],
    ["idiomas y comunicación", Languages],
    ["marketing y redes sociales", Megaphone],
    ["negocios y emprendimiento", BriefcaseBusiness],
    ["ofimática y productividad", Table2],
    ["otros", CircleEllipsis],
    ["tecnología y herramientas digitales", Monitor],
  ]);
  let temasInicio = $derived.by(() => {
    const temas = new Map<string, number>();
    for (const tutorial of publicados) {
      const nombre = tutorial.categorias?.nombre;
      if (nombre) temas.set(nombre, (temas.get(nombre) ?? 0) + 1);
    }
    return [...temas].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es")).slice(0, 4);
  });

  let filtro = $state<FiltroTutorial>("todos");
  let busquedaBiblioteca = $state("");
  let categoriaBiblioteca = $state("");
  let formatoBiblioteca = $state<TutorialConCategoria["formato"] | "">("");
  let ordenBiblioteca = $state<OrdenBiblioteca>("relevancia");
  let busquedaCabecera = $state("");

  const vistaCompacta = window.matchMedia("(max-width: 61rem)");
  let menuCompacto = $state(vistaCompacta.matches);
  let menuEscritorio = $state(true);
  let menuMovil = $state(false);
  let menuVisible = $derived(menuCompacto ? menuMovil : menuEscritorio);

  let cuentaAbierta = $state(false);
  let cerrandoSesion = $state(false);
  let errorCierre = $state("");
  let controlCuenta = $state<HTMLElement>();
  let botonCuenta = $state<HTMLButtonElement>();
  let enlaceAcceso = $state<HTMLAnchorElement>();

  let correoCuenta = $derived(sesion.actual?.user.email ?? "");
  let nombreCuenta = $derived.by(() => {
    const nombre = sesion.actual?.user.user_metadata.nombre;
    return typeof nombre === "string" ? nombre.trim() : "";
  });

  let inicialesCuenta = $derived(
    (nombreCuenta ? nombreCuenta.split(/\s+/).slice(0, 2).map(palabra => Array.from(palabra)[0]).join("")
      : Array.from(correoCuenta).slice(0, 2).join("")).toLocaleUpperCase("es")
  );

  const retornoRegistro = new URL(window.location.href).searchParams.get("confirmacion") === "registro";
  const parametrosRetorno = new URLSearchParams(window.location.hash.slice(1));
  const retornoConCredencial = (parametrosRetorno.get("type") === "signup" && parametrosRetorno.has("access_token"))
    || new URLSearchParams(window.location.search).has("code");
  let registroConfirmado = $state(false);
  let validandoConfirmacion = $state(retornoRegistro && retornoConCredencial);
  let ruta = $state(retornoRegistro ? "#/acceso" : window.location.hash || "#/inicio");
  let enBiblioteca = $derived(ruta === "#/" || ruta === "");

  const nombresRutas = new Map([
    ["#/inicio", "Inicio"], ["#/", "Biblioteca"], ["#/nuevo", "Nuevo tutorial"],
    ["#/acceso", "Acceso"], ["#/registro", "Crear cuenta"],
    ["#/privacidad", "Aviso de privacidad"], ["#/revisiones", "Bandeja de revisión"],
  ]);

  const RUTA_DETALLE = /^#\/tutoriales\/(\d+)$/;
  const RUTA_EDITOR = /^#\/tutoriales\/(\d+)\/editar$/;
  const RUTA_REVISION = /^#\/revisiones\/(\d+)$/;

  let anterior = $state<string | null>(null);

  let destinoRegreso = $derived(anterior ?? (ruta === "#/registro" ? "#/acceso"
    : ruta === "#/" ? "#/inicio"
    : RUTA_REVISION.test(ruta) ? "#/revisiones" : "#/"));

  let cupon = $state<Cupon | null>(recibirCupon());
  let errorConfirmacionRegistro = $state(false);
  let avisoConfirmacionRegistro = $state<HTMLDivElement>();
  let encabezadoPrincipal = $state<HTMLHeadingElement | null>(null);
  let navegacionInicial = true;

  let coincidenciaDetalle = $derived(
    RUTA_DETALLE.exec(ruta)
  );

  let coincidenciaEditor = $derived(
    RUTA_EDITOR.exec(ruta)
  );

  let coincidenciaRevision = $derived(
    RUTA_REVISION.exec(ruta)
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
  let tituloVista = $derived(`${nombreRuta(ruta) ?? "Página no encontrada"} | TutorHub`);

  function nombreRuta(destino: string): string | undefined {
    if (RUTA_DETALLE.test(destino)) return "Detalle del tutorial";
    if (RUTA_EDITOR.test(destino)) return "Editor de tutorial";
    if (RUTA_REVISION.test(destino)) return "Revisión del tutorial";
    return nombresRutas.get(destino);
  }

  function registrarEntrada(destino: string, origen: string | null): boolean {
    const entrada = window.history.state?.tutorHubEntrada;

    if (entrada?.ruta === destino) {
      const previa = entrada.anterior;
      anterior = typeof previa === "string" && previa !== destino && nombreRuta(previa) ? previa : null;
      return true;
    }

    anterior = origen && origen !== destino && nombreRuta(origen) ? origen : null;

    window.history.replaceState({
      ...window.history.state,
      tutorHubEntrada: { ruta: destino, anterior },
    }, "");

    return false;
  }

  function volver(evento: MouseEvent): void {
    if (!anterior || evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
    evento.preventDefault();
    window.history.back();
  }

  let tituloPrincipal = $derived.by(() => {
    if (ruta === "#/acceso") return "Acceso a TutorHub";
    return tituloVista.split(" | ")[0];
  });

  $effect(() => {
    document.title = tituloVista;
  });

  $effect(() => {
    if (ruta !== "#/acceso" || !sesion.actual || sesion.cargando || validandoConfirmacion) return;

    window.history.replaceState(window.history.state, "", "#/");
    registrarEntrada("#/", anterior);
    ruta = "#/";

    void tick().then(() => encabezadoPrincipal?.focus());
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
        const encabezados = {
          apikey: CLAVE_PUBLICA,
          Authorization: `Bearer ${session.access_token}`,
        };

        let perfil: PerfilActual | null = null;
        let perfilSinConexion = false;

        // Primero se consulta el perfil del usuario autenticado.
        try {
          const respuestaPerfil = await fetch(
            `${URL_BASE}/rest/v1/usuarios?select=id,rol&auth_user_id=eq.${session.user.id}`,
            {
              headers: encabezados,
              cache: "no-store",
            }
          ).catch((err: unknown) => {
            perfilSinConexion = true;
            throw err;
          });

          if (carga !== generacion) return;

          if (!respuestaPerfil.ok) {
            throw new Error(
              traducirRespuestaHttp(
                respuestaPerfil.status,
                null,
                "comprobar el rol de la cuenta"
              )
            );
          }

          perfil = ((await respuestaPerfil.json()) as PerfilActual[])[0] ?? null;

          if (carga !== generacion) return;

          if (!perfil) {
            errorPerfil = "Esta cuenta no tiene un perfil de TutorHub asociado.";
          }
        } catch (err) {
          if (carga !== generacion) return;

          errorPerfil = traducirErrorUsuario(
            err,
            "No se pudo comprobar el rol de la cuenta."
          );
        }

        sesion.perfil = perfil;
        sesion.perfilSinConexion = perfilSinConexion;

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

        // Consulta autenticada de tutoriales y nombres de sus autores.
        // El Revisor solo solicita los estados En revisión y Publicado.
        let respuestaTutoriales: Response | undefined;

        try {
          const filtroEstadoRevisor =
            perfil?.rol === "Revisor"
              ? "&estado=in.(en_revision,publicado)"
              : "";

          respuestaTutoriales = await fetch(
            `${URL_BASE}/rest/v1/tutoriales?select=*,categorias(nombre),autor:usuarios(nombre),paquetes_practica(id)${filtroEstadoRevisor}&order=fecha_creacion.desc`,
            {
              headers: encabezados,
              cache: "no-store",
            }
          );
        } catch (err) {
          if (!(err instanceof TypeError)) throw err;

          // Solo una caída de red habilita el catálogo anónimo.
          // Un rechazo HTTP debe mostrarse como error.
        }

        if (carga !== generacion) return;

        if (respuestaTutoriales) {
          if (!respuestaTutoriales.ok) {
            if (respuestaTutoriales.status === 401) {
              sesion.aviso = "Su sesión venció. Inicie sesión otra vez.";

              const { data } = await supabase.auth.getSession();

              if (
                carga === generacion &&
                data.session?.access_token === session.access_token
              ) {
                await supabase.auth.signOut({ scope: "local" });
              }
            }

            throw new Error(
              traducirRespuestaHttp(
                respuestaTutoriales.status,
                null,
                "cargar el listado de tutoriales"
              )
            );
          }

          const filas = await respuestaTutoriales.json() as TutorialConCategoria[];

          if (carga !== generacion) return;

          tutoriales = filas;

          // Calentar solo la consulta anónima, incluso si la persona visitó el sitio con sesión.
          void leerCatalogoPublico().catch(() => {});

          return;
        }
      }

      // Catálogo público para visitantes sin sesión o durante una caída de red.
      const copia = await leerCatalogoPublico();

      if (carga !== generacion) return;

      tutoriales = copia.filas;
      fechaCopia = copia.fecha;

    } catch (err) {
      if (carga !== generacion) return;

      error = traducirErrorUsuario(
        err,
        "No se pudieron cargar los tutoriales."
      );

    } finally {
      if (carga === generacion) {
        cargando = false;
        sesion.cargando = false;
      }
    }
  }

  onMount(() => {
    registrarEntrada(ruta, null);
    filtro = leerFiltro();

    if (retornoRegistro) {
      void supabase.auth.initialize().then(async ({ error }) => {
        if (!error && retornoConCredencial) {
          const { data } = await supabase.auth.getSession();
          registroConfirmado = Boolean(data.session?.user.email_confirmed_at);
        }
        errorConfirmacionRegistro = Boolean(error) || (retornoConCredencial && !registroConfirmado);

        const destino = new URL(window.location.pathname, window.location.origin);
        destino.hash = registroConfirmado ? "/inicio" : "/acceso";

        window.history.replaceState(window.history.state, "", destino);
        ruta = destino.hash;
        registrarEntrada(ruta, null);
        validandoConfirmacion = false;

        if (registroConfirmado) {
          await tick();
          avisoConfirmacionRegistro?.focus();
        }
      });
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((evento, actual) => {
      const uid = actual?.user.id ?? null;

      sesion.actual = actual;
      if (evento === "SIGNED_OUT") registroConfirmado = false;

      if (uid === propietario && evento !== "TOKEN_REFRESHED") return;

      if (uid !== propietario) {
        propietario = uid;
        ++identidad;

        prepararAlmacenDeSesion(uid);
        tutoriales = [];
        sesion.perfil = null;
        sesion.perfilSinConexion = false;
        sesion.cargando = true;

        if (uid) sesion.aviso = "";

        mensajeCambio = "";
        errorCambio = "";
        cambiandoId = null;
      }

      // Salir primero del callback del SDK, que mantiene el bloqueo de Auth.
      const pendiente = ++generacion;

      setTimeout(() => {
        if (pendiente === generacion) void cargarTutoriales();
      }, 0);
    });

    const recuperarPerfil = () => {
      if (sesion.actual && !sesion.perfil) void cargarTutoriales();
    };
    window.addEventListener("online", recuperarPerfil);
    navegacionInicial = false;

    return () => {
      ++generacion;
      subscription.unsubscribe();
      window.removeEventListener("online", recuperarPerfil);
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
      errorCambio = "Su cuenta no puede realizar este cambio de estado.";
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

  function abrirBiblioteca(consulta: string, categoria = ""): void {
    busquedaBiblioteca = consulta.trim();
    categoriaBiblioteca = categoria;
    formatoBiblioteca = "";

    if (ruta === "#/") {
      encabezadoPrincipal?.focus();
    } else {
      window.location.hash = "#/";
    }
  }

  function buscarDesdeCabecera(evento: SubmitEvent): void {
    evento.preventDefault();
    abrirBiblioteca(busquedaCabecera);
  }

  function alternarMenu(): void {
    if (menuCompacto) menuMovil = !menuMovil;
    else menuEscritorio = !menuEscritorio;
  }

  function cerrarMenuCuenta(devolverFoco = false): void {
    cuentaAbierta = false;

    if (devolverFoco) botonCuenta?.focus();
  }

  async function cerrarSesion(): Promise<void> {
    if (cerrandoSesion) return;

    cerrandoSesion = true;
    errorCierre = "";

    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });

      if (error) throw error;

    } catch (err) {
      errorCierre = traducirErrorUsuario(
        err,
        "No se pudo cerrar la sesión. Inténtalo de nuevo."
      );

    } finally {
      cerrandoSesion = false;
    }
  }

  $effect(() => {
    if (!sesion.actual && cuentaAbierta) {
      cerrarMenuCuenta();
      errorCierre = "";

      void tick().then(() => enlaceAcceso?.focus());
    }
  });
</script>

<svelte:window
  onpageshow={(evento) => { if (evento.persisted) window.location.reload(); }}
  onresize={() => menuCompacto = vistaCompacta.matches}
  onpointerdown={(evento) => {
    if (cuentaAbierta && evento.target instanceof Node && !controlCuenta?.contains(evento.target)) cerrarMenuCuenta();
  }}
  onkeydown={(evento) => {
    if (cuentaAbierta && evento.key === "Escape" && !evento.defaultPrevented) {
      evento.preventDefault();
      cerrarMenuCuenta(true);
    }
  }}
  onhashchange={() => {
    menuMovil = false;
    cerrarMenuCuenta();

    const destino = window.location.hash || "#/inicio";
    const entrandoInicio = destino === "#/inicio" && ruta !== destino;
    const entradaExistente = registrarEntrada(destino, ruta);

    if (destino !== "#/inicio") registroConfirmado = false;
    ruta = destino;

    if (entrandoInicio && !sesion.cargando && !cargando) {
      void cargarTutoriales();
    }

    if (!navegacionInicial) {
      setTimeout(() => (avisoConfirmacionRegistro ?? encabezadoPrincipal)?.focus({ preventScroll: entradaExistente }), 0);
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
    <div class="cabecera-marca">
      <button
        class="boton-menu"
        type="button"
        aria-label={menuVisible ? "Ocultar navegación" : "Mostrar navegación"}
        aria-controls="navegacion-principal"
        aria-expanded={menuVisible}
        onclick={alternarMenu}
      >
        {#if menuCompacto && menuVisible}<X size={21} />{:else}<Menu size={21} />{/if}
      </button>

      <a class="marca-sitio" href="#/inicio" aria-label="TutorHub, inicio">
        <img src="/icono-192.png" width="40" height="40" alt="" />
        <span>Tutor<span class="marca-acento">Hub</span></span>
      </a>
    </div>

    {#if !enBiblioteca}
    <form class="busqueda-cabecera" role="search" aria-label="Búsqueda global" onsubmit={buscarDesdeCabecera}>
      <label for="busqueda-global" class="visually-hidden">Buscar en TutorHub</label>
      <input id="busqueda-global" type="search" placeholder="Buscar tutoriales…" bind:value={busquedaCabecera} />
      <button type="submit" aria-label="Buscar"><Search size={21} /></button>
    </form>
    {/if}

    <div class="cabecera-acciones">
      {#if !menuCompacto && sesion.perfil?.rol === "Creador"}
      <a class="enlace-boton accion-nuevo" href="#/nuevo" aria-label="Crear tutorial" aria-current={ruta === "#/nuevo" ? "page" : undefined}>
        <Plus size={19} /> <span>Crear tutorial</span>
      </a>
      {/if}

      {#if sesion.actual}
        <div class="control-cuenta" bind:this={controlCuenta} onfocusout={(evento) => {
          if (evento.relatedTarget instanceof Node && !controlCuenta?.contains(evento.relatedTarget)) cerrarMenuCuenta();
        }}>
          <button class="accion-cuenta avatar-cuenta" type="button" bind:this={botonCuenta}
            aria-label={`Mi cuenta ${inicialesCuenta}`.trim()}
            aria-controls="panel-cuenta" aria-expanded={cuentaAbierta} onclick={() => cuentaAbierta = !cuentaAbierta}>
            {#if inicialesCuenta}{inicialesCuenta}{:else}<UserRound size={19} aria-hidden="true" />{/if}
          </button>

          <section id="panel-cuenta" class="panel-cuenta" aria-label="Mi cuenta" hidden={!cuentaAbierta}>
            <header class="identidad-cuenta">
              <span class="avatar-cuenta avatar-panel" aria-hidden="true">
                {#if inicialesCuenta}{inicialesCuenta}{:else}<UserRound size={21} />{/if}
              </span>

              <div class="datos-cuenta">
                {#if nombreCuenta}<strong>{nombreCuenta}</strong>{/if}
                {#if correoCuenta}<span class:correo-secundario={nombreCuenta}>{correoCuenta}</span>{/if}

                {#if sesion.perfil}
                  <span class="rol-cuenta">{sesion.perfil.rol}</span>
                {:else if sesion.cargando}
                  <span class="correo-secundario" role="status">Cargando perfil…</span>
                {/if}
              </div>
            </header>

            <div class="salida-perfil">
              <button class="salir-cuenta" type="button" onclick={cerrarSesion} aria-disabled={cerrandoSesion}>
                <LogOut size={18} /> {cerrandoSesion ? "Cerrando sesión…" : "Cerrar sesión"}
              </button>

              {#if errorCierre}<p class="error-cuenta" role="alert">{errorCierre}</p>{/if}
            </div>
          </section>
        </div>
      {:else}
        <a class="accion-cuenta" href="#/acceso" bind:this={enlaceAcceso} aria-label="Iniciar sesión" aria-current={ruta === "#/acceso" ? "page" : undefined}>
          <UserRound size={19} />
        </a>
      {/if}
    </div>
  </div>
</header>

<nav id="navegacion-principal" aria-label="Principal" class="nav-principal" hidden={!menuVisible}>
  <div class="nav-lateral">
    <ul class="lista-nav" role="list">
      <li>
        <a href="#/inicio" aria-current={ruta === "#/inicio" ? "page" : undefined}>
          <House size={18} /> Inicio
        </a>
      </li>

      <li>
        <a
          href="#/"
          aria-current={ruta === "#/" || ruta === "" || idTutorialDetalle !== null || idTutorialEditor !== null
            ? "page"
            : undefined}
        >
          <LibraryBig size={18} /> Biblioteca
        </a>
      </li>

      {#if menuCompacto && sesion.perfil?.rol === "Creador"}
      <li>
        <a class="nav-crear" href="#/nuevo" aria-current={ruta === "#/nuevo" ? "page" : undefined}>
          <Plus size={18} aria-hidden="true" /> Crear tutorial
        </a>
      </li>
      {/if}

      {#if sesion.perfil?.rol === "Revisor"}
      <li>
        <a
          href="#/revisiones"
          aria-current={ruta === "#/revisiones" || idTutorialRevision !== null
            ? "page"
            : undefined}
        >
          <ClipboardCheck size={18} /> Bandeja de revisión
        </a>
      </li>
      {/if}
    </ul>
  </div>
</nav>

{#snippet encabezadoVista()}
  <h1 id="titulo-principal" tabindex="-1" bind:this={encabezadoPrincipal}>
    {#if ruta === "#/inicio"}
      Tutoriales de <span class="portada-titulo-acento">la comunidad</span>
    {:else}
      {tituloPrincipal}
    {/if}
  </h1>
{/snippet}

<main
  id="contenido-principal"
  class:portada={ruta === "#/inicio"}
  class:pagina-biblioteca={enBiblioteca}
  class:pagina-acceso={ruta === "#/acceso" || ruta === "#/registro"}
  class:pagina-inicio-sesion={ruta === "#/acceso" && !sesion.actual && !sesion.cargando}
  class:pagina-privacidad={ruta === "#/privacidad"}
  class:pagina-lectura={idTutorialDetalle !== null || idTutorialRevision !== null}
  class:pagina-detalle={idTutorialDetalle !== null}
  class:pagina-dictamen={idTutorialRevision !== null}
  class:pagina-creacion={ruta === "#/nuevo" || idTutorialEditor !== null}
  class:pagina-revisiones={ruta === "#/revisiones"}
>
  {#if ruta !== "#/inicio"}
    <a class="regreso-seccion" href={destinoRegreso} onclick={volver}>
      <ArrowLeft size={17} /> Volver
    </a>
  {/if}

  {#if ruta === "#/inicio"}
    {#if registroConfirmado}
      <div class="mensaje-exito aviso-registro-confirmado" role="status" tabindex="-1" bind:this={avisoConfirmacionRegistro}>
        <ShieldCheck size={22} aria-hidden="true" />
        <div>
          <strong>Correo verificado correctamente</strong>
          <p>Ya iniciaste sesión en TutorHub.</p>
        </div>
      </div>
    {/if}
    <div class="portada-presentacion" class:portada-con-destacado={Boolean(destacado)}>
      <div class="portada-texto">
        {@render encabezadoVista()}

        <div class="intro-acciones">
          <p>Busca un tema y sigue las instrucciones a tu ritmo. Puedes leer las guías sin iniciar sesión.</p>

          <div class="portada-enlaces">
            <a class="enlace-boton" href="#/">Explorar biblioteca <ArrowRight size={18} aria-hidden="true" /></a>
          </div>
        </div>
      </div>

      {#if destacado}
        <section class={`portada-ultimo formato-${destacado.formato}`} aria-labelledby="titulo-portada-ultimo">
          <h2 id="titulo-portada-ultimo"><BookOpen size={18} aria-hidden="true" /> Último tutorial publicado</h2>
          <p class="portada-ultimo-meta">
            {destacado.categorias?.nombre ?? 'Sin categoría'} · {mostrarFormato(destacado.formato)}
          </p>
          <a class="portada-destacado" href={`#/tutoriales/${destacado.id}`}>
            <strong>{destacado.titulo}</strong>
            <span class="portada-destacado-icono" aria-hidden="true">
              <ArrowRight size={21} />
            </span>
          </a>
          {#if destacado.descripcion}<p class="portada-ultimo-descripcion">{destacado.descripcion}</p>{/if}
        </section>
      {/if}
    </div>

  {:else if ruta === "#/privacidad"}
    <header class="privacidad-presentacion">
      <span class="privacidad-simbolo"><ShieldCheck size={32} /></span>

      <div>
        {@render encabezadoVista()}
        <p>Conoce qué datos recoge TutorHub, cómo los usa y con quién puedes comunicarte.</p>
      </div>
    </header>

  {:else if ruta !== "#/revisiones" && (idTutorialDetalle === null || sesion.cargando)}
    {@render encabezadoVista()}
  {/if}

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
      {#if !cargando && !error && temasInicio.length}
        <section class="portada-temas" aria-labelledby="titulo-temas-inicio">
          <h2 id="titulo-temas-inicio">Explora por categorías</h2>

          <div class="temas-inicio">
            {#each temasInicio as [nombre, cantidad] (nombre)}
              {@const IconoTema = iconosTema.get(nombre.toLocaleLowerCase("es")) ?? FolderOpen}
              <button type="button" onclick={() => abrirBiblioteca("", nombre)}>
                <span class="tema-icono"><IconoTema size={24} aria-hidden="true" /></span>
                <span class="tema-texto">
                  <strong>{nombre}</strong>
                  <small>{cantidad} {cantidad === 1 ? "tutorial" : "tutoriales"}</small>
                </span>
                <ArrowRight class="tema-flecha" size={18} aria-hidden="true" />
              </button>
            {/each}
          </div>
        </section>
      {/if}

      {#if cargando || error || recientes.length || !destacado}
      <section class="portada-recientes" aria-labelledby="recientes">
        <div class="portada-recientes-cabecera">
          <h2 id="recientes">Publicaciones recientes</h2>
          <div class="controles-recientes">
            {#if !cargando && !error && categoriasRecientes.length > 1}
              <div class="filtro-recientes">
                <label for="categoria-recientes">Categoría</label>
                <select id="categoria-recientes" value={categoriaRecienteActiva}
                  onchange={(evento) => categoriaReciente = evento.currentTarget.value}>
                  <option value="">Todas las categorías</option>
                  {#each categoriasRecientes as categoria (categoria)}
                    <option value={categoria}>{categoria}</option>
                  {/each}
                </select>
              </div>
            {/if}
            <a href="#/">Ver toda la biblioteca</a>
          </div>
        </div>

        {#if cargando}
          <p role="status">Cargando tutoriales…</p>
        {:else if error}
          <p role="alert">{error}</p>
          <button onclick={() => void cargarTutoriales()}>Reintentar carga</button>
        {:else}
          {#if fechaCopia}
            <p role="status">Copia guardada el {formatearFechaCopia(fechaCopia)}</p>
          {/if}

          {#if categoriasRecientes.length > 1}
            <p class="visually-hidden" role="status">
              {recientes.length} {recientes.length === 1 ? "tutorial visible" : "tutoriales visibles"}
            </p>
          {/if}
          <div class="fichas">
            {#each recientes as tutorial (tutorial.id)}
              <FichaTutorial {tutorial} compacta />
            {:else}
              <p>Todavía no hay tutoriales publicados.</p>
            {/each}
          </div>
        {/if}
      </section>
      {/if}

    {:else if ruta === "#/acceso"}
      {#if errorConfirmacionRegistro}
        <p role="alert" class="mensaje-error">
          El enlace de confirmación no pudo validarse. Si ya confirmaste tu correo, inicia sesión.
        </p>
      {/if}

      {#if sesion.cargando || validandoConfirmacion}
        <p role="status" class="bloque-estado">Comprobando sesión activa…</p>
      {:else if !sesion.actual}
        <div class="pasarela-acceso">
          <Autenticacion />

          <aside class="acceso-contexto" aria-labelledby="titulo-contexto-acceso">
            <h2 id="titulo-contexto-acceso">Tus guías en TutorHub</h2>
            <p>Inicia sesión para crear tutoriales, guardar borradores y gestionar tus publicaciones.</p>
            <a href="#/">Consultar tutoriales sin cuenta <ArrowRight size={17} /></a>
          </aside>
        </div>
      {/if}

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
      <BandejaRevision bind:encabezadoPrincipal />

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
          bind:encabezadoPrincipal
          tutorialInicial={tutorialSeleccionado}
          onTutorialRetirado={() => void cargarTutoriales()}
          cupon={cupon?.codigo ?? ""}
          llegada={cupon?.fechaLlegada ?? null}
          onCuponGastado={() => {
            cupon = null;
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
        bind:categoriaActiva={categoriaBiblioteca}
        bind:formatoActivo={formatoBiblioteca}
        bind:orden={ordenBiblioteca}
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
      <section aria-labelledby="titulo-principal" class="bloque-estado vista-no-encontrada">
        <p>La dirección solicitada no corresponde a ninguna vista de TutorHub.</p>
        <p><a href="#/">Volver a Mis tutoriales</a></p>
      </section>
    {/if}
  {/key}
</main>

<footer class="pie-sitio">
  <span>TutorHub</span>
  <a href="#/privacidad"><ShieldCheck size={17} /> Aviso de privacidad</a>
</footer>
