<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import FileText from '@lucide/svelte/icons/file-text';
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
  <div class="visor-pasos" class:visor-con-indice={pasos.length > 1}>
    {#if pasos.length > 1}
      <nav class="indice-pasos-lector" aria-label="Índice de pasos">
        <ol role="list">
          {#each pasos as paso, indice (paso.id)}
            <li>
              <button
                type="button"
                aria-current={indice === indiceActual ? 'step' : undefined}
                aria-label={`Ir al paso ${indice + 1}: ${paso.instruccion}`}
                onclick={() => indiceActual = indice}
              >
                <span class="numero-indice">{indice + 1}</span>
                <span class="texto-indice">{paso.instruccion}</span>
              </button>
            </li>
          {/each}
        </ol>
      </nav>
    {/if}
    <article class="item-paso visor-paso-tarjeta">
      <header class="barra-visor-pasos">
        <div class="resumen-paso">
          <p class="indicador-paso">Paso {indiceActual + 1} de {pasos.length}</p>
          {#if pasos.length > 1}
            <progress class="progreso-pasos" value={indiceActual + 1} max={pasos.length} aria-hidden="true"></progress>
          {/if}
        </div>

        {#if pasos.length > 1}
          <div class="acciones-celda navegacion-pasos">
            <button
              type="button"
              class="boton-secundario"
              aria-disabled={indiceActual === 0}
              onclick={irAnterior}
            >
              <ArrowLeft size={16} /> Anterior
            </button>
            <button
              type="button"
              aria-disabled={indiceActual >= pasos.length - 1}
              onclick={irSiguiente}
            >
              Siguiente <ArrowRight size={16} />
            </button>
          </div>
        {/if}
      </header>

      <div class="lectura-paso" aria-live="polite" aria-atomic="true">
        {#key pasoActual.id}
          <p class="paso-encabezado">{pasoActual.instruccion}</p>
        {/key}
      </div>

      <MarcaCaptura
        capturaUrl={pasoActual.captura_url}
        posicionX={Number(pasoActual.posicion_x)}
        posicionY={Number(pasoActual.posicion_y)}
        alt={`Captura del paso ${indiceActual + 1} de ${pasos.length}: ${pasoActual.instruccion}`}
        editable={false}
        ocultarImagen={ocultarImagenes}
      />

      {#if !ocultarImagenes && (pasoActual.captura_url || pasoActual.elemento_html || pasoActual.texto_elemento || pasoActual.pagina_url)}
        <details class="referencias-paso">
          <summary><FileText size={16} /> Referencias del paso</summary>
          <ul class="paso-metadatos">
            {#if pasoActual.captura_url}
              <li>
                <strong>Punto señalado:</strong>
                <span class="texto-secundario">
                  X: {Number(pasoActual.posicion_x).toFixed(2)}, Y: {Number(pasoActual.posicion_y).toFixed(2)}
                </span>
              </li>
            {/if}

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
        </details>
      {/if}
    </article>
  </div>
{/if}
