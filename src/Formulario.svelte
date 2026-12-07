<script lang="ts">
  import { onMount, tick } from 'svelte';
  import AlignLeft from '@lucide/svelte/icons/align-left';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Check from '@lucide/svelte/icons/check';
  import FileText from '@lucide/svelte/icons/file-text';
  import Layers from '@lucide/svelte/icons/layers';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Tag from '@lucide/svelte/icons/tag';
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

  let sugerenciaAplicada = $state(false);

  function aplicarSugerencia(sugerencia: SugerenciaTutorial): void {
    titulo = sugerencia.titulo;
    descripcion = sugerencia.descripcion;
    sugerenciaAplicada = true;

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
  let borradorCreado = $state<Pick<Tutorial, 'id' | 'titulo'> | null>(null);
  let tituloBorradorGuardado = $state<HTMLHeadingElement>();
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
    if (procesando) return;

    submitted = true;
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
      borradorCreado = { id: creado.id, titulo: creado.titulo || titulo.trim() };

      sessionStorage.removeItem(CLAVE_BORRADOR);
      titulo = '';
      categoria = '';
      formato = '';
      descripcion = '';
      submitted = false;
      sugerenciaAplicada = false;

      onTutorialCreado?.();
      await tick();
      tituloBorradorGuardado?.focus();
    } catch (err) {
      errorServidor = traducirErrorUsuario(
        err,
        'No se pudo guardar el tutorial. Inténtelo nuevamente.'
      );
    } finally {
      procesando = false;
    }
  }

  async function crearOtroBorrador(): Promise<void> {
    borradorCreado = null;
    await tick();
    inputTitulo?.focus();
  }
</script>

<section class="nuevo-tutorial" aria-labelledby="titulo-principal">
{#if borradorCreado}
  <div class="borrador-guardado">
    <header class="borrador-guardado-cabecera">
      <span class="borrador-guardado-icono"><Check size={26} aria-hidden="true" /></span>
      <div>
        <h2 tabindex="-1" bind:this={tituloBorradorGuardado}>Borrador guardado</h2>
        <p class="borrador-guardado-titulo">{borradorCreado.titulo}</p>
      </div>
    </header>
    <p class="borrador-guardado-guia">Agrega los pasos en el editor cuando estés listo. El tutorial sigue en borrador.</p>
    <div class="borrador-guardado-acciones">
      <a class="enlace-boton borrador-guardado-editor" href={`#/tutoriales/${borradorCreado.id}/editar`}>
        Agregar pasos <ArrowRight size={18} aria-hidden="true" />
      </a>
      <a class="enlace-boton borrador-guardado-biblioteca" href="#/">Volver a la biblioteca</a>
    </div>
    <button type="button" class="boton-secundario borrador-guardado-otro" onclick={crearOtroBorrador}>Crear otro borrador</button>
  </div>
{:else}
  <p class="guia-borrador">
    Completa los datos iniciales para crear tu tutorial en estado <strong>Borrador</strong> y pasar luego al editor de pasos.
  </p>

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

  <form
    class="panel-creacion"
    onsubmit={handleSubmit}
    oninput={guardarBorrador}
    novalidate
    aria-labelledby="titulo-formulario-creacion"
  >
    <header class="cabecera-formulario-cuenta">
      <span class="icono-formulario-cuenta" aria-hidden="true">
        <FileText size={22} />
      </span>
      <div>
        <h2 id="titulo-formulario-creacion">Datos del nuevo tutorial</h2>
        <p>Puedes llenar los campos manualmente o ajustar la sugerencia del asistente.</p>
      </div>
    </header>

    {#if sugerenciaAplicada}
      <p class="aviso-sugerencia-aplicada" role="status">
        <Sparkles size={16} aria-hidden="true" />
        <span>
          Título y descripción rellenados desde el asistente. Elige <strong>Categoría</strong> y <strong>Formato</strong> y pulsa <strong>Crear tutorial en borrador</strong> para guardar.
        </span>
      </p>
    {/if}

    <div class="grupo-campo">
      <label class="etiqueta-campo" for="titulo">
        <FileText size={16} aria-hidden="true" />
        <span>Título del tutorial (obligatorio)</span>
      </label>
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
        <label class="etiqueta-campo" for="categoria">
          <Tag size={16} aria-hidden="true" />
          <span>Categoría (obligatorio)</span>
        </label>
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
        <label class="etiqueta-campo" for="formato">
          <Layers size={16} aria-hidden="true" />
          <span>Formato (obligatorio)</span>
        </label>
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
      <label class="etiqueta-campo" for="descripcion">
        <AlignLeft size={16} aria-hidden="true" />
        <span>Descripción o resumen (opcional)</span>
      </label>
      <textarea
        id="descripcion"
        name="descripcion"
        rows="3"
        bind:value={descripcion}
      ></textarea>
    </div>

    <div class="pie-creacion">
      <p class="nota-guardado">
        Esta acción guarda el tutorial en tu cuenta en estado <strong>Borrador</strong> (no se publica todavía).
      </p>
      <button type="submit" class="btn-guardar-borrador" disabled={procesando}>
        <Check size={17} aria-hidden="true" />
        <span>{procesando ? 'Guardando...' : 'Crear tutorial en borrador'}</span>
      </button>
    </div>

    {#if errorServidor}
      <p class="mensaje-error" role="alert">
        {errorServidor}
      </p>
    {/if}

  </form>
{/if}
</section>

<style>
  .panel-creacion {
    border-radius: 0.75rem;
  }

  .etiqueta-campo {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-weight: 650;
    color: var(--biblioteca-tinta, #161932);
  }

  .fila-dos-columnas {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.9rem;
  }

  @media (min-width: 36rem) {
    .fila-dos-columnas {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .aviso-sugerencia-aplicada {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    margin: 0 0 1rem 0;
    padding: 0.7rem 0.85rem;
    border: 1px solid #166534;
    border-radius: 0.5rem;
    background-color: #f0fdf4;
    color: #14532d;
    font-size: 0.9rem;
  }

  .aviso-sugerencia-aplicada :global(svg) {
    flex: none;
    margin-top: 0.15rem;
  }

  .pie-creacion {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.75rem;
    margin-top: 1.25rem;
    padding-top: 1rem;
    border-top: 1px solid var(--biblioteca-linea, #dce0ef);
  }

  .nota-guardado {
    margin: 0;
    font-size: 0.88rem;
    color: #474e6b;
  }

  .btn-guardar-borrador {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    min-height: 2.8rem;
    padding: 0.65rem 1.25rem;
    border-radius: 0.5rem;
    font-weight: 700;
  }

  .borrador-guardado {
    max-inline-size: 44rem;
    padding: clamp(1rem, 4vw, 2rem);
    border: 1px solid #c4b9e4;
    border-radius: 1rem;
    background: #faf8ff;
    color: #211638;
  }

  .borrador-guardado-cabecera {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: start;
    gap: .8rem;
  }

  .borrador-guardado-icono {
    display: grid;
    place-items: center;
    inline-size: 2.75rem;
    block-size: 2.75rem;
    border-radius: .75rem;
    background: #e2f3ea;
    color: #185839;
  }

  .borrador-guardado h2 {
    margin: 0;
    font-size: clamp(1.35rem, 3vw, 1.85rem);
    line-height: 1.2;
  }

  .borrador-guardado-titulo {
    margin: .35rem 0 0;
    overflow-wrap: anywhere;
    font-weight: 650;
  }

  .borrador-guardado-guia { margin: 1rem 0 0; color: #4e4262; }

  .borrador-guardado-acciones {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: .55rem;
    margin-block-start: 1.25rem;
  }

  .borrador-guardado-acciones a {
    min-block-size: 2.75rem;
    gap: .5rem;
    border-radius: .65rem;
    text-decoration: none;
  }

  .borrador-guardado-editor { background: #4b2d94; border-color: #4b2d94; color: #fff; }
  .borrador-guardado-editor:hover { background: #37206f; border-color: #37206f; color: #fff; }
  .borrador-guardado-biblioteca { background: #fff; border-color: #9987c0; color: #452680; }
  .borrador-guardado-biblioteca:hover { background: #efe8fd; color: #342061; }

  .borrador-guardado-otro {
    min-block-size: 2.75rem;
    margin-block-start: .55rem;
    padding-inline: .35rem;
    border-color: transparent;
    background: transparent;
    color: #452680;
    text-decoration: underline;
    text-underline-offset: .2em;
  }

  .borrador-guardado-otro:hover { background: #efe8fd; color: #342061; }

  @media (max-width: 26rem) {
    .borrador-guardado-acciones a { inline-size: 100%; justify-content: center; }
  }
</style>
