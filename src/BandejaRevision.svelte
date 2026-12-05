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

<section class="bandeja-revision" aria-labelledby="titulo-principal">
  <div class="barra-acciones-vista">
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
      <p>Regrese a la <a href="#/">biblioteca</a> para gestionar sus propios contenidos.</p>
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
          Puede consultar los tutoriales ya evaluados en la <a href="#/">biblioteca</a>.
        </p>
      </div>
    {:else}
      <section aria-labelledby="pendientes-bandeja">
        <h2 id="pendientes-bandeja">Tutoriales pendientes de revisión ({tutorialesEnRevision.length})</h2>
        <ul class="entregas-revision" role="list">
          {#each tutorialesEnRevision as item (item.id)}
            <li>
              <div>
                <p class="ficha-meta">{item.categorias?.nombre ?? 'Sin categoría'} · {mostrarFormato(item.formato)}</p>
                <h3>{item.titulo}</h3>
                <p class="fecha-entrega">
                  Enviado por: <strong>{item.autor?.nombre ?? 'Autor no disponible'}</strong>
                </p>
                <p class="fecha-entrega">
                  Fecha de envío: <time datetime={item.fecha_actualizacion ?? item.fecha_creacion}>{formatearFecha(item.fecha_actualizacion ?? item.fecha_creacion)}</time>
                </p>
              </div>
              <span class="etiqueta-estado estado-{item.estado}">{nombreEstado(item.estado)}</span>
              <a class="enlace-boton" href={`#/revisiones/${item.id}`} aria-label={`Revisar tutorial: ${item.titulo}`}>Revisar tutorial</a>
            </li>
          {/each}
        </ul>
      </section>
    {/if}
  {/if}
</section>
