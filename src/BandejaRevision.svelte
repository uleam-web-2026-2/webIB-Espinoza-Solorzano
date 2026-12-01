<script lang="ts">
  import { traducirErrorUsuario } from './errores';
  import { mostrarFormato, nombreEstado } from './estado';
  import { sesion } from './sesion.svelte';
  import { obtenerBandejaRevision } from './tutoriales';
  import type { TutorialConCategoria } from './tipos';

  let tutorialesEnRevision = $state<TutorialConCategoria[]>([]);
  let fechaCopia = $state<string | null>(null);
  let cargando = $state(false);
  let error = $state('');
  let consultado = $state(false);

  function formatearFecha(iso: string): string {
    const f = new Date(iso);
    if (Number.isNaN(f.getTime())) return iso;
    return f.toLocaleString('es-EC', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  async function cargarBandeja(): Promise<void> {
    cargando = true;
    error = '';

    try {
      const resultado = await obtenerBandejaRevision();
      tutorialesEnRevision = resultado.tutoriales;
      fechaCopia = resultado.fechaCopia;
    } catch (err) {
      error = traducirErrorUsuario(
        err,
        'No se pudo cargar la bandeja de revisión. Inténtelo nuevamente.'
      );
    } finally {
      cargando = false;
      consultado = true;
    }
  }

  $effect(() => {
    if (!sesion.cargando && sesion.perfil?.rol === 'Revisor' && !consultado) {
      void cargarBandeja();
    }
  });
</script>

<section class="bandeja-revision" aria-labelledby="titulo-bandeja">
  <div class="barra-acciones-vista">
    <h2 id="titulo-bandeja">Bandeja de revisión</h2>

    {#if sesion.perfil?.rol === 'Revisor'}
      <button
        type="button"
        class="boton-secundario"
        disabled={cargando}
        onclick={() => void cargarBandeja()}
      >
        {cargando ? 'Actualizando...' : 'Actualizar bandeja'}
      </button>
    {/if}
  </div>

  {#if sesion.cargando}
    <p role="status" class="bloque-estado">
      Comprobando permisos de Revisor...
    </p>

  {:else if !sesion.actual}
    <div role="status" class="bloque-estado">
      <p>La Bandeja de revisión requiere iniciar sesión con una cuenta de rol <strong>Revisor</strong>.</p>
      <p><a href="#/acceso">Ir a Acceso para iniciar sesión</a>.</p>
    </div>

  {:else if sesion.perfil?.rol !== 'Revisor'}
    <div role="alert" class="bloque-alerta">
      <p class="mensaje-error">
        Acceso restringido: su cuenta tiene rol {sesion.perfil?.rol ?? 'sin asignar'} y esta bandeja es exclusiva para el rol Revisor.
      </p>
      <p>Regrese a <a href="#/">Mis tutoriales</a> para gestionar sus propios contenidos.</p>
    </div>

  {:else if cargando}
    <p role="status" class="bloque-estado">
      Cargando tutoriales enviados a revisión...
    </p>

  {:else if error}
    <div role="alert" class="bloque-alerta">
      <p class="mensaje-error">{error}</p>
      <button type="button" onclick={() => void cargarBandeja()}>
        Reintentar carga
      </button>
    </div>

  {:else}
    {#if fechaCopia}
      <p role="status" class="mensaje-aviso">
        Mostrando una copia guardada sin conexión el {formatearFecha(fechaCopia)}.
      </p>
    {/if}

    {#if tutorialesEnRevision.length === 0}
      <div role="status" class="bloque-estado">
        <p>
          No hay tutoriales pendientes en estado «En revisión» en este momento.
        </p>
        <p>
          Puede consultar los tutoriales ya evaluados en <a href="#/">Mis tutoriales</a>.
        </p>
      </div>
    {:else}
      <p class="texto-secundario">
        Seleccione un tutorial para inspeccionar sus pasos y emitir un dictamen de aprobación o devolución con observaciones.
      </p>

      <div
        class="tabla-contenedor"
        role="region"
        aria-labelledby="caption-bandeja"
      >
        <table>
          <caption id="caption-bandeja">
            Tutoriales pendientes de revisión ({tutorialesEnRevision.length})
          </caption>

          <thead>
            <tr>
              <th scope="col">Título</th>
              <th scope="col">Categoría</th>
              <th scope="col">Formato</th>
              <th scope="col">Fecha de envío</th>
              <th scope="col">Estado</th>
              <th scope="col">Evaluación</th>
            </tr>
          </thead>

          <tbody>
            {#each tutorialesEnRevision as item (item.id)}
              <tr>
                <th scope="row" data-label="Título">{item.titulo}</th>
                <td data-label="Categoría">
                  {item.categorias?.nombre ?? 'Sin categoría'}
                </td>
                <td data-label="Formato">{mostrarFormato(item.formato)}</td>
                <td data-label="Fecha de envío">
                  {formatearFecha(item.fecha_actualizacion ?? item.fecha_creacion)}
                </td>
                <td data-label="Estado">
                  <span class="etiqueta-estado estado-{item.estado}">
                    {nombreEstado(item.estado)}
                  </span>
                </td>
                <td data-label="Evaluación">
                  <a
                    class="enlace-boton"
                    href={`#/revisiones/${item.id}`}
                    aria-label={`Revisar tutorial: ${item.titulo}`}
                  >
                    Revisar tutorial
                  </a>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/if}
</section>
