<script lang="ts">
  import { onDestroy } from 'svelte';
  import { resolverUrlCaptura } from './capturas';
  import { traducirErrorUsuario } from './errores';

  let {
    capturaUrl = '',
    vistaPreviaLocal = null,
    posicionX = 0.5,
    posicionY = 0.5,
    alt,
    editable = false,
    mostrarCoordenadas = true,
    ocultarImagen = false,
    onCambiarPosicion,
  }: {
    capturaUrl?: string;
    vistaPreviaLocal?: string | null;
    posicionX?: number;
    posicionY?: number;
    alt: string;
    editable?: boolean;
    mostrarCoordenadas?: boolean;
    ocultarImagen?: boolean;
    onCambiarPosicion?: (x: number, y: number) => void;
  } = $props();

  let urlEfectiva = $state<string | null>(null);
  let cargando = $state(false);
  let errorImagen = $state('');
  let imagenEl = $state<HTMLImageElement | null>(null);

  let revocarActual: (() => void) | undefined;
  let generacion = 0;

  function acotar(valor: number): number {
    if (!Number.isFinite(valor)) return 0.5;
    return Math.min(1, Math.max(0, Math.round(valor * 10000) / 10000));
  }

  let xSeguro = $derived(acotar(Number(posicionX)));
  let ySeguro = $derived(acotar(Number(posicionY)));

  function limpiarRevocacion(): void {
    if (revocarActual) {
      revocarActual();
      revocarActual = undefined;
    }
  }

  async function cargarFuente(): Promise<void> {
    const ciclo = ++generacion;
    limpiarRevocacion();
    errorImagen = '';

    if (ocultarImagen) {
      urlEfectiva = null;
      cargando = false;
      return;
    }

    if (vistaPreviaLocal) {
      urlEfectiva = vistaPreviaLocal;
      cargando = false;
      return;
    }

    if (!capturaUrl || capturaUrl.trim() === '') {
      urlEfectiva = null;
      cargando = false;
      return;
    }

    cargando = true;
    try {
      const resultado = await resolverUrlCaptura(capturaUrl);
      if (ciclo !== generacion) {
        resultado.revocar?.();
        return;
      }
      revocarActual = resultado.revocar;
      urlEfectiva = resultado.url;
      if (!resultado.url) {
        errorImagen = 'La ruta de la captura no es válida.';
      }
    } catch (err) {
      if (ciclo !== generacion) return;
      urlEfectiva = null;
      errorImagen = traducirErrorUsuario(
        err,
        'No se pudo cargar la captura de este paso.'
      );
    } finally {
      if (ciclo === generacion) {
        cargando = false;
      }
    }
  }

  $effect(() => {
    void capturaUrl;
    void vistaPreviaLocal;
    void ocultarImagen;
    void cargarFuente();
  });

  onDestroy(() => {
    ++generacion;
    limpiarRevocacion();
  });

  function actualizarDesdeCoordenadasCliente(clientX: number, clientY: number): void {
    if (!editable || !imagenEl || !onCambiarPosicion) return;
    const rect = imagenEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nuevaX = acotar((clientX - rect.left) / rect.width);
    const nuevaY = acotar((clientY - rect.top) / rect.height);
    onCambiarPosicion(nuevaX, nuevaY);
  }

  function alHacerClic(evento: MouseEvent): void {
    if (!editable || (evento.detail === 0 && evento.clientX === 0 && evento.clientY === 0)) {
      return;
    }
    actualizarDesdeCoordenadasCliente(evento.clientX, evento.clientY);
  }

  function alPulsarTecla(evento: KeyboardEvent): void {
    if (!editable || !onCambiarPosicion) return;
    const delta = evento.shiftKey ? 0.05 : 0.02;
    let nuevaX = xSeguro;
    let nuevaY = ySeguro;

    if (evento.key === 'ArrowLeft') nuevaX = acotar(xSeguro - delta);
    else if (evento.key === 'ArrowRight') nuevaX = acotar(xSeguro + delta);
    else if (evento.key === 'ArrowUp') nuevaY = acotar(ySeguro - delta);
    else if (evento.key === 'ArrowDown') nuevaY = acotar(ySeguro + delta);
    else return;

    evento.preventDefault();
    onCambiarPosicion(nuevaX, nuevaY);
  }

  function alFallarImagen(): void {
    errorImagen = 'No se pudo mostrar la imagen de este paso.';
  }
</script>

<div class="captura-visual">
  {#if ocultarImagen}
    <p class="bloque-estado">
      La captura visual requiere conexión a internet; la instrucción del paso sigue disponible.
    </p>
  {:else if cargando}
    <p role="status" class="bloque-estado">Cargando captura del paso...</p>
  {:else if errorImagen}
    <div role="alert" class="bloque-alerta">
      <p class="mensaje-error">{errorImagen}</p>
      {#if !vistaPreviaLocal && capturaUrl.trim() !== ''}
        <button type="button" class="boton-secundario" onclick={() => void cargarFuente()}>
          Reintentar imagen
        </button>
      {/if}
    </div>
  {:else if !urlEfectiva}
    <p class="bloque-estado">
      Este paso no tiene captura asociada; siga la instrucción escrita.
    </p>
  {:else if editable}
    <button
      type="button"
      class="marco-captura marco-editable"
      aria-label={`Área interactiva de captura. Punto actual en horizontal ${Math.round(xSeguro * 100)} por ciento y vertical ${Math.round(ySeguro * 100)} por ciento. Haga clic para mover el punto o use las teclas de flecha.`}
      onclick={alHacerClic}
      onkeydown={alPulsarTecla}
    >
      <img
        bind:this={imagenEl}
        class="imagen-captura"
        src={urlEfectiva}
        {alt}
        draggable="false"
        onerror={alFallarImagen}
      />
      <span
        class="marca-clic"
        style={`left: ${(xSeguro * 100).toFixed(2)}%; top: ${(ySeguro * 100).toFixed(2)}%;`}
        aria-hidden="true"
      >
        <span class="marca-clic-centro"></span>
      </span>
    </button>
    <p class="ayuda-campo">
      <span class:visually-hidden={!mostrarCoordenadas} aria-live="polite">
        Punto señalado: X {xSeguro.toFixed(2)} ({Math.round(xSeguro * 100)}%), Y {ySeguro.toFixed(2)} ({Math.round(ySeguro * 100)}%).
      </span>
      Selecciona un punto en la imagen o mueve la marca con las flechas del teclado.
    </p>
  {:else}
    <div class="marco-captura">
      <img
        bind:this={imagenEl}
        class="imagen-captura"
        src={urlEfectiva}
        {alt}
        onerror={alFallarImagen}
      />
      <span
        class="marca-clic"
        style={`left: ${(xSeguro * 100).toFixed(2)}%; top: ${(ySeguro * 100).toFixed(2)}%;`}
        aria-hidden="true"
      >
        <span class="marca-clic-centro"></span>
      </span>
    </div>
  {/if}
</div>
