<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Check from '@lucide/svelte/icons/check';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import X from '@lucide/svelte/icons/x';
  import {
    LARGO_MAXIMO_IDEA,
    solicitarSugerenciaTutorial,
    validarIdeaAsistente,
    type SugerenciaTutorial,
  } from './asistente';

  let {
    tituloActual = '',
    descripcionActual = '',
    onAplicar,
  }: {
    tituloActual?: string;
    descripcionActual?: string;
    onAplicar: (sugerencia: SugerenciaTutorial) => void;
  } = $props();

  let idea = $state('');
  let textareaIdea = $state<HTMLTextAreaElement | null>(null);

  let generando = $state(false);
  let errorValidacion = $state('');
  let errorAsistente = $state('');
  let mensajeEstado = $state('');

  let propuesta = $state<SugerenciaTutorial | null>(null);
  let confirmarReemplazo = $state(false);

  let tieneContenidoPrevio = $derived(
    tituloActual.trim() !== '' || descripcionActual.trim() !== ''
  );

  async function manejarGenerar(): Promise<void> {
    errorValidacion = '';
    errorAsistente = '';
    mensajeEstado = '';
    confirmarReemplazo = false;

    const validacion = validarIdeaAsistente(idea);
    if (validacion) {
      errorValidacion = validacion;
      textareaIdea?.focus();
      return;
    }

    generando = true;
    propuesta = null;

    try {
      propuesta = await solicitarSugerenciaTutorial(idea);
      mensajeEstado =
        'Propuesta lista. Revísala y pulsa «Aplicar al formulario» si deseas usarla.';
    } catch (err) {
      errorAsistente =
        err instanceof Error
          ? err.message
          : 'El asistente de IA no está disponible en este momento. Puedes completar y guardar el tutorial manualmente.';
    } finally {
      generando = false;
    }
  }

  function intentarAplicar(): void {
    if (!propuesta) return;

    if (tieneContenidoPrevio && !confirmarReemplazo) {
      confirmarReemplazo = true;
      return;
    }

    aplicarPropuesta();
  }

  function aplicarPropuesta(): void {
    if (!propuesta) return;

    onAplicar({
      titulo: propuesta.titulo,
      descripcion: propuesta.descripcion,
    });

    propuesta = null;
    confirmarReemplazo = false;
    mensajeEstado =
      'Sugerencia copiada al formulario. Falta elegir categoría y formato, y pulsar «Crear tutorial en borrador» para guardar.';
  }

  function cancelarReemplazo(): void {
    confirmarReemplazo = false;
  }

  function descartarPropuesta(): void {
    propuesta = null;
    confirmarReemplazo = false;
    mensajeEstado =
      'Propuesta descartada. Puedes ajustar tu idea o llenar el formulario manualmente.';
  }
</script>

<section class="asistente-ia" aria-labelledby="titulo-asistente-ia">
  <header class="cabecera-formulario-cuenta asistente-cabecera">
    <span class="icono-formulario-cuenta" aria-hidden="true">
      <Sparkles size={22} />
    </span>
    <div>
      <p class="asistente-etiqueta">Opcional · Solo redacta, no guarda</p>
      <h2 id="titulo-asistente-ia">Asistente de redacción con IA</h2>
    </div>
  </header>

  <p class="asistente-ayuda">
    Describe brevemente qué enseñarás para recibir una propuesta de
    <strong>título</strong> y <strong>descripción</strong>. Nada se guarda hasta
    confirmar el formulario principal.
  </p>

  <div class="asistente-campo">
    <label for="idea-asistente">¿Qué quieres enseñar en este tutorial?</label>
    <textarea
      bind:this={textareaIdea}
      id="idea-asistente"
      name="idea-asistente"
      rows="3"
      maxlength={LARGO_MAXIMO_IDEA}
      bind:value={idea}
      disabled={generando}
      placeholder="Ejemplo: Cómo crear una rama nueva en Git desde VS Code y subir cambios sin afectar main"
      aria-invalid={errorValidacion ? 'true' : undefined}
      aria-describedby={errorValidacion
        ? 'idea-asistente-ayuda idea-asistente-error'
        : 'idea-asistente-ayuda'}
    ></textarea>
    <p id="idea-asistente-ayuda" class="asistente-contador">
      {idea.trim().length} / {LARGO_MAXIMO_IDEA} caracteres
    </p>

    {#if errorValidacion}
      <p id="idea-asistente-error" class="asistente-error" role="alert">
        {errorValidacion}
      </p>
    {/if}
  </div>

  <div class="asistente-acciones">
    <button
      type="button"
      class="btn-asistente-primario"
      onclick={() => void manejarGenerar()}
      disabled={generando}
      aria-busy={generando ? 'true' : undefined}
    >
      <Sparkles size={16} aria-hidden="true" />
      <span>{generando ? 'Generando sugerencia...' : 'Generar sugerencia'}</span>
    </button>
  </div>

  {#if errorAsistente}
    <div class="asistente-alerta" role="alert">
      <p>{errorAsistente}</p>
    </div>
  {/if}

  {#if mensajeEstado}
    <p class="asistente-estado" role="status">{mensajeEstado}</p>
  {/if}

  {#if propuesta}
    <div class="asistente-propuesta" aria-labelledby="titulo-propuesta-ia">
      <h3 id="titulo-propuesta-ia">Propuesta sugerida</h3>
      <p class="asistente-propuesta-nota">
        Aplicar solo copia estos dos campos al formulario; todavía no guarda el
        borrador en TutorHub.
      </p>

      <dl class="asistente-lista">
        <dt>Título sugerido</dt>
        <dd>{propuesta.titulo}</dd>

        <dt>Descripción sugerida</dt>
        <dd>{propuesta.descripcion}</dd>
      </dl>

      {#if confirmarReemplazo}
        <div class="asistente-confirmacion" role="alert">
          <p>
            Ya escribiste contenido en el formulario. ¿Deseas reemplazar el
            título y la descripción actuales con esta propuesta?
          </p>
          <div class="asistente-acciones">
            <button
              type="button"
              class="btn-asistente-aplicar"
              onclick={aplicarPropuesta}
            >
              <Check size={16} aria-hidden="true" />
              <span>Sí, reemplazar contenido</span>
            </button>
            <button
              type="button"
              class="btn-asistente-secundario"
              onclick={cancelarReemplazo}
            >
              <X size={16} aria-hidden="true" />
              <span>Cancelar y conservar mi texto</span>
            </button>
          </div>
        </div>
      {:else}
        <div class="asistente-acciones">
          <button
            type="button"
            class="btn-asistente-aplicar"
            onclick={intentarAplicar}
          >
            <span>Aplicar al formulario</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            class="btn-asistente-secundario"
            onclick={descartarPropuesta}
          >
            <X size={16} aria-hidden="true" />
            <span>Descartar propuesta</span>
          </button>
        </div>
      {/if}
    </div>
  {/if}
</section>

<style>
  .asistente-ia {
    box-sizing: border-box;
    max-width: 100%;
    margin: 0 0 1.25rem 0;
    padding: clamp(1rem, 2.5vw, 1.5rem);
    border: 1px solid var(--biblioteca-linea, #dce0ef);
    border-radius: 0.75rem;
    background-color: var(--biblioteca-papel, #eef0fa);
    color: var(--biblioteca-tinta, #161932);
  }

  .asistente-cabecera {
    align-items: flex-start;
    margin-block-end: 0.75rem;
  }

  .asistente-etiqueta {
    margin: 0 0 0.25rem 0;
    font-size: 0.78rem;
    font-weight: 700;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: #4c2db8;
  }

  .asistente-ia h2 {
    margin: 0;
    font-size: clamp(1.12rem, 2.1vw, 1.38rem);
    font-weight: 730;
    line-height: 1.2;
    color: var(--biblioteca-tinta, #161932);
  }

  .asistente-ayuda {
    margin: 0 0 0.9rem 0;
    font-size: 0.92rem;
    color: #3f4663;
  }

  .asistente-campo {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    margin-bottom: 0.8rem;
  }

  .asistente-campo label {
    font-size: 0.92rem;
    font-weight: 650;
    color: var(--biblioteca-tinta, #161932);
  }

  .asistente-campo textarea {
    box-sizing: border-box;
    width: 100%;
    max-width: 100%;
    padding: 0.65rem 0.75rem;
    border: 1px solid #9aa2be;
    border-radius: 0.5rem;
    font: inherit;
    color: var(--biblioteca-tinta, #161932);
    background-color: #ffffff;
    resize: vertical;
  }

  .asistente-contador {
    margin: 0;
    font-size: 0.82rem;
    color: #474e6b;
  }

  .asistente-acciones {
    display: flex;
    flex-wrap: wrap;
    gap: 0.6rem;
    margin-top: 0.5rem;
  }

  .btn-asistente-primario,
  .btn-asistente-aplicar,
  .btn-asistente-secundario {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    min-height: 2.65rem;
    padding: 0.55rem 0.95rem;
    border-radius: 0.5rem;
    font: inherit;
    font-size: 0.93rem;
    font-weight: 650;
    line-height: 1.25;
    text-align: center;
    cursor: pointer;
    max-width: 100%;
  }

  .btn-asistente-primario {
    border: 1px solid var(--biblioteca-violeta, #7653e7);
    background-color: var(--biblioteca-violeta, #7653e7);
    color: #ffffff;
  }

  .btn-asistente-primario:hover:not(:disabled) {
    background-color: #5b38cc;
    border-color: #5b38cc;
  }

  .btn-asistente-aplicar {
    border: 2px solid #5234b7;
    background-color: var(--biblioteca-acento, #ded4ff);
    color: var(--biblioteca-tinta, #161932);
  }

  .btn-asistente-aplicar:hover:not(:disabled) {
    background-color: #cfc1ff;
    border-color: #392466;
  }

  .btn-asistente-secundario {
    border: 1px solid #5c6380;
    background-color: #ffffff;
    color: var(--biblioteca-tinta, #161932);
  }

  .btn-asistente-secundario:hover:not(:disabled) {
    background-color: var(--biblioteca-fondo, #f5f7fc);
  }

  .btn-asistente-primario:disabled,
  .btn-asistente-aplicar:disabled,
  .btn-asistente-secundario:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }

  .asistente-ia textarea:focus-visible,
  .btn-asistente-primario:focus-visible,
  .btn-asistente-aplicar:focus-visible,
  .btn-asistente-secundario:focus-visible {
    outline: 3px solid #0b57d0;
    outline-offset: 2px;
  }

  .asistente-error {
    margin: 0.25rem 0 0 0;
    font-size: 0.9rem;
    font-weight: 600;
    color: #991b1b;
  }

  .asistente-alerta {
    margin-top: 0.85rem;
    padding: 0.75rem;
    border: 1px solid #b91c1c;
    border-radius: 0.5rem;
    background-color: #fef2f2;
    color: #7f1d1d;
  }

  .asistente-alerta p {
    margin: 0;
  }

  .asistente-estado {
    margin: 0.85rem 0 0 0;
    padding: 0.65rem 0.75rem;
    border: 1px solid #166534;
    border-radius: 0.5rem;
    background-color: #f0fdf4;
    color: #14532d;
    font-size: 0.92rem;
  }

  .asistente-propuesta {
    margin-top: 1rem;
    padding: 0.95rem;
    border: 1px solid var(--biblioteca-linea, #dce0ef);
    border-inline-start: 4px solid var(--biblioteca-violeta, #7653e7);
    border-radius: 0.55rem;
    background-color: #ffffff;
  }

  .asistente-propuesta h3 {
    margin: 0 0 0.25rem 0;
    font-size: 1rem;
    font-weight: 700;
    color: var(--biblioteca-tinta, #161932);
  }

  .asistente-propuesta-nota {
    margin: 0 0 0.7rem 0;
    font-size: 0.86rem;
    color: #474e6b;
  }

  .asistente-lista {
    margin: 0 0 0.85rem 0;
  }

  .asistente-lista dt {
    font-size: 0.84rem;
    font-weight: 700;
    color: #474e6b;
    margin-top: 0.55rem;
  }

  .asistente-lista dd {
    margin: 0.2rem 0 0 0;
    color: var(--biblioteca-tinta, #161932);
    overflow-wrap: anywhere;
  }

  .asistente-confirmacion {
    margin-top: 0.8rem;
    padding: 0.75rem;
    border: 1px solid #b45309;
    border-radius: 0.5rem;
    background-color: #fffbeb;
    color: #78350f;
  }

  .asistente-confirmacion p {
    margin: 0 0 0.55rem 0;
    font-size: 0.92rem;
    font-weight: 600;
  }
</style>