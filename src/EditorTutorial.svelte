<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { subirCapturaPaso } from './capturas';
  import { traducirErrorUsuario } from './errores';
  import { mostrarFormato, nombreEstado } from './estado';
  import MarcaCaptura from './MarcaCaptura.svelte';
  import {
    guardarPasoTutorial,
    eliminarPasoTutorial,
    intercambiarOrdenPasos,
    listarPasosTutorial,
    validarDatosPaso,
    type ErroresValidacionPaso,
  } from './pasos';
  import { listarRevisionesTutorial } from './revisiones';
  import { sesion } from './sesion.svelte';
  import {
    actualizarBorradorTutorial,
    enviarTutorialRevision,
    listarCategorias,
    obtenerTutorialPorId,
  } from './tutoriales';
  import type {
    Categoria,
    FormatoTutorial,
    PasoTutorial,
    Revision,
    TutorialConCategoria,
  } from './tipos';

  let {
    idTutorial,
    onTutorialActualizado,
  }: {
    idTutorial: number;
    onTutorialActualizado?: () => void;
  } = $props();

  let tutorial = $state<TutorialConCategoria | null>(null);
  let categorias = $state<Categoria[]>([]);
  let pasos = $state<PasoTutorial[]>([]);
  let revisiones = $state<Revision[]>([]);

  let cargando = $state(true);
  let errorCarga = $state('');

  // Estado del formulario de datos generales del borrador
  let titulo = $state('');
  let categoriaId = $state('');
  let formato = $state<FormatoTutorial>('paso-a-paso');
  let descripcion = $state('');
  let intentoGuardarDatos = $state(false);
  let guardandoDatos = $state(false);
  let mensajeDatos = $state('');
  let errorDatos = $state('');

  let inputTituloBorrador = $state<HTMLInputElement | null>(null);
  let selectCategoriaBorrador = $state<HTMLSelectElement | null>(null);

  let errorTituloBorrador = $derived(
    intentoGuardarDatos && titulo.trim() === ''
  );
  let errorCategoriaBorrador = $derived(
    intentoGuardarDatos && categoriaId === ''
  );

  // Estado del formulario de creación / edición de paso
  let pasoEditandoId = $state<number | null>(null);
  let instruccion = $state('');
  let capturaUrl = $state('/icono-512.png');
  let archivoCaptura = $state<File | null>(null);
  let vistaPreviaLocal = $state<string | null>(null);
  let posicionX = $state<number | undefined>(0.5);
  let posicionY = $state<number | undefined>(0.5);
  let elementoHtml = $state('');
  let textoElemento = $state('');
  let paginaUrl = $state('');

  let intentoGuardarPaso = $state(false);
  let erroresPaso = $state<ErroresValidacionPaso>({});
  let procesandoPaso = $state(false);
  let mensajePaso = $state('');
  let errorPaso = $state('');

  let textareaInstruccion = $state<HTMLTextAreaElement | null>(null);
  let inputArchivoCaptura = $state<HTMLInputElement | null>(null);
  let inputCapturaUrl = $state<HTMLInputElement | null>(null);
  let inputPosX = $state<HTMLInputElement | null>(null);
  let inputPosY = $state<HTMLInputElement | null>(null);
  let inputPaginaUrl = $state<HTMLInputElement | null>(null);

  function limpiarVistaPrevia(): void {
    if (vistaPreviaLocal) {
      URL.revokeObjectURL(vistaPreviaLocal);
      vistaPreviaLocal = null;
    }
  }

  onDestroy(() => {
    limpiarVistaPrevia();
  });

  function seleccionarArchivoCaptura(evento: Event): void {
    const entrada = evento.currentTarget as HTMLInputElement;
    const archivo = entrada.files?.[0] ?? null;
    limpiarVistaPrevia();
    archivoCaptura = archivo;
    errorPaso = '';
    if (archivo) {
      vistaPreviaLocal = URL.createObjectURL(archivo);
      if (erroresPaso.captura_url) {
        const resto = { ...erroresPaso };
        delete resto.captura_url;
        erroresPaso = resto;
      }
    }
  }

  function quitarArchivoSeleccionado(): void {
    limpiarVistaPrevia();
    archivoCaptura = null;
    if (inputArchivoCaptura) {
      inputArchivoCaptura.value = '';
    }
  }

  // Envío a revisión desde el editor
  let enviandoRevision = $state(false);
  let mensajeEnvio = $state('');
  let errorEnvio = $state('');

  let esAutorCreador = $derived(
    Boolean(
      tutorial &&
        sesion.perfil?.rol === 'Creador' &&
        sesion.perfil.id === tutorial.autor_id
    )
  );

  let puedeEditar = $derived(
    Boolean(esAutorCreador && tutorial?.estado === 'borrador')
  );

  function sincronizarFormularioTutorial(item: TutorialConCategoria): void {
    titulo = item.titulo;
    categoriaId = String(item.categoria_id);
    formato = item.formato;
    descripcion = item.descripcion ?? '';
  }

  async function cargarEditor(): Promise<void> {
    cargando = true;
    errorCarga = '';

    try {
      const [tut, listaCats] = await Promise.all([
        obtenerTutorialPorId(idTutorial),
        listarCategorias(),
      ]);

      categorias = listaCats;

      if (!tut) {
        tutorial = null;
        pasos = [];
        revisiones = [];
        return;
      }

      tutorial = tut;
      if (sesion.perfil?.id !== tut.autor_id) return;
      sincronizarFormularioTutorial(tut);

      const [listaPasos, listaRev] = await Promise.all([
        listarPasosTutorial(tut.id),
        listarRevisionesTutorial(tut.id),
      ]);

      pasos = listaPasos;
      revisiones = listaRev;
    } catch (err) {
      errorCarga = traducirErrorUsuario(
        err,
        'No se pudo cargar el editor del tutorial. Inténtelo nuevamente.'
      );
    } finally {
      cargando = false;
    }
  }

  onMount(() => {
    if (sesion.perfil?.rol === 'Creador') void cargarEditor();
    else cargando = false;
  });

  async function guardarDatosGenerales(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!tutorial || !puedeEditar) return;

    intentoGuardarDatos = true;
    mensajeDatos = '';
    errorDatos = '';

    if (titulo.trim() === '') {
      inputTituloBorrador?.focus();
      return;
    }

    if (categoriaId === '') {
      selectCategoriaBorrador?.focus();
      return;
    }

    guardandoDatos = true;

    try {
      const actualizado = await actualizarBorradorTutorial(tutorial.id, {
        titulo: titulo.trim(),
        descripcion: descripcion.trim() || null,
        formato,
        categoria_id: Number(categoriaId),
      });

      tutorial = actualizado;
      sincronizarFormularioTutorial(actualizado);
      intentoGuardarDatos = false;
      mensajeDatos = 'Datos generales del borrador actualizados correctamente.';
      onTutorialActualizado?.();
    } catch (err) {
      errorDatos = traducirErrorUsuario(
        err,
        'No se pudieron guardar los datos generales del borrador.'
      );
    } finally {
      guardandoDatos = false;
    }
  }

  function actualizarValidacionPasoEnVivo(): void {
    if (!intentoGuardarPaso) return;
    erroresPaso = validarDatosPaso({
      instruccion,
      captura_url: archivoCaptura ? '/capturas-tutoriales/0/pendiente.webp' : capturaUrl,
      posicion_x: posicionX,
      posicion_y: posicionY,
      pagina_url: paginaUrl,
    });
  }

  function enfocarPrimerErrorPaso(err: ErroresValidacionPaso): void {
    if (err.instruccion) {
      textareaInstruccion?.focus();
    } else if (err.captura_url) {
      (inputArchivoCaptura ?? inputCapturaUrl)?.focus();
    } else if (err.posicion_x) {
      inputPosX?.focus();
    } else if (err.posicion_y) {
      inputPosY?.focus();
    } else if (err.pagina_url) {
      inputPaginaUrl?.focus();
    }
  }

  function iniciarEdicionPaso(paso: PasoTutorial): void {
    quitarArchivoSeleccionado();
    pasoEditandoId = paso.id;
    instruccion = paso.instruccion;
    capturaUrl = paso.captura_url;
    posicionX = Number(paso.posicion_x);
    posicionY = Number(paso.posicion_y);
    elementoHtml = paso.elemento_html ?? '';
    textoElemento = paso.texto_elemento ?? '';
    paginaUrl = paso.pagina_url ?? '';
    intentoGuardarPaso = false;
    erroresPaso = {};
    mensajePaso = '';
    errorPaso = '';
    setTimeout(() => textareaInstruccion?.focus(), 0);
  }

  function limpiarFormularioPaso(): void {
    quitarArchivoSeleccionado();
    pasoEditandoId = null;
    instruccion = '';
    capturaUrl = '/icono-512.png';
    posicionX = 0.5;
    posicionY = 0.5;
    elementoHtml = '';
    textoElemento = '';
    paginaUrl = '';
    intentoGuardarPaso = false;
    erroresPaso = {};
  }

  async function guardarPaso(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!tutorial || !puedeEditar) return;

    intentoGuardarPaso = true;
    mensajePaso = '';
    errorPaso = '';

    const validacion = validarDatosPaso({
      instruccion,
      captura_url: archivoCaptura ? '/capturas-tutoriales/0/pendiente.webp' : capturaUrl,
      posicion_x: posicionX,
      posicion_y: posicionY,
      pagina_url: paginaUrl,
    });

    erroresPaso = validacion;

    if (Object.keys(validacion).length > 0) {
      enfocarPrimerErrorPaso(validacion);
      return;
    }

    procesandoPaso = true;

    try {
      let urlFinal = capturaUrl.trim();
      if (archivoCaptura) {
        urlFinal = await subirCapturaPaso(tutorial.id, archivoCaptura);
        capturaUrl = urlFinal;
        archivoCaptura = null;
        if (inputArchivoCaptura) {
          inputArchivoCaptura.value = '';
        }
      }

      const guardado = await guardarPasoTutorial(tutorial.id, pasoEditandoId, {
        instruccion,
        captura_url: urlFinal,
        posicion_x: Number(posicionX),
        posicion_y: Number(posicionY),
        elemento_html: elementoHtml.trim() || null,
        texto_elemento: textoElemento.trim() || null,
        pagina_url: paginaUrl.trim() || null,
      });
      pasos = [...pasos.filter((p) => p.id !== guardado.id), guardado].sort((a,b) => a.orden-b.orden);
      mensajePaso = `Se guardó el paso ${guardado.orden}.`;
      limpiarFormularioPaso();
    } catch (err) {
      errorPaso = traducirErrorUsuario(
        err,
        'No se pudo guardar el paso del tutorial.'
      );
    } finally {
      procesandoPaso = false;
    }
  }

  async function borrarPaso(paso: PasoTutorial): Promise<void> {
    if (!tutorial || !puedeEditar || procesandoPaso) return;

    procesandoPaso = true;
    mensajePaso = '';
    errorPaso = '';

    try {
      await eliminarPasoTutorial(tutorial.id, paso.id);
      pasos = pasos.filter((item) => item.id !== paso.id);
      if (pasoEditandoId === paso.id) {
        limpiarFormularioPaso();
      }
      mensajePaso = `El paso ${paso.orden} fue eliminado del borrador.`;
    } catch (err) {
      errorPaso = traducirErrorUsuario(
        err,
        'No se pudo eliminar el paso seleccionado.'
      );
    } finally {
      procesandoPaso = false;
    }
  }

  async function moverPaso(indice: number, desplazamiento: -1 | 1): Promise<void> {
    if (!tutorial || !puedeEditar || procesandoPaso) return;

    const destino = indice + desplazamiento;
    if (destino < 0 || destino >= pasos.length) return;

    const actual = pasos[indice];
    const vecino = pasos[destino];

    procesandoPaso = true;
    mensajePaso = '';
    errorPaso = '';

    try {
      await intercambiarOrdenPasos(tutorial.id, actual.id, vecino.id);
      pasos = await listarPasosTutorial(tutorial.id);
      mensajePaso = 'Se actualizó el orden de los pasos.';
    } catch (err) {
      errorPaso = traducirErrorUsuario(
        err,
        'No se pudo cambiar el orden de los pasos.'
      );
    } finally {
      procesandoPaso = false;
    }
  }

  async function enviarARevision(): Promise<void> {
    if (!tutorial || !puedeEditar || enviandoRevision) return;

    mensajeEnvio = '';
    errorEnvio = '';

    if (pasos.length === 0) {
      errorEnvio =
        'Agregue al menos un paso en este editor antes de enviar el tutorial a revisión.';
      textareaInstruccion?.focus();
      return;
    }

    enviandoRevision = true;

    try {
      const confirmado = await enviarTutorialRevision(tutorial.id);
      tutorial = { ...tutorial, ...confirmado };
      mensajeEnvio = `El tutorial «${tutorial.titulo}» fue enviado a revisión correctamente.`;
      onTutorialActualizado?.();
    } catch (err) {
      errorEnvio = traducirErrorUsuario(
        err,
        'No se pudo enviar el tutorial a revisión.'
      );
    } finally {
      enviandoRevision = false;
    }
  }
  const seccionesEditor = [
    { id: 'subtitulo-datos-borrador', nombre: 'Datos generales' },
    { id: 'subtitulo-pasos-editor', nombre: 'Pasos guardados' },
    { id: 'subtitulo-form-paso', nombre: 'Formulario de paso' },
    { id: 'subtitulo-enviar-revision', nombre: 'Enviar a revisión' },
  ];
</script>

<section class="editor-tutorial" aria-labelledby="titulo-principal">
  <div class="barra-acciones-vista">
    <div class="acciones-celda">
      <a class="enlace-boton boton-secundario" href="#/">Volver a la biblioteca</a>
      {#if tutorial}
        <a class="enlace-boton boton-secundario" href={`#/tutoriales/${tutorial.id}`}>
          Ver detalle del tutorial
        </a>
      {/if}
    </div>
  </div>

  {#if sesion.cargando || cargando}
    <p role="status" class="bloque-estado">
      Comprobando permisos y cargando el borrador del tutorial...
    </p>

  {:else if errorCarga}
    <div role="alert" class="bloque-alerta">
      <p class="mensaje-error">{errorCarga}</p>
      <button type="button" onclick={() => void cargarEditor()}>
        Reintentar carga
      </button>
    </div>

  {:else if !sesion.actual}
    <div role="status" class="bloque-estado">
      <p>Necesita iniciar sesión como Creador para editar sus borradores.</p>
      <p><a href="#/acceso">Ir a Acceso para iniciar sesión</a>.</p>
    </div>

  {:else if sesion.perfil?.rol !== 'Creador'}
    <div role="alert" class="bloque-alerta">
      <p class="mensaje-error">
        Acceso denegado: el Editor de tutorial es exclusivo para cuentas con rol Creador.
      </p>
      <p>Si desea evaluar entregas pendientes, diríjase a la <a href="#/revisiones">Bandeja de revisión</a>.</p>
    </div>

  {:else if !tutorial}
    <div role="status" class="bloque-estado">
      <p>El tutorial solicitado no existe o no pertenece a su cuenta.</p>
      <p>Regrese a <a href="#/">Mis tutoriales</a> o cree uno nuevo en <a href="#/nuevo">Nuevo tutorial</a>.</p>
    </div>

  {:else if !esAutorCreador}
    <div role="alert" class="bloque-alerta">
      <p class="mensaje-error">
        No tiene permiso para editar «{tutorial.titulo}» porque pertenece a otro autor.
      </p>
      <p>Puede consultarlo en <a href={`#/tutoriales/${tutorial.id}`}>Detalle del tutorial</a>.</p>
    </div>

  {:else if tutorial.estado !== 'borrador'}
    <div role="status" class="bloque-estado">
      {#if mensajeEnvio}
        <p class="mensaje-exito">{mensajeEnvio}</p>
      {/if}
      <p>
        El tutorial <strong>«{tutorial.titulo}»</strong> se encuentra en estado
        <strong>{nombreEstado(tutorial.estado)}</strong> y su edición está bloqueada.
      </p>
      <p>
        Solo se pueden modificar tutoriales propios en estado <strong>Borrador</strong>. Puede revisarlo en <a href={`#/tutoriales/${tutorial.id}`}>Detalle del tutorial</a>.
      </p>
    </div>

  {:else}
    {#if revisiones.length > 0 && revisiones[0].resultado === 'Devuelto'}
      <div class="mensaje-aviso" role="status">
        <p>
          <strong>Últimas observaciones de revisión (Devuelto):</strong>
          {revisiones[0].observaciones ?? 'Revise los pasos antes de volver a enviar.'}
        </p>
      </div>
    {/if}

    <div class="taller-editor">
      <nav aria-label="Secciones del borrador" class="indice-editor">
        <strong>{tutorial.titulo}</strong>
        <p>{mostrarFormato(tutorial.formato)} · {nombreEstado(tutorial.estado)}</p>
        {#each seccionesEditor as seccion}
          <button type="button" onclick={() => document.getElementById(seccion.id)?.focus()}>
            {seccion.nombre}
          </button>
        {/each}
      </nav>
      <div class="paneles-editor">
        <section class="bloque-seccion tarjeta-resumen" aria-labelledby="subtitulo-datos-borrador">
          <h2 id="subtitulo-datos-borrador" tabindex="-1">
            Datos generales
          </h2>

          <form
            onsubmit={guardarDatosGenerales}
            novalidate
            aria-labelledby="subtitulo-datos-borrador"
          >
            <div class="grupo-campo">
              <label for="editor-titulo">Título del tutorial (obligatorio)</label>
              <input
                bind:this={inputTituloBorrador}
                id="editor-titulo"
                name="titulo"
                type="text"
                bind:value={titulo}
                required
                aria-invalid={errorTituloBorrador ? 'true' : undefined}
                aria-describedby={errorTituloBorrador ? 'editor-titulo-error' : undefined}
              />
              {#if errorTituloBorrador}
                <p id="editor-titulo-error" class="mensaje-error" role="alert">
                  El título del borrador no puede quedar vacío.
                </p>
              {/if}
            </div>

            <div class="fila-dos-columnas">
              <div class="grupo-campo">
                <label for="editor-categoria">Categoría (obligatorio)</label>
                <select
                  bind:this={selectCategoriaBorrador}
                  id="editor-categoria"
                  name="categoria"
                  bind:value={categoriaId}
                  required
                  aria-invalid={errorCategoriaBorrador ? 'true' : undefined}
                  aria-describedby={errorCategoriaBorrador ? 'editor-categoria-error' : undefined}
                >
                  <option value="">Seleccione una categoría</option>
                  {#each categorias as cat (cat.id)}
                    <option value={String(cat.id)}>{cat.nombre}</option>
                  {/each}
                </select>
                {#if errorCategoriaBorrador}
                  <p id="editor-categoria-error" class="mensaje-error" role="alert">
                    Seleccione una categoría válida.
                  </p>
                {/if}
              </div>

              <div class="grupo-campo">
                <label for="editor-formato">Formato (obligatorio)</label>
                <select id="editor-formato" name="formato" bind:value={formato} required>
                  <option value="paso-a-paso">Paso a paso</option>
                  <option value="video">Video</option>
                  <option value="interactivo">Interactivo</option>
                </select>
              </div>
            </div>

            <div class="grupo-campo">
              <label for="editor-descripcion">Descripción o resumen (opcional)</label>
              <textarea
                id="editor-descripcion"
                name="descripcion"
                rows="3"
                bind:value={descripcion}
              ></textarea>
            </div>

            <button type="submit" disabled={guardandoDatos}>
              {guardandoDatos ? 'Guardando datos...' : 'Guardar datos del borrador'}
            </button>

            {#if mensajeDatos}
              <p role="status" class="mensaje-exito">{mensajeDatos}</p>
            {/if}

            {#if errorDatos}
              <p role="alert" class="mensaje-error">{errorDatos}</p>
            {/if}
          </form>
        </section>

        <section class="bloque-seccion" aria-labelledby="subtitulo-pasos-editor">
          <h2 id="subtitulo-pasos-editor" tabindex="-1">Pasos del borrador ({pasos.length})</h2>

          {#if mensajePaso}
            <p role="status" class="mensaje-exito">{mensajePaso}</p>
          {/if}

          {#if errorPaso}
            <p role="alert" class="mensaje-error">{errorPaso}</p>
          {/if}

          {#if pasos.length === 0}
            <p class="bloque-estado">
              Este borrador todavía no tiene pasos. Use el formulario de abajo para registrar al menos un paso antes de enviarlo a revisión.
            </p>
          {:else}
            <ol class="lista-pasos" role="list">
              {#each pasos as paso, idx (paso.id)}
                <li class="item-paso">
                  <p class="paso-encabezado">
                    <strong>Paso {idx + 1}:</strong> {paso.instruccion}
                  </p>
                  <MarcaCaptura
                    capturaUrl={paso.captura_url}
                    posicionX={Number(paso.posicion_x)}
                    posicionY={Number(paso.posicion_y)}
                    alt={`Captura guardada del paso ${idx + 1}: ${paso.instruccion}`}
                    editable={false}
                  />
                  <p class="texto-secundario url-ajustable">
                    Posición ({Number(paso.posicion_x).toFixed(2)}, {Number(paso.posicion_y).toFixed(2)})
                    {#if paso.elemento_html} · Elemento: <code>{paso.elemento_html}</code>{/if}
                    {#if paso.texto_elemento} («{paso.texto_elemento}»){/if}
                  </p>

                  <div class="acciones-celda">
                    <button
                      type="button"
                      class="boton-secundario"
                      disabled={procesandoPaso || idx === 0}
                      aria-label={`Subir paso ${idx + 1}`}
                      onclick={() => void moverPaso(idx, -1)}
                    >
                      Subir paso {idx + 1}
                    </button>

                    <button
                      type="button"
                      class="boton-secundario"
                      disabled={procesandoPaso || idx === pasos.length - 1}
                      aria-label={`Bajar paso ${idx + 1}`}
                      onclick={() => void moverPaso(idx, 1)}
                    >
                      Bajar paso {idx + 1}
                    </button>

                    <button
                      type="button"
                      class="boton-secundario"
                      disabled={procesandoPaso}
                      aria-label={`Editar paso ${idx + 1}`}
                      onclick={() => iniciarEdicionPaso(paso)}
                    >
                      Editar paso {idx + 1}
                    </button>

                    <button
                      type="button"
                      class="boton-peligro"
                      disabled={procesandoPaso}
                      aria-label={`Eliminar paso ${idx + 1}`}
                      onclick={() => void borrarPaso(paso)}
                    >
                      Eliminar paso {idx + 1}
                    </button>
                  </div>
                </li>
              {/each}
            </ol>
          {/if}
        </section>

        <section class="bloque-seccion tarjeta-resumen" aria-labelledby="subtitulo-form-paso">
          <h2 id="subtitulo-form-paso" tabindex="-1">
            {pasoEditandoId !== null
              ? 'Editar paso seleccionado'
              : 'Agregar nuevo paso al borrador'}
          </h2>

          <form
            onsubmit={guardarPaso}
            oninput={actualizarValidacionPasoEnVivo}
            novalidate
            aria-labelledby="subtitulo-form-paso"
          >
            <div class="grupo-campo">
              <label for="paso-instruccion">Instrucción del paso (obligatorio)</label>
              <textarea
                bind:this={textareaInstruccion}
                id="paso-instruccion"
                name="instruccion"
                rows="3"
                bind:value={instruccion}
                required
                aria-invalid={erroresPaso.instruccion ? 'true' : undefined}
                aria-describedby={erroresPaso.instruccion ? 'paso-instruccion-error' : undefined}
              ></textarea>
              {#if erroresPaso.instruccion}
                <p id="paso-instruccion-error" class="mensaje-error" role="alert">
                  {erroresPaso.instruccion}
                </p>
              {/if}
            </div>

            <div class="grupo-campo">
              <label for="paso-archivo-captura">Subir captura desde su equipo (PNG, JPG o WebP)</label>
              <input
                bind:this={inputArchivoCaptura}
                id="paso-archivo-captura"
                name="archivo_captura"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onchange={seleccionarArchivoCaptura}
              />
              {#if archivoCaptura}
                <p class="ayuda-campo">
                  Archivo listo para subir: <strong>{archivoCaptura.name}</strong>
                  <button
                    type="button"
                    class="boton-secundario"
                    disabled={procesandoPaso}
                    onclick={quitarArchivoSeleccionado}
                  >
                    Quitar archivo seleccionado
                  </button>
                </p>
              {/if}
            </div>

            <div class="grupo-campo">
              <label for="paso-captura">Ruta o URL de la captura (obligatorio si no sube archivo)</label>
              <span id="paso-captura-ayuda" class="ayuda-campo">
                Se llena automáticamente al subir una imagen, o puede usar una ruta existente como <code>/icono-512.png</code> o <code>https://...</code>
              </span>
              <input
                bind:this={inputCapturaUrl}
                id="paso-captura"
                name="captura_url"
                type="text"
                bind:value={capturaUrl}
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                required={!archivoCaptura}
                aria-invalid={erroresPaso.captura_url ? 'true' : undefined}
                aria-describedby={erroresPaso.captura_url
                  ? 'paso-captura-ayuda paso-captura-error'
                  : 'paso-captura-ayuda'}
              />
              {#if erroresPaso.captura_url}
                <p id="paso-captura-error" class="mensaje-error" role="alert">
                  {erroresPaso.captura_url}
                </p>
              {/if}
            </div>

            <div class="grupo-campo">
              <span class="ayuda-campo">
                Vista previa interactiva: haga clic o toque la captura para señalar dónde debe hacer clic el estudiante.
              </span>
              <MarcaCaptura
                capturaUrl={capturaUrl}
                vistaPreviaLocal={vistaPreviaLocal}
                posicionX={Number(posicionX ?? 0.5)}
                posicionY={Number(posicionY ?? 0.5)}
                alt="Vista previa de la captura del paso para señalar el punto"
                editable={true}
                onCambiarPosicion={(x, y) => {
                  posicionX = x;
                  posicionY = y;
                  actualizarValidacionPasoEnVivo();
                }}
              />
            </div>

            <div class="fila-dos-columnas">
              <div class="grupo-campo">
                <label for="paso-pos-x">Posición horizontal X entre 0 y 1 (obligatorio)</label>
                <input
                  bind:this={inputPosX}
                  id="paso-pos-x"
                  name="posicion_x"
                  type="number"
                  min="0"
                  max="1"
                  step="0.01"
                  bind:value={posicionX}
                  required
                  aria-invalid={erroresPaso.posicion_x ? 'true' : undefined}
                  aria-describedby={erroresPaso.posicion_x ? 'paso-posx-error' : undefined}
                />
                {#if erroresPaso.posicion_x}
                  <p id="paso-posx-error" class="mensaje-error" role="alert">
                    {erroresPaso.posicion_x}
                  </p>
                {/if}
              </div>

              <div class="grupo-campo">
                <label for="paso-pos-y">Posición vertical Y entre 0 y 1 (obligatorio)</label>
                <input
                  bind:this={inputPosY}
                  id="paso-pos-y"
                  name="posicion_y"
                  type="number"
                  min="0"
                  max="1"
                  step="0.01"
                  bind:value={posicionY}
                  required
                  aria-invalid={erroresPaso.posicion_y ? 'true' : undefined}
                  aria-describedby={erroresPaso.posicion_y ? 'paso-posy-error' : undefined}
                />
                {#if erroresPaso.posicion_y}
                  <p id="paso-posy-error" class="mensaje-error" role="alert">
                    {erroresPaso.posicion_y}
                  </p>
                {/if}
              </div>
            </div>

            <div class="fila-dos-columnas">
              <div class="grupo-campo">
                <label for="paso-elemento">Etiqueta HTML señalada (opcional)</label>
                <input
                  id="paso-elemento"
                  name="elemento_html"
                  type="text"
                  bind:value={elementoHtml}
                  autocorrect="off"
                  autocapitalize="none"
                  spellcheck="false"
                />
              </div>

              <div class="grupo-campo">
                <label for="paso-texto-elem">Texto visible del botón o control (opcional)</label>
                <input
                  id="paso-texto-elem"
                  name="texto_elemento"
                  type="text"
                  bind:value={textoElemento}
                />
              </div>
            </div>

            <div class="grupo-campo">
              <label for="paso-pagina">Dirección de la página del paso (opcional)</label>
              <input
                bind:this={inputPaginaUrl}
                id="paso-pagina"
                name="pagina_url"
                type="text"
                bind:value={paginaUrl}
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                aria-invalid={erroresPaso.pagina_url ? 'true' : undefined}
                aria-describedby={erroresPaso.pagina_url ? 'paso-pagina-error' : undefined}
              />
              {#if erroresPaso.pagina_url}
                <p id="paso-pagina-error" class="mensaje-error" role="alert">
                  {erroresPaso.pagina_url}
                </p>
              {/if}
            </div>

            <div class="acciones-celda">
              <button type="submit" disabled={procesandoPaso}>
                {procesandoPaso
                  ? 'Guardando paso...'
                  : pasoEditandoId !== null
                    ? 'Guardar cambios del paso'
                    : 'Agregar paso al borrador'}
              </button>

              {#if pasoEditandoId !== null}
                <button
                  type="button"
                  class="boton-secundario"
                  disabled={procesandoPaso}
                  onclick={limpiarFormularioPaso}
                >
                  Cancelar edición de paso
                </button>
              {/if}
            </div>

            {#if errorPaso}
              <p role="alert" class="mensaje-error">{errorPaso}</p>
            {/if}
          </form>
        </section>

        <section class="bloque-seccion tarjeta-resumen" aria-labelledby="subtitulo-enviar-revision">
          <h2 id="subtitulo-enviar-revision" tabindex="-1">Enviar a revisión</h2>
          <p class="texto-secundario">
            Cuando el borrador tenga título, categoría y al menos un paso completo, puede enviarlo a la Bandeja de revisión. Al enviarlo, la edición quedará bloqueada hasta recibir el dictamen de un Revisor.
          </p>

          <button
            type="button"
            disabled={enviandoRevision}
            onclick={() => void enviarARevision()}
          >
            {enviandoRevision
              ? 'Enviando a revisión...'
              : 'Enviar tutorial a revisión'}
          </button>

          {#if errorEnvio}
            <p role="alert" class="mensaje-error">{errorEnvio}</p>
          {/if}
        </section>
      </div>
    </div>
  {/if}
</section>