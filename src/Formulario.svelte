<script lang="ts">
  import { onMount } from 'svelte';
  import AsistenteTutorial from './AsistenteTutorial.svelte';
  import type { SugerenciaTutorial } from './asistente';
  import { traducirErrorUsuario } from './errores';
  import { sesion } from './sesion.svelte';
  import { supabase } from './supabase';
  import { listarCategorias } from './tutoriales';
  import type {
    Categoria,
    FormatoTutorial,
    Rol,
    Tutorial,
  } from './tipos';

  let {
    onTutorialCreado,
  }: {
    onTutorialCreado?: () => void;
  } = $props();

  const URL_BASE = import.meta.env.VITE_SUPABASE_URL;
  const CLAVE = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  let titulo = $state('');
  let categoria = $state('');
  let formato = $state('');
  let descripcion = $state('');

  let inputTitulo = $state<HTMLInputElement | null>(null);
  let selectCategoria = $state<HTMLSelectElement | null>(null);
  let selectFormato = $state<HTMLSelectElement | null>(null);

  // Conservar el borrador temporal en la pestaña actual (Semana 10).
  const CLAVE_BORRADOR = 'tutorhub.borrador';

  function guardarBorrador(evento: Event): void {
    const formulario = evento.currentTarget;

    if (!(formulario instanceof HTMLFormElement)) {
      return;
    }

    const datos = new FormData(formulario);

    const borrador = {
      propietario: sesion.actual?.user.id ?? null,
      titulo: String(datos.get('titulo') ?? ''),
      categoria: String(datos.get('categoria') ?? ''),
      formato: String(datos.get('formato') ?? ''),
      descripcion: String(datos.get('descripcion') ?? ''),
    };

    sessionStorage.setItem(CLAVE_BORRADOR, JSON.stringify(borrador));
  }

  function recuperarBorrador(): void {
    const guardado = sessionStorage.getItem(CLAVE_BORRADOR);

    if (!guardado) {
      return;
    }

    try {
      const datos: unknown = JSON.parse(guardado);

      if (!datos || typeof datos !== 'object') {
        throw new Error('Borrador inválido');
      }

      const borrador = datos as Record<string, unknown>;

      if (borrador.propietario !== (sesion.actual?.user.id ?? null)) {
        sessionStorage.removeItem(CLAVE_BORRADOR);
        return;
      }
      titulo = typeof borrador.titulo === 'string' ? borrador.titulo : '';
      categoria =
        typeof borrador.categoria === 'string' ? borrador.categoria : '';
      formato = typeof borrador.formato === 'string' ? borrador.formato : '';
      descripcion =
        typeof borrador.descripcion === 'string' ? borrador.descripcion : '';
    } catch {
      sessionStorage.removeItem(CLAVE_BORRADOR);
    }
  }

  function aplicarSugerencia(sugerencia: SugerenciaTutorial): void {
    titulo = sugerencia.titulo;
    descripcion = sugerencia.descripcion;

    const borrador = {
      propietario: sesion.actual?.user.id ?? null,
      titulo,
      categoria,
      formato,
      descripcion,
    };

    sessionStorage.setItem(CLAVE_BORRADOR, JSON.stringify(borrador));
    inputTitulo?.focus();
  }

  let categorias = $state<Categoria[]>([]);
  let cargandoCategorias = $state(true);
  let errorCategorias = $state('');

  let submitted = $state(false);
  let procesando = $state(false);
  let mensajeExito = $state('');
  let idRecienCreado = $state<number | null>(null);
  let errorServidor = $state('');

  let errorTitulo = $derived(submitted && titulo.trim() === '');
  let errorCategoria = $derived(submitted && categoria === '');
  let errorFormato = $derived(submitted && formato === '');

  function traducirRechazoServidor(
    status: number,
    tieneSesion: boolean,
    mensaje?: string
  ): string {
    const texto = (mensaje ?? '').toLowerCase();

    if (
      !tieneSesion ||
      status === 401 ||
      texto.includes('permission denied')
    ) {
      return 'No se pudo guardar el tutorial. Inicie sesión con una cuenta de Creador para continuar.';
    }

    if (status === 403 || texto.includes('row-level security policy')) {
      return 'Su cuenta no tiene permisos para crear tutoriales. Esta acción es exclusiva del rol Creador.';
    }

    return 'No se pudo guardar el tutorial en este momento. Inténtelo nuevamente.';
  }

  async function cargarCategorias(): Promise<void> {
    cargandoCategorias = true;
    errorCategorias = '';

    try {
      categorias = await listarCategorias();
    } catch (err) {
      errorCategorias = traducirErrorUsuario(
        err,
        'No se pudieron cargar las categorías.'
      );
    } finally {
      cargandoCategorias = false;
    }
  }

  onMount(() => {
    recuperarBorrador();
    void cargarCategorias();
  });

  function enfocarPrimerInvalido(): void {
    if (titulo.trim() === '') {
      inputTitulo?.focus();
      return;
    }

    if (categoria === '') {
      selectCategoria?.focus();
      return;
    }

    if (formato === '') {
      selectFormato?.focus();
    }
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();

    submitted = true;
    mensajeExito = '';
    idRecienCreado = null;
    errorServidor = '';

    if (titulo.trim() === '' || categoria === '' || formato === '') {
      enfocarPrimerInvalido();
      return;
    }

    procesando = true;

    try {
      if (!URL_BASE || !CLAVE) {
        throw new Error('El servicio no está disponible en este momento.');
      }

      const {
        data: { session },
        error: errorSesion,
      } = await supabase.auth.getSession();

      if (errorSesion) {
        throw new Error(
          'No se pudo comprobar su sesión. Vuelva a iniciar sesión e inténtelo de nuevo.'
        );
      }

      if (!session) throw new Error('Inicie sesión como Creador para guardar el borrador.');
      const respuestaPerfil = await fetch(
        `${URL_BASE}/rest/v1/usuarios` +
          `?select=id,rol` +
          `&auth_user_id=eq.${session.user.id}`,
        {
          cache: 'no-store',
          headers: {
            apikey: CLAVE,
            Authorization: `Bearer ${session.access_token}`,
          },
        }
      );

      if (!respuestaPerfil.ok) {
        throw new Error(
          'No se pudo verificar su cuenta en este momento. Inténtelo nuevamente.'
        );
      }

      const perfiles = (await respuestaPerfil.json()) as {
        id: number;
        rol: Rol;
      }[];

      if (perfiles.length === 0) {
        throw new Error(
          'Su cuenta aún no tiene un perfil asignado en TutorHub.'
        );
      }

      if (perfiles[0].rol !== 'Creador') {
        throw new Error(
          'Su cuenta no tiene permisos para crear tutoriales. Esta acción es exclusiva del rol Creador.'
        );
      }

      const autorId = perfiles[0].id;

      if (sesion.actual?.user.id !== session.user.id) return;
      const nuevoTutorial: {
        titulo: string;
        descripcion: string | null;
        formato: FormatoTutorial;
        autor_id: number;
        categoria_id: number;
      } = {
        titulo: titulo.trim(),
        descripcion: descripcion.trim() || null,
        formato: formato as FormatoTutorial,
        autor_id: autorId,
        categoria_id: Number(categoria),
      };

      const respuesta = await fetch(`${URL_BASE}/rest/v1/tutoriales?select=*`, {
        method: 'POST',
        headers: {
          apikey: CLAVE,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(nuevoTutorial),
      });

      if (!respuesta.ok) {
        const datosError = (await respuesta
          .json()
          .catch(() => null)) as { message?: string } | null;

        throw new Error(
          traducirRechazoServidor(
            respuesta.status,
            Boolean(session),
            datosError?.message
          )
        );
      }

      const creados = (await respuesta.json()) as Tutorial[];
      const creado = creados[0] ?? null;
      if (sesion.actual?.user.id !== session.user.id) return;

      if (!creado?.id) throw new Error('El servidor no confirmó la creación del tutorial.');
      mensajeExito = `El tutorial «${titulo.trim()}» se guardó como borrador.`;
      idRecienCreado = creado?.id ?? null;

      sessionStorage.removeItem(CLAVE_BORRADOR);
      titulo = '';
      categoria = '';
      formato = '';
      descripcion = '';
      submitted = false;

      onTutorialCreado?.();
    } catch (err) {
      errorServidor = traducirErrorUsuario(
        err,
        'No se pudo guardar el tutorial. Inténtelo nuevamente.'
      );
    } finally {
      procesando = false;
    }
  }
</script>

<section class="nuevo-tutorial" aria-labelledby="titulo-principal">
  <p class="guia-borrador">Guarde los datos del tutorial para abrir el editor y agregar sus pasos.</p>

  {#if !sesion.cargando && !sesion.actual}
    <p class="mensaje-aviso" role="status">
      Para registrar un borrador necesita iniciar sesión con una cuenta de rol <strong>Creador</strong> en <a href="#/acceso">Acceso</a>. Su borrador escrito aquí se conserva en esta pestaña.
    </p>
  {:else if !sesion.cargando && sesion.perfil && sesion.perfil.rol !== 'Creador'}
    <p class="mensaje-aviso" role="status">
      Su sesión actual tiene rol <strong>{sesion.perfil.rol}</strong>. Solo las cuentas con rol <strong>Creador</strong> pueden crear tutoriales.
    </p>
  {/if}

  {#if cargandoCategorias}
    <p role="status" class="bloque-estado">Cargando categorías disponibles...</p>
  {:else if errorCategorias}
    <div class="bloque-alerta" role="alert">
      <p class="mensaje-error">{errorCategorias}</p>
      <button type="button" onclick={() => void cargarCategorias()}>
        Reintentar categorías
      </button>
    </div>
  {:else if categorias.length === 0}
    <p role="status" class="bloque-estado">
      No hay categorías configuradas en este momento. Intente recargar más tarde.
    </p>
  {/if}

  <AsistenteTutorial
    tituloActual={titulo}
    descripcionActual={descripcion}
    onAplicar={aplicarSugerencia}
  />

  <form class="panel-creacion"
    onsubmit={handleSubmit}
    oninput={guardarBorrador}
    novalidate
    aria-labelledby="titulo-principal"
  >
    <div class="grupo-campo">
      <label for="titulo">Título del tutorial (obligatorio)</label>
      <input
        bind:this={inputTitulo}
        id="titulo"
        name="titulo"
        type="text"
        bind:value={titulo}
        required
        aria-invalid={errorTitulo ? 'true' : undefined}
        aria-describedby={errorTitulo ? 'titulo-error' : undefined}
      />

      {#if errorTitulo}
        <p id="titulo-error" class="mensaje-error" role="alert">
          Escriba un título para el tutorial.
        </p>
      {/if}
    </div>

    <div class="fila-dos-columnas">
      <div class="grupo-campo">
        <label for="categoria">Categoría (obligatorio)</label>
        <select
          bind:this={selectCategoria}
          id="categoria"
          name="categoria"
          bind:value={categoria}
          required
          aria-invalid={errorCategoria ? 'true' : undefined}
          aria-describedby={errorCategoria ? 'categoria-error' : undefined}
        >
          <option value="">Seleccione una categoría</option>

          {#each categorias as item (item.id)}
            <option value={String(item.id)}>
              {item.nombre}
            </option>
          {/each}
        </select>

        {#if errorCategoria}
          <p id="categoria-error" class="mensaje-error" role="alert">
            Seleccione una categoría para el tutorial.
          </p>
        {/if}
      </div>

      <div class="grupo-campo">
        <label for="formato">Formato (obligatorio)</label>
        <select
          bind:this={selectFormato}
          id="formato"
          name="formato"
          bind:value={formato}
          required
          aria-invalid={errorFormato ? 'true' : undefined}
          aria-describedby={errorFormato ? 'formato-error' : undefined}
        >
          <option value="">Seleccione un formato</option>
          <option value="paso-a-paso">Paso a paso</option>
          <option value="video">Video</option>
          <option value="interactivo">Interactivo</option>
        </select>

        {#if errorFormato}
          <p id="formato-error" class="mensaje-error" role="alert">
            Seleccione el formato del tutorial.
          </p>
        {/if}
      </div>
    </div>

    <div class="grupo-campo">
      <label for="descripcion">Descripción o resumen (opcional)</label>
      <textarea
        id="descripcion"
        name="descripcion"
        rows="3"
        bind:value={descripcion}
      ></textarea>
    </div>

    <button type="submit" disabled={procesando}>
      {procesando ? 'Guardando...' : 'Crear tutorial en borrador'}
    </button>

    {#if errorServidor}
      <p class="mensaje-error" role="alert">
        {errorServidor}
      </p>
    {/if}

    {#if mensajeExito}
      <div class="mensaje-exito" role="status">
        <p>{mensajeExito}</p>
        {#if idRecienCreado !== null}
          <p>
            Continúe ahora en <a href={`#/tutoriales/${idRecienCreado}/editar`}>Editar borrador y agregar pasos</a> o vuelva a la <a href="#/">biblioteca</a>.
          </p>
        {/if}
      </div>
    {/if}
  </form>
</section>