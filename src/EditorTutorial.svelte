<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import ArrowDown from '@lucide/svelte/icons/arrow-down';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowUp from '@lucide/svelte/icons/arrow-up';
  import ClipboardCheck from '@lucide/svelte/icons/clipboard-check';
  import FileText from '@lucide/svelte/icons/file-text';
  import ListOrdered from '@lucide/svelte/icons/list-ordered';
  import PencilLine from '@lucide/svelte/icons/pencil-line';
  import Plus from '@lucide/svelte/icons/plus';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { actualizarBorradorOffline, leerBorradorOffline, type BorradorOffline } from './borradorOffline';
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
  import { esUrlExternaHttp, pasosSinEnlaceVideo } from './validaciones';
  import {
    actualizarBorradorTutorial,
    enviarTutorialRevision,
    listarCategorias,
    obtenerTutorialPorId,
    sincronizarBorradorOffline,
  } from './tutoriales';
  import type {
    Categoria,
    FormatoTutorial,
    PasoTutorial,
    Revision,
    TutorialConCategoria,
  } from './tipos';

  const CAPTURA_RESPALDO_VIDEO = '/icono-512.png';

  let {
    idTutorial,
    onTutorialActualizado,
  }: {
    idTutorial: number;
    onTutorialActualizado?: () => void;
  } = $props();

  let tutorial = $state.raw<TutorialConCategoria | null>(null);
  let categorias = $state.raw<Categoria[]>([]);
  let pasos = $state.raw<PasoTutorial[]>([]);
  let revisiones = $state.raw<Revision[]>([]);
  let cuentaEditor = $state<string | null>(null);
  let sinConexion = $state(!navigator.onLine);
  let desdeCopia = $state(false);
  let pendiente = $state(false);
  let sincronizando = $state(false);
  let conflicto = $state(false);
  let avisoSincronizacion = $state('');
  let cargaEditor = 0;
  let modoLocal = $derived(sinConexion || desdeCopia || pendiente);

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
  let capturaUrl = $state('');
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
  let detallesUrl = $state<HTMLDetailsElement>();
  let detallesTecnicos = $state<HTMLDetailsElement>();
  const seccionesEditor = [
    { clave: 'datos', id: 'editor-panel-datos', encabezado: 'subtitulo-datos-borrador', nombre: 'Datos', Icono: FileText },
    { clave: 'pasos', id: 'editor-panel-pasos', encabezado: 'subtitulo-pasos-editor', nombre: 'Pasos', Icono: ListOrdered },
    { clave: 'revision', id: 'editor-panel-revision', encabezado: 'subtitulo-enviar-revision', nombre: 'Revisión', Icono: ClipboardCheck },
  ] as const;
  type SeccionEditor = typeof seccionesEditor[number]['clave'];
  let seccionActiva = $state<SeccionEditor>('datos');
  let formularioPasoAbierto = $state(false);

  async function irASeccion(seccion: typeof seccionesEditor[number]): Promise<void> {
    if (seccionActiva === seccion.clave) return;
    seccionActiva = seccion.clave;
    await tick();
    const destino = seccion.clave === 'pasos' && formularioPasoAbierto
      ? 'subtitulo-form-paso'
      : seccion.encabezado;
    document.getElementById(destino)?.focus();
  }

  async function abrirFormularioPaso(): Promise<void> {
    seccionActiva = 'pasos';
    formularioPasoAbierto = true;
    await tick();
    textareaInstruccion?.focus();
  }

  async function mostrarListaPasos(): Promise<void> {
    formularioPasoAbierto = false;
    if (seccionActiva === 'pasos') {
      await tick();
      document.getElementById('subtitulo-pasos-editor')?.focus();
    }
  }

  function limpiarVistaPrevia(): void {
    if (vistaPreviaLocal) {
      URL.revokeObjectURL(vistaPreviaLocal);
      vistaPreviaLocal = null;
    }
  }

  onDestroy(() => {
    cargaEditor++;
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
        cuentaEditor === sesion.actual?.user.id &&
        ((sesion.perfil?.rol === 'Creador' && sesion.perfil.id === tutorial.autor_id) ||
          (desdeCopia && sesion.perfil === null && sesion.perfilSinConexion))
    )
  );

  let puedeEditar = $derived(
    Boolean(esAutorCreador && tutorial?.estado === 'borrador')
  );

  let esFormatoVideo = $derived(tutorial?.formato === 'video');
  let esFormatoInteractivo = $derived(tutorial?.formato === 'interactivo');
  let pasosFaltantesVideo = $derived(
    esFormatoVideo ? pasosSinEnlaceVideo(pasos) : []
  );

  function sincronizarFormularioTutorial(item: TutorialConCategoria): void {
    titulo = item.titulo;
    categoriaId = String(item.categoria_id);
    formato = item.formato;
    descripcion = item.descripcion ?? '';
  }

  function mostrarCopia(copia: BorradorOffline): void {
    tutorial = copia.tutorial;
    categorias = copia.categorias;
    pasos = copia.pasos;
    revisiones = copia.revisiones;
    pendiente = copia.pendiente;
    sincronizarFormularioTutorial(copia.tutorial);
  }

  async function guardarBase(recargar = false): Promise<void> {
    if (!tutorial || !cuentaEditor || !puedeEditar || modoLocal) return;
    const cuenta = cuentaEditor;
    const id = tutorial.id;
    // El guardado en línea también funciona si IndexedDB está deshabilitado.
    try {
      const vigente = recargar ? await obtenerTutorialPorId(id) : tutorial;
      if (!vigente || vigente.estado !== 'borrador' || vigente.autor_id !== sesion.perfil?.id ||
          cuenta !== sesion.actual?.user.id || id !== tutorial?.id) return;
      const pasosVigentes = recargar ? await listarPasosTutorial(id) : pasos;
      if (cuenta !== sesion.actual?.user.id || id !== tutorial?.id) return;
      tutorial = vigente;
      pasos = pasosVigentes;
      const base = { tutorial: vigente, categorias, pasos: pasosVigentes, revisiones, pendiente: false };
      await actualizarBorradorOffline(cuenta, id, (actual) => actual?.pendiente ? actual : base);
    } catch { /* Una consulta o un guardado local fallido no revierte la edición en línea. */ }
  }

  async function guardarCambioLocal(
    actualizar: (actual: BorradorOffline) => BorradorOffline,
  ): Promise<boolean> {
    const cuenta = cuentaEditor;
    const ciclo = cargaEditor;
    const borrador = tutorial;
    if (!cuenta || !borrador || !puedeEditar || sincronizando) return false;
    const base = { tutorial: borrador, categorias, pasos, revisiones, pendiente: false };
    const copia = await actualizarBorradorOffline(cuenta, borrador.id, (actual) => ({
      ...actualizar(actual ?? base),
      operacion: crypto.randomUUID(),
    }));
    if (ciclo !== cargaEditor || cuenta !== sesion.actual?.user.id) return false;
    desdeCopia = true;
    tutorial = copia.tutorial;
    pasos = copia.pasos;
    pendiente = copia.pendiente;
    return true;
  }

  async function sincronizarPendientes(): Promise<void> {
    const cuenta = cuentaEditor;
    const id = tutorial?.id;
    const ciclo = cargaEditor;
    if (!cuenta || id === undefined || cuenta !== sesion.actual?.user.id ||
        sesion.perfil?.rol !== 'Creador' || sesion.perfil.id !== tutorial?.autor_id ||
        !puedeEditar || !pendiente || sincronizando || guardandoDatos || procesandoPaso ||
        conflicto || !navigator.onLine) return;

    sincronizando = true;
    avisoSincronizacion = '';
    try {
      const copia = await actualizarBorradorOffline(cuenta, id, (actual) => {
        if (!actual) throw new Error('El borrador local ya no está disponible.');
        return actual.pendiente && !actual.operacion
          ? { ...actual, operacion: crypto.randomUUID() }
          : actual;
      });
      if (ciclo !== cargaEditor || cuenta !== sesion.actual?.user.id) return;
      if (!copia.pendiente || !copia.operacion) {
        mostrarCopia(copia);
        desdeCopia = false;
        return;
      }
      const resultado = await sincronizarBorradorOffline(copia.tutorial, copia.pasos, copia.operacion);
      if (resultado.estado === 'conflicto') {
        if (ciclo === cargaEditor) conflicto = true;
        return;
      }
      const aplicada = await actualizarBorradorOffline(cuenta, id, (actual) => {
        if (actual && actual.operacion !== copia.operacion) return actual;
        const { operacion: _operacion, ...guardada } = copia;
        return {
          ...guardada,
          tutorial: { ...resultado.tutorial, categorias: copia.tutorial.categorias },
          pasos: resultado.pasos,
          pendiente: false,
        };
      });
      if (ciclo !== cargaEditor || cuenta !== sesion.actual?.user.id) return;
      if (!aplicada.pendiente && pasoEditandoId !== null && pasoEditandoId < 0) {
        const orden = copia.pasos.find((paso) => paso.id === pasoEditandoId)?.orden;
        pasoEditandoId = aplicada.pasos.find((paso) => paso.orden === orden)?.id ?? null;
      }
      tutorial = aplicada.tutorial;
      pasos = aplicada.pasos;
      pendiente = aplicada.pendiente;
      desdeCopia = aplicada.pendiente;
      conflicto = aplicada.pendiente;
      if (!aplicada.pendiente) {
        mensajeDatos = mensajePaso = '';
        avisoSincronizacion = 'Cambios sincronizados con Supabase.';
        onTutorialActualizado?.();
      }
    } catch (err) {
      if (ciclo === cargaEditor) {
        avisoSincronizacion = traducirErrorUsuario(err, 'No se pudieron sincronizar los cambios guardados.');
      }
    } finally {
      if (ciclo === cargaEditor) sincronizando = false;
    }
  }

  async function cargarVersionServidor(): Promise<void> {
    const cuenta = cuentaEditor;
    const id = tutorial?.id;
    const autor = tutorial?.autor_id;
    const ciclo = cargaEditor;
    if (!cuenta || id === undefined || !conflicto || sincronizando || !navigator.onLine ||
        !confirm('¿Descartar la edición guardada en este dispositivo y cargar la versión del servidor?')) return;
    sincronizando = true;
    avisoSincronizacion = '';
    try {
      const local = await leerBorradorOffline(cuenta, id);
      const vigente = await obtenerTutorialPorId(id);
      if (!vigente || vigente.autor_id !== autor) throw new Error('El tutorial ya no está disponible.');
      const [listaPasos, listaCategorias, listaRevisiones] = await Promise.all([
        listarPasosTutorial(id), listarCategorias(), listarRevisionesTutorial(id),
      ]);
      if (ciclo !== cargaEditor || cuenta !== sesion.actual?.user.id) return;
      const copia = await actualizarBorradorOffline(cuenta, id, (actual) => {
        if (actual?.operacion !== local?.operacion) {
          throw new Error('La edición local cambió en otra pestaña.');
        }
        return {
          tutorial: vigente,
          pasos: listaPasos,
          categorias: listaCategorias,
          revisiones: listaRevisiones,
          pendiente: false,
        };
      });
      if (ciclo !== cargaEditor || cuenta !== sesion.actual?.user.id) return;
      mostrarCopia(copia);
      limpiarFormularioPaso();
      desdeCopia = false;
      conflicto = false;
      mensajeDatos = mensajePaso = '';
      avisoSincronizacion = 'Versión del servidor cargada.';
      onTutorialActualizado?.();
    } catch (err) {
      if (ciclo === cargaEditor) {
        avisoSincronizacion = traducirErrorUsuario(err, 'No se pudo cargar la versión del servidor.');
      }
    } finally {
      if (ciclo === cargaEditor) sincronizando = false;
    }
  }

  async function cargarEditor(): Promise<void> {
    const ciclo = ++cargaEditor;
    const cuenta = sesion.actual?.user.id ?? null;
    const perfil = sesion.perfil;
    cuentaEditor = cuenta;
    cargando = true;
    errorCarga = '';
    tutorial = null;
    pasos = [];
    revisiones = [];
    desdeCopia = false;
    pendiente = false;
    sincronizando = false;
    conflicto = false;
    avisoSincronizacion = '';
    limpiarFormularioPaso();
    mensajeDatos = errorDatos = mensajePaso = errorPaso = mensajeEnvio = errorEnvio = '';

    try {
      if (!cuenta || (perfil && perfil.rol !== 'Creador')) return;
      const copia = await leerBorradorOffline(cuenta, idTutorial).catch(() => undefined);
      if (ciclo !== cargaEditor || cuenta !== sesion.actual?.user.id) return;
      if (!navigator.onLine || sesion.perfilSinConexion) {
        if (copia && (!perfil || perfil.id === copia.tutorial.autor_id)) {
          desdeCopia = true;
          mostrarCopia(copia);
        } else {
          errorCarga = 'Abra este borrador con conexión una vez para poder editarlo sin conexión.';
        }
        return;
      }
      if (!perfil) return;
      if (copia?.pendiente && perfil.id === copia.tutorial.autor_id) {
        desdeCopia = true;
        mostrarCopia(copia);
        return;
      }
      const [tut, listaCats] = await Promise.all([
        obtenerTutorialPorId(idTutorial),
        listarCategorias(),
      ]);

      if (ciclo !== cargaEditor || cuenta !== sesion.actual?.user.id) return;
      categorias = listaCats;

      if (!tut) {
        tutorial = null;
        pasos = [];
        revisiones = [];
        return;
      }

      tutorial = tut;
      if (perfil.id !== tut.autor_id) return;
      sincronizarFormularioTutorial(tut);

      const [listaPasos, listaRev] = await Promise.all([
        listarPasosTutorial(tut.id),
        listarRevisionesTutorial(tut.id),
      ]);

      if (ciclo !== cargaEditor || cuenta !== sesion.actual?.user.id) return;
      pasos = listaPasos;
      revisiones = listaRev;
      await guardarBase();
    } catch (err) {
      if (ciclo !== cargaEditor) return;
      errorCarga = traducirErrorUsuario(
        err,
        'No se pudo cargar el editor del tutorial. Inténtelo nuevamente.'
      );
    } finally {
      if (ciclo === cargaEditor) cargando = false;
    }
  }

  onMount(() => {
    const actualizarConexion = () => { sinConexion = !navigator.onLine; };
    window.addEventListener('online', actualizarConexion);
    window.addEventListener('offline', actualizarConexion);
    return () => {
      window.removeEventListener('online', actualizarConexion);
      window.removeEventListener('offline', actualizarConexion);
    };
  });

  $effect(() => {
    const cuenta = sesion.actual?.user.id ?? null;
    const perfil = sesion.perfil;
    const perfilSinConexion = sesion.perfilSinConexion;
    if (sesion.cargando) return;
    untrack(() => {
      if (cuenta !== cuentaEditor || !tutorial ||
          (perfil && (perfil.rol !== 'Creador' || perfil.id !== tutorial.autor_id)) ||
          (!perfil && !perfilSinConexion)) {
        void cargarEditor();
      }
    });
  });

  $effect(() => {
    if (sesion.perfil?.rol === 'Creador' && pendiente && !sinConexion && !cargando &&
        !sesion.cargando && !guardandoDatos && !procesandoPaso) {
      untrack(() => void sincronizarPendientes());
    }
  });

  async function guardarDatosGenerales(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!tutorial || !puedeEditar || guardandoDatos || sincronizando) return;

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
      const datos = {
        titulo: titulo.trim(),
        descripcion: descripcion.trim() || null,
        formato,
        categoria_id: Number(categoriaId),
      };
      if (modoLocal) {
        const guardado = await guardarCambioLocal((actual) => ({
          ...actual,
          tutorial: {
            ...actual.tutorial,
            ...datos,
            categorias: actual.categorias.find((cat) => cat.id === datos.categoria_id) ?? actual.tutorial.categorias,
          },
          pendiente: true,
        }));
        if (guardado) {
          intentoGuardarDatos = false;
          mensajeDatos = 'Datos generales guardados en este dispositivo.';
        }
        return;
      }
      const actualizado = await actualizarBorradorTutorial(tutorial.id, datos);

      tutorial = actualizado;
      sincronizarFormularioTutorial(actualizado);
      intentoGuardarDatos = false;
      await guardarBase(true);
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
      captura_url: esFormatoVideo
        ? CAPTURA_RESPALDO_VIDEO
        : archivoCaptura
          ? '/capturas-tutoriales/0/pendiente.webp'
          : capturaUrl,
      posicion_x: posicionX,
      posicion_y: posicionY,
      pagina_url: paginaUrl,
      exigirEnlaceVideo: esFormatoVideo,
      exigirCaptura: esFormatoInteractivo,
    });
  }

  function enfocarPrimerErrorPaso(err: ErroresValidacionPaso): void {
    if (err.instruccion) {
      textareaInstruccion?.focus();
    } else if (esFormatoVideo && err.pagina_url) {
      inputPaginaUrl?.focus();
    } else if (err.captura_url) {
      if (detallesUrl) detallesUrl.open = true;
      inputCapturaUrl?.focus();
    } else if (err.posicion_x) {
      if (detallesTecnicos) detallesTecnicos.open = true;
      inputPosX?.focus();
    } else if (err.posicion_y) {
      if (detallesTecnicos) detallesTecnicos.open = true;
      inputPosY?.focus();
    } else if (err.pagina_url) {
      if (detallesTecnicos) detallesTecnicos.open = true;
      inputPaginaUrl?.focus();
    }
  }

  function confirmarCambioDePaso(): boolean {
    const paso = pasos.find(item => item.id === pasoEditandoId);
    const capturaGuardada =
      !esFormatoInteractivo && paso?.captura_url === CAPTURA_RESPALDO_VIDEO
        ? ''
        : (paso?.captura_url ?? '');
    const hayCambios = archivoCaptura !== null ||
      instruccion !== (paso?.instruccion ?? '') ||
      capturaUrl !== capturaGuardada ||
      posicionX !== Number(paso?.posicion_x ?? 0.5) ||
      posicionY !== Number(paso?.posicion_y ?? 0.5) ||
      elementoHtml !== (paso?.elemento_html ?? '') ||
      textoElemento !== (paso?.texto_elemento ?? '') ||
      paginaUrl !== (paso?.pagina_url ?? '');
    return !hayCambios || window.confirm('Hay cambios sin guardar en el paso abierto. ¿Quieres descartarlos y continuar?');
  }

  function agregarPaso(): void {
    if (pasoEditandoId !== null) {
      if (!confirmarCambioDePaso()) return;
      limpiarFormularioPaso();
      errorPaso = '';
    }
    void abrirFormularioPaso();
  }

  function iniciarEdicionPaso(paso: PasoTutorial): void {
    if (pasoEditandoId === paso.id) {
      void abrirFormularioPaso();
      return;
    }
    if (!confirmarCambioDePaso()) return;
    limpiarFormularioPaso();
    pasoEditandoId = paso.id;
    instruccion = paso.instruccion;
    capturaUrl =
      !esFormatoInteractivo && paso.captura_url === CAPTURA_RESPALDO_VIDEO
        ? ''
        : paso.captura_url;
    posicionX = Number(paso.posicion_x);
    posicionY = Number(paso.posicion_y);
    elementoHtml = paso.elemento_html ?? '';
    textoElemento = paso.texto_elemento ?? '';
    paginaUrl = paso.pagina_url ?? '';
    mensajePaso = '';
    errorPaso = '';
    void abrirFormularioPaso();
  }

  function limpiarFormularioPaso(): void {
    quitarArchivoSeleccionado();
    pasoEditandoId = null;
    instruccion = '';
    capturaUrl = '';
    posicionX = 0.5;
    posicionY = 0.5;
    elementoHtml = '';
    textoElemento = '';
    paginaUrl = '';
    intentoGuardarPaso = false;
    erroresPaso = {};
    if (detallesUrl) detallesUrl.open = false;
    if (detallesTecnicos) detallesTecnicos.open = false;
  }

  async function guardarPaso(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!tutorial || !puedeEditar || procesandoPaso || sincronizando) return;

    intentoGuardarPaso = true;
    mensajePaso = '';
    errorPaso = '';

    const validacion = validarDatosPaso({
      instruccion,
      captura_url: esFormatoVideo
        ? CAPTURA_RESPALDO_VIDEO
        : archivoCaptura
          ? '/capturas-tutoriales/0/pendiente.webp'
          : capturaUrl,
      posicion_x: posicionX,
      posicion_y: posicionY,
      pagina_url: paginaUrl,
      exigirEnlaceVideo: esFormatoVideo,
      exigirCaptura: esFormatoInteractivo,
    });

    erroresPaso = validacion;

    if (Object.keys(validacion).length > 0) {
      enfocarPrimerErrorPaso(validacion);
      return;
    }

    procesandoPaso = true;

    try {
      const urlCapturaBase =
        esFormatoVideo || (!esFormatoInteractivo && !archivoCaptura)
          ? (capturaUrl.trim() || CAPTURA_RESPALDO_VIDEO)
          : capturaUrl.trim();

      const datos = {
        instruccion: instruccion.trim(),
        captura_url: urlCapturaBase,
        posicion_x: Number(posicionX),
        posicion_y: Number(posicionY),
        elemento_html: elementoHtml.trim() || null,
        texto_elemento: textoElemento.trim() || null,
        pagina_url: paginaUrl.trim() || null,
      };
      if (modoLocal) {
        if (!esFormatoVideo && archivoCaptura) {
          errorPaso = 'La carga de archivos requiere conexión. Puede guardar el texto con la captura actual.';
          return;
        }
        const editando = pasoEditandoId;
        const guardado = await guardarCambioLocal((actual) => {
          const lista = actual.pasos;
          const previo = lista.find((paso) => paso.id === editando);
          if (editando !== null && !previo) {
            throw new Error('Este paso cambió en otra pestaña. Vuelva a abrir el borrador.');
          }
          const paso: PasoTutorial = {
            ...datos,
            tutorial_id: actual.tutorial.id,
            id: previo?.id ?? Math.min(0, ...lista.map((item) => item.id)) - 1,
            orden: previo?.orden ?? (lista.at(-1)?.orden ?? 0) + 1,
          };
          const pasosActualizados = previo
            ? lista.map((item) => item.id === previo.id ? paso : item)
            : [...lista, paso];
          return { ...actual, pasos: pasosActualizados, pendiente: true };
        });
        if (guardado) {
          mensajePaso = 'Paso guardado en este dispositivo.';
          limpiarFormularioPaso();
          await mostrarListaPasos();
        }
        return;
      }
      let urlFinal = urlCapturaBase;
      if (!esFormatoVideo && archivoCaptura) {
        urlFinal = await subirCapturaPaso(tutorial.id, archivoCaptura);
        capturaUrl = urlFinal;
        archivoCaptura = null;
        if (inputArchivoCaptura) {
          inputArchivoCaptura.value = '';
        }
      }

      const guardado = await guardarPasoTutorial(tutorial.id, pasoEditandoId, {
        ...datos,
        captura_url: urlFinal,
      });
      pasos = [...pasos.filter((p) => p.id !== guardado.id), guardado].sort((a,b) => a.orden-b.orden);
      await guardarBase(true);
      mensajePaso = `Se guardó el paso ${guardado.orden}.`;
      limpiarFormularioPaso();
      await mostrarListaPasos();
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
    if (!tutorial || !puedeEditar || procesandoPaso || modoLocal) return;
    if (!window.confirm(`¿Eliminar el paso ${paso.orden}? Esta acción no se puede deshacer.`)) return;

    procesandoPaso = true;
    mensajePaso = '';
    errorPaso = '';

    try {
      await eliminarPasoTutorial(tutorial.id, paso.id);
      pasos = pasos.filter((item) => item.id !== paso.id);
      await guardarBase(true);
      if (pasoEditandoId === paso.id) {
        limpiarFormularioPaso();
      }
      mensajePaso = `El paso ${paso.orden} fue eliminado del borrador.`;
      await mostrarListaPasos();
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
    if (!tutorial || !puedeEditar || procesandoPaso || modoLocal) return;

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
      await guardarBase(true);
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
    if (!tutorial || !puedeEditar || enviandoRevision || modoLocal) return;

    mensajeEnvio = '';
    errorEnvio = '';

    if (pasos.length === 0) {
      errorEnvio =
        'Agregue al menos un paso en este editor antes de enviar el tutorial a revisión.';
      return;
    }

    if (esFormatoVideo && pasosFaltantesVideo.length > 0) {
      errorEnvio = `En formato Video todos los pasos deben incluir un enlace web válido (https://...). Revise el paso ${pasosFaltantesVideo.join(', ')}.`;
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
</script>

<section class="editor-tutorial" aria-labelledby="titulo-principal">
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

  {:else if sesion.perfil?.rol !== 'Creador' && !esAutorCreador}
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
    {#if conflicto}
      <div class="mensaje-aviso" role="status">
        <p><strong>Conflicto:</strong> el borrador cambió en Supabase. Su edición sigue guardada en este dispositivo.</p>
        <button type="button" disabled={sinConexion || sincronizando} onclick={() => void cargarVersionServidor()}>
          Cargar versión del servidor
        </button>
      </div>
    {:else if sincronizando}
      <p class="mensaje-aviso" role="status">Sincronizando cambios guardados…</p>
    {:else if pendiente}
      <p class="mensaje-aviso" role="status"><strong>Pendiente:</strong> cambios guardados en este dispositivo.</p>
      {#if !sinConexion}
        <button type="button" onclick={() => void sincronizarPendientes()}>Reintentar sincronización</button>
      {/if}
    {:else if modoLocal}
      <p class="mensaje-aviso" role="status">Está editando una copia local del borrador.</p>
    {/if}
    {#if avisoSincronizacion}
      <p role="status">{avisoSincronizacion}</p>
    {/if}
    {@const ultimaRevision = revisiones[0]}
    {#if ultimaRevision?.resultado === 'Devuelto' || ultimaRevision?.resultado === 'Retirado'}
      <div class="mensaje-aviso" role="status">
        <p>
          <strong>{ultimaRevision.resultado === 'Retirado' ? 'Motivo de la baja:' : 'Últimas observaciones de revisión (Devuelto):'}</strong>
          {ultimaRevision.observaciones ?? 'Revise los pasos antes de volver a enviar.'}
        </p>
      </div>
    {/if}

    <div class="taller-editor">
      <header class="cabecera-editor">
        <div>
          <p class="estado-editor">{nombreEstado(tutorial.estado)} · {mostrarFormato(tutorial.formato)}</p>
          <h2>{tutorial.titulo}</h2>
        </div>
        <a href={`#/tutoriales/${tutorial.id}`}>Ver detalle del tutorial</a>
      </header>
      <div role="group" aria-label="Secciones del borrador" class="indice-editor">
        {#each seccionesEditor as seccion (seccion.clave)}
          <button type="button" aria-controls={seccion.id} aria-pressed={seccionActiva === seccion.clave}
            onclick={() => void irASeccion(seccion)}>
            <seccion.Icono size={18} aria-hidden="true" /> {seccion.nombre}
          </button>
        {/each}
      </div>
      <div class="paneles-editor">
        <section id="editor-panel-datos" class="panel-editor" hidden={seccionActiva !== 'datos'} aria-labelledby="subtitulo-datos-borrador">
          <h2 id="subtitulo-datos-borrador" tabindex="-1">
            Datos generales
          </h2>

          <form
            onsubmit={guardarDatosGenerales}
            novalidate
            aria-labelledby="subtitulo-datos-borrador"
          >
            <div class="grupo-campo">
              <label for="editor-titulo">Título del tutorial</label>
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
                <label for="editor-categoria">Categoría</label>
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
                <label for="editor-formato">Formato</label>
                <select id="editor-formato" name="formato" bind:value={formato} required>
                  <option value="paso-a-paso">Paso a paso</option>
                  <option value="video">Video</option>
                  <option value="interactivo">Interactivo</option>
                </select>
                {#if formato === 'video'}
                  <p class="ayuda-campo">
                    En formato Video, cada paso deberá incluir un enlace web obligatorio (https://...) para que el revisor lo verifique.
                  </p>
                {/if}
              </div>
            </div>

            <div class="grupo-campo">
              <label for="editor-descripcion">Descripción (opcional)</label>
              <textarea
                id="editor-descripcion"
                name="descripcion"
                rows="3"
                bind:value={descripcion}
              ></textarea>
            </div>

            <button type="submit" disabled={guardandoDatos || sincronizando}>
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

        <div id="editor-panel-pasos" hidden={seccionActiva !== 'pasos'}>
        <section class="panel-editor" hidden={formularioPasoAbierto} aria-labelledby="subtitulo-pasos-editor">
          <div class="cabecera-panel-editor">
            <h2 id="subtitulo-pasos-editor" tabindex="-1">Pasos del borrador ({pasos.length})</h2>
            <button type="button" class="accion-editor" disabled={procesandoPaso} onclick={agregarPaso}>
              <Plus size={18} aria-hidden="true" /> Agregar paso
            </button>
          </div>

          {#if mensajePaso}
            <p role="status" class="mensaje-exito">{mensajePaso}</p>
          {/if}

          {#if errorPaso}
            <p role="alert" class="mensaje-error">{errorPaso}</p>
          {/if}

          {#if pasos.length === 0}
            <p class="bloque-estado">
              {esFormatoVideo
                ? 'Agrega el primer paso con una instrucción y el enlace del video.'
                : esFormatoInteractivo
                  ? 'Agrega el primer paso con una instrucción y una captura.'
                  : 'Agrega el primer paso con una instrucción (la captura es opcional).'}
            </p>
          {:else}
            <ol class="lista-pasos" role="list">
              {#each pasos as paso, idx (paso.id)}
                <li class="item-paso">
                  <p class="paso-encabezado">
                    <strong>Paso {idx + 1}:</strong> {paso.instruccion}
                  </p>
                  {#if esFormatoVideo}
                    {#if esUrlExternaHttp(paso.pagina_url ?? '')}
                      <p class="ayuda-campo">
                        Enlace del video: <a href={paso.pagina_url?.trim()} target="_blank" rel="noopener noreferrer">{paso.pagina_url?.trim()}</a>
                      </p>
                    {:else}
                      <p class="mensaje-error" role="alert">
                        Falta un enlace de video válido (https://...) en este paso. Edítalo antes de enviar a revisión.
                      </p>
                    {/if}
                  {/if}
                  {#if !esFormatoVideo && paso.captura_url && paso.captura_url !== CAPTURA_RESPALDO_VIDEO}
                    <details class="opciones-paso">
                      <summary>Ver captura del paso {idx + 1}</summary>
                      {#if seccionActiva === 'pasos' && !formularioPasoAbierto}
                        <MarcaCaptura
                          capturaUrl={paso.captura_url}
                          posicionX={Number(paso.posicion_x)}
                          posicionY={Number(paso.posicion_y)}
                          alt={`Captura guardada del paso ${idx + 1}: ${paso.instruccion}`}
                          editable={false}
                        />
                      {/if}
                    </details>
                  {/if}

                  <div class="acciones-paso-editor">
                    <div class="gestion-paso-editor">
                      <button
                        type="button"
                        class="editar-paso-editor"
                        disabled={procesandoPaso}
                        aria-label={`Editar paso ${idx + 1}`}
                        onclick={() => iniciarEdicionPaso(paso)}
                      >
                        <PencilLine size={17} aria-hidden="true" /> Editar
                      </button>
                      <button
                        type="button"
                        class="eliminar-paso-editor"
                        disabled={procesandoPaso || modoLocal}
                        aria-label={`Eliminar paso ${idx + 1}`}
                        onclick={() => void borrarPaso(paso)}
                      >
                        <Trash2 size={17} aria-hidden="true" /> Eliminar
                      </button>
                    </div>
                    {#if pasos.length > 1}
                      <div class="orden-paso-editor" role="group" aria-label={`Orden del paso ${idx + 1}`}>
                        <button
                          type="button"
                          disabled={procesandoPaso || modoLocal || idx === 0}
                          aria-label={`Subir paso ${idx + 1}`}
                          onclick={() => void moverPaso(idx, -1)}
                        >
                          <ArrowUp size={17} aria-hidden="true" /> Subir
                        </button>
                        <button
                          type="button"
                          disabled={procesandoPaso || modoLocal || idx === pasos.length - 1}
                          aria-label={`Bajar paso ${idx + 1}`}
                          onclick={() => void moverPaso(idx, 1)}
                        >
                          <ArrowDown size={17} aria-hidden="true" /> Bajar
                        </button>
                      </div>
                    {/if}
                  </div>
                </li>
              {/each}
            </ol>
          {/if}
        </section>

        <section class="panel-editor" hidden={!formularioPasoAbierto} aria-labelledby="subtitulo-form-paso">
          <button type="button" class="boton-secundario regreso-editor" disabled={procesandoPaso} onclick={() => void mostrarListaPasos()}>
            <ArrowLeft size={16} aria-hidden="true" /> Volver a los pasos
          </button>
          <h2 id="subtitulo-form-paso" tabindex="-1">
            {pasoEditandoId !== null
              ? 'Editar paso'
              : 'Nuevo paso'}
          </h2>

          <form
            onsubmit={guardarPaso}
            oninput={actualizarValidacionPasoEnVivo}
            novalidate
            aria-labelledby="subtitulo-form-paso"
          >
            <div class="grupo-campo">
              <label for="paso-instruccion">Instrucción del paso</label>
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

            {#if esFormatoVideo}
              <div class="grupo-campo">
                <label for="paso-pagina">Enlace del video (obligatorio)</label>
                <span id="paso-pagina-ayuda" class="ayuda-campo">
                  Pega el enlace público del video (YouTube, Vimeo, Drive, etc.) con https://. El revisor lo comprobará antes de publicar.
                </span>
                <input
                  bind:this={inputPaginaUrl}
                  id="paso-pagina"
                  name="pagina_url"
                  type="url"
                  placeholder="https://www.youtube.com/watch?v=..."
                  bind:value={paginaUrl}
                  required
                  autocorrect="off"
                  autocapitalize="none"
                  spellcheck="false"
                  aria-invalid={erroresPaso.pagina_url ? 'true' : undefined}
                  aria-describedby={erroresPaso.pagina_url
                    ? 'paso-pagina-ayuda paso-pagina-error'
                    : 'paso-pagina-ayuda'}
                />
                {#if erroresPaso.pagina_url}
                  <p id="paso-pagina-error" class="mensaje-error" role="alert">
                    {erroresPaso.pagina_url}
                  </p>
                {/if}
              </div>
            {:else}
              <div class="grupo-campo">
                <label for="paso-archivo-captura">
                  {esFormatoInteractivo
                    ? 'Captura del paso (obligatoria — PNG, JPG o WebP)'
                    : 'Captura del paso (opcional — PNG, JPG o WebP)'}
                </label>
                <input
                  bind:this={inputArchivoCaptura}
                  id="paso-archivo-captura"
                  name="archivo_captura"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={modoLocal}
                  onchange={seleccionarArchivoCaptura}
                />
                {#if modoLocal}
                  <p class="ayuda-campo">Subir una captura nueva requiere conexión.</p>
                {/if}
                {#if archivoCaptura}
                    <button
                      type="button"
                      class="boton-secundario"
                      disabled={procesandoPaso}
                      onclick={quitarArchivoSeleccionado}
                    >
                      Quitar archivo
                    </button>
                {/if}
              </div>

              <details class="opciones-paso" bind:this={detallesUrl}>
                <summary>Usar una URL de imagen</summary>
                <div class="grupo-campo">
                <label for="paso-captura">Ruta o URL de la captura</label>
                <span id="paso-captura-ayuda" class="ayuda-campo">
                  Úsala si la imagen ya está disponible en una dirección web.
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
                  required={esFormatoInteractivo && !archivoCaptura}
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
              </details>

              {#if (capturaUrl.trim() || vistaPreviaLocal) && seccionActiva === 'pasos' && formularioPasoAbierto}
              <div class="grupo-campo">
                <MarcaCaptura
                  capturaUrl={capturaUrl}
                  vistaPreviaLocal={vistaPreviaLocal}
                  posicionX={Number(posicionX ?? 0.5)}
                  posicionY={Number(posicionY ?? 0.5)}
                  alt="Vista previa de la captura del paso para señalar el punto"
                  editable={true}
                  mostrarCoordenadas={false}
                  onCambiarPosicion={(x, y) => {
                    posicionX = x;
                    posicionY = y;
                    actualizarValidacionPasoEnVivo();
                  }}
                />
              </div>
              {/if}

              <details class="opciones-paso" bind:this={detallesTecnicos}>
                <summary>Detalles opcionales y ajuste de la marca</summary>
              <div class="fila-dos-columnas">
                <div class="grupo-campo">
                  <label for="paso-pos-x">Posición horizontal X (0 a 1)</label>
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
                  <label for="paso-pos-y">Posición vertical Y (0 a 1)</label>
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
              </details>
            {/if}

            <div class="acciones-celda">
              <button type="submit" disabled={procesandoPaso || sincronizando}>
                {procesandoPaso
                  ? 'Guardando paso...'
                  : pasoEditandoId !== null
                    ? 'Guardar cambios del paso'
                    : 'Agregar paso al borrador'}
              </button>

                <button
                  type="button"
                  class="boton-secundario"
                  disabled={procesandoPaso}
                  onclick={() => {
                    limpiarFormularioPaso();
                    errorPaso = '';
                    void mostrarListaPasos();
                  }}
                >
                  Cancelar
                </button>
            </div>

            {#if errorPaso}
              <p role="alert" class="mensaje-error">{errorPaso}</p>
            {/if}
          </form>
        </section>
        </div>

        <section id="editor-panel-revision" class="panel-editor panel-revision-editor" hidden={seccionActiva !== 'revision'} aria-labelledby="subtitulo-enviar-revision">
          <h2 id="subtitulo-enviar-revision" tabindex="-1">Enviar a revisión</h2>
          <dl class="resumen-envio-editor">
            <div><dt>Tutorial guardado</dt><dd>{tutorial.titulo}</dd></div>
            <div><dt>Pasos guardados</dt><dd>{pasos.length}</dd></div>
          </dl>
          <p class="texto-secundario">
            Se enviará la versión guardada. La edición se bloqueará mientras un revisor evalúa el tutorial.
          </p>

          {#if pasos.length === 0}
            <p>Agrega al menos un paso antes de enviar.</p>
            <button type="button" class="boton-secundario" onclick={agregarPaso}>
              <Plus size={18} aria-hidden="true" /> Agregar paso
            </button>
          {:else if esFormatoVideo && pasosFaltantesVideo.length > 0}
            <p role="alert" class="mensaje-error">
              Este tutorial tiene formato Video, pero falta un enlace web válido en el paso {pasosFaltantesVideo.join(', ')}. Agrégalo antes de enviar a revisión.
            </p>
            <button
              type="button"
              class="boton-secundario"
              onclick={() => void irASeccion(seccionesEditor[1])}
            >
              Ir a revisar los pasos
            </button>
          {:else}
            {#if modoLocal}
              <p>El envío requiere conexión y que el borrador esté sincronizado.</p>
            {/if}
            <button
              type="button"
              class="accion-editor"
              disabled={enviandoRevision || modoLocal || guardandoDatos || procesandoPaso}
              onclick={() => void enviarARevision()}
            >
              {enviandoRevision ? 'Enviando a revisión…' : 'Enviar tutorial a revisión'}
            </button>
          {/if}

          {#if errorEnvio}
            <p role="alert" class="mensaje-error">{errorEnvio}</p>
          {/if}
        </section>
      </div>
    </div>
  {/if}
</section>