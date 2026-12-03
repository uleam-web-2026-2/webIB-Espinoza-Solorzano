<script lang="ts">
  import MarcaCaptura from './MarcaCaptura.svelte';
  import type { PasoTutorial } from './tipos';

  let {
    pasos,
    ocultarImagenes = false,
  }: {
    pasos: PasoTutorial[];
    ocultarImagenes?: boolean;
  } = $props();

  let indiceActual = $state(0);

  $effect(() => {
    if (pasos.length === 0) {
      indiceActual = 0;
    } else if (indiceActual >= pasos.length) {
      indiceActual = pasos.length - 1;
    }
  });

  let pasoActual = $derived(pasos[indiceActual] ?? null);

  function irAnterior(): void {
    if (indiceActual > 0) {
      indiceActual -= 1;
    }
  }

  function irSiguiente(): void {
    if (indiceActual < pasos.length - 1) {
      indiceActual += 1;
    }
  }
</script>

{#if pasoActual}
  <div class="visor-pasos">
    <div class="barra-visor-pasos">
      <p class="indicador-paso" aria-live="polite">
        Paso {indiceActual + 1} de {pasos.length}
      </p>

      <div class="acciones-celda">
        <button
          type="button"
          class="boton-secundario"
          disabled={indiceActual === 0}
          onclick={irAnterior}
        >
          Anterior
        </button>

        <button
          type="button"
          disabled={indiceActual >= pasos.length - 1}
          onclick={irSiguiente}
        >
          Siguiente
        </button>
      </div>
    </div>

    <article class="item-paso visor-paso-tarjeta">
      <p class="paso-encabezado">
        <strong>Paso {indiceActual + 1}:</strong> {pasoActual.instruccion}
      </p>

      <MarcaCaptura
        capturaUrl={pasoActual.captura_url}
        posicionX={Number(pasoActual.posicion_x)}
        posicionY={Number(pasoActual.posicion_y)}
        alt={`Captura del paso ${indiceActual + 1} de ${pasos.length}: ${pasoActual.instruccion}`}
        editable={false}
        ocultarImagen={ocultarImagenes}
      />

      {#if !ocultarImagenes}
        <ul class="paso-metadatos">
          <li>
            <strong>Punto señalado:</strong>
            <span class="texto-secundario">
              X: {Number(pasoActual.posicion_x).toFixed(2)}, Y: {Number(pasoActual.posicion_y).toFixed(2)}
            </span>
          </li>

          {#if pasoActual.elemento_html || pasoActual.texto_elemento}
            <li>
              <strong>Elemento indicado:</strong>
              {#if pasoActual.elemento_html}<code>{pasoActual.elemento_html}</code>{/if}
              {#if pasoActual.texto_elemento} «{pasoActual.texto_elemento}»{/if}
            </li>
          {/if}

          {#if pasoActual.pagina_url}
            <li>
              <strong>Página objetivo:</strong>
              <span class="url-ajustable">{pasoActual.pagina_url}</span>
            </li>
          {/if}
        </ul>
      {/if}
    </article>
  </div>
{/if}
