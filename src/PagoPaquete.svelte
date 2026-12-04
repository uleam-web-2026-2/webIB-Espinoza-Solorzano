<script lang="ts">
  import { gastarCupon } from './cupon';
  import { traducirErrorUsuario } from './errores';
  import { cargarModuloPago } from './moduloPago';
  import {
    descargarPaqueteComprado,
    prepararPedidoPaquete,
    registrarPagoPaquete,
  } from './paquetes';
  import { sesion } from './sesion.svelte';
  import type { PaquetePractica, PedidoPaquete } from './tipos';

  let {
    paquete,
    pedidoInicial = null,
    cupon = '',
    llegada = null,
    onCuponGastado,
  }: {
    paquete: PaquetePractica;
    pedidoInicial?: PedidoPaquete | null;
    cupon?: string;
    llegada?: string | null;
    onCuponGastado?: () => void;
  } = $props();

  let pedido = $state<PedidoPaquete | null>(null);
  let estadoModulo = $state<'inicial' | 'cargando' | 'listo' | 'no-disponible'>('inicial');
  let preparandoPedido = $state(false);
  let confirmandoPago = $state(false);
  let descargando = $state(false);
  let avisoPago = $state('');
  let errorPago = $state('');
  let avisoDescarga = $state('');
  let errorDescarga = $state('');
  let intentoInicializado = false;

  $effect(() => {
    pedido = pedidoInicial;
  });

  function formatearDolares(valor: number): string {
    return `USD ${Number(valor).toFixed(2)}`;
  }

  async function inicializarCompra(): Promise<void> {
    if (!sesion.actual) return;

    preparandoPedido = true;
    errorPago = '';

    try {
      let actual = pedido;
      if (actual?.estado !== 'pagado') {
        actual = await prepararPedidoPaquete(paquete.id, llegada);
        pedido = actual;
      }

      if (actual.estado === 'pagado') {
        estadoModulo = 'listo';
        return;
      }

      estadoModulo = 'cargando';
      try {
        await cargarModuloPago();
        estadoModulo = 'listo';
      } catch (err) {
        console.warn(err);
        estadoModulo = 'no-disponible';
      }
    } catch (err) {
      errorPago = traducirErrorUsuario(
        err,
        'No se pudo preparar el pedido de este paquete.'
      );
      estadoModulo = 'no-disponible';
    } finally {
      preparandoPedido = false;
    }
  }

  $effect(() => {
    const haySesion = Boolean(sesion.actual);
    const idPaquete = paquete.id;
    void idPaquete;

    if (!haySesion) {
      intentoInicializado = false;
      estadoModulo = 'inicial';
      return;
    }

    if (pedido?.estado === 'pagado') {
      intentoInicializado = true;
      estadoModulo = 'listo';
      return;
    }

    if (!intentoInicializado) {
      intentoInicializado = true;
      void inicializarCompra();
    }
  });

  async function alCompletarPago(evento: Event): Promise<void> {
    if (confirmandoPago || !pedido) return;

    const detalle = (evento as CustomEvent<{
      pedido?: string;
      monto?: number;
      cupon?: string | null;
      referencia?: string;
    }>).detail;

    const esperado = `pedido-${pedido.id}`;
    if (!detalle || detalle.pedido !== esperado) return;

    confirmandoPago = true;
    errorPago = '';
    avisoPago = 'Pago aprobado. Registrando su compra en TutorHub...';

    try {
      const montoCobrado =
        typeof detalle.monto === 'number' && Number.isFinite(detalle.monto)
          ? detalle.monto
          : Number(pedido.monto_base);

      const estabaPagado = pedido.estado === 'pagado';
      const actualizado = await registrarPagoPaquete(
        pedido.id,
        montoCobrado,
        detalle.cupon ?? null,
        detalle.referencia ?? `SIM-${pedido.id}`,
        llegada
      );

      pedido = actualizado;
      if (!estabaPagado && actualizado.cupon) {
        gastarCupon();
        onCuponGastado?.();
      }

      avisoPago =
        `Compra registrada (${formatearDolares(actualizado.monto_pagado ?? montoCobrado)}). ` +
        `Referencia ${actualizado.referencia_pago}. Ya puede descargar su paquete.`;
    } catch (err) {
      if (detalle.cupon && pedido.estado === 'pendiente') {
        try {
          pedido = await prepararPedidoPaquete(paquete.id, llegada);
        } catch { /* Conservar el error de confirmación para el reintento. */ }
      }
      avisoPago = '';
      errorPago = traducirErrorUsuario(
        err,
        'El pago fue aprobado, pero no se pudo confirmar el pedido. Inténtelo nuevamente.'
      );
    } finally {
      confirmandoPago = false;
    }
  }

  function alRechazarPago(evento: Event): void {
    const detalle = (evento as CustomEvent<{ pedido?: string; motivo?: string }>).detail;
    if (pedido && detalle?.pedido && detalle.pedido !== `pedido-${pedido.id}`) {
      return;
    }
    errorPago = '';
    avisoPago =
      `${detalle?.motivo ?? 'El pago fue rechazado.'} ` +
      'Su pedido sigue en estado Pendiente; puede revisar los datos y reintentarlo.';
  }

  async function descargarMiPaquete(): Promise<void> {
    if (descargando) return;
    descargando = true;
    avisoDescarga = '';
    errorDescarga = '';

    try {
      const resultado = await descargarPaqueteComprado(paquete.id);
      avisoDescarga = `Descarga iniciada: ${resultado.nombreDescarga}.`;
    } catch (err) {
      errorDescarga = traducirErrorUsuario(
        err,
        'No se pudo autorizar o descargar el paquete.'
      );
    } finally {
      descargando = false;
    }
  }
</script>

<section class="bloque-seccion panel-paquete" aria-labelledby="titulo-paquete-practica">
  <h2 id="titulo-paquete-practica">Paquete de práctica descargable</h2>
  <p>Pago simulado para esta práctica. Utilice una tarjeta de prueba.</p>

  <p class="texto-secundario">
    La lectura de este tutorial es gratuita para todos. Si desea material complementario para practicar en su equipo, puede adquirir este paquete opcional.
  </p>

  <article class="tarjeta-resumen paquete-resumen" aria-labelledby="nombre-paquete">
    <h3 id="nombre-paquete">{paquete.titulo}</h3>
    <p>{paquete.descripcion}</p>

    <p class="paquete-incluye-titulo"><strong>Qué incluye este paquete:</strong></p>
    <ul class="lista-paquete-incluye">
      {#each paquete.incluye as elemento (elemento)}
        <li>{elemento}</li>
      {/each}
    </ul>

    <dl class="lista-metadatos">
      <div>
        <dt>Precio del paquete</dt>
        <dd><strong>{formatearDolares(pedido?.monto_base ?? paquete.costo)}</strong></dd>
      </div>
      <div>
        <dt>Archivo</dt>
        <dd>{paquete.nombre_descarga}</dd>
      </div>
      {#if pedido}
        <div>
          <dt>Estado de su pedido</dt>
          <dd>
            <span class="etiqueta-estado estado-pedido-{pedido.estado}">
              {pedido.estado === 'pagado' ? 'Pagado' : 'Pendiente'}
            </span>
          </dd>
        </div>
      {/if}
    </dl>
  </article>

  {#if !sesion.actual}
    <div class="bloque-estado">
      <p>Para adquirir o descargar este paquete necesita iniciar sesión con su cuenta.</p>
      <a class="enlace-boton" href="#/acceso">Iniciar sesión para adquirir este paquete</a>
    </div>
  {:else if pedido?.estado === 'pagado'}
    <div class="bloque-compra-pagada">
      <p class="mensaje-exito" role="status">
        Compra confirmada{#if pedido.referencia_pago} (Referencia {pedido.referencia_pago}){/if}. Su acceso a la descarga permanece habilitado en su cuenta.
      </p>

      <div class="acciones-celda">
        <button
          type="button"
          disabled={descargando}
          onclick={() => void descargarMiPaquete()}
        >
          {descargando ? 'Preparando descarga...' : 'Descargar mi paquete'}
        </button>
      </div>

      {#if avisoDescarga}
        <p role="status" class="mensaje-exito">{avisoDescarga}</p>
      {/if}
      {#if errorDescarga}
        <p role="alert" class="mensaje-error">{errorDescarga}</p>
      {/if}
    </div>
  {:else}
    {#if pedido?.primer_pago_disponible && cupon.trim().toUpperCase() === 'BIENVENIDA10'}
      <p class="mensaje-aviso" role="status">
        Tiene activo el cupón <strong>BIENVENIDA10</strong>; se aplicará automáticamente al calcular el total.
      </p>
    {/if}

    {#if preparandoPedido || estadoModulo === 'cargando'}
      <p role="status" class="bloque-estado">Cargando módulo de pago...</p>
    {:else if estadoModulo === 'no-disponible'}
      <div class="bloque-estado" role="status">
        <p>
          El pago no está disponible ahora. El tutorial sigue disponible de forma gratuita; puede intentarlo más tarde.
        </p>
        <button
          type="button"
          class="boton-secundario"
          onclick={() => void inicializarCompra()}
        >
          Reintentar carga del pago
        </button>
      </div>
    {:else if estadoModulo === 'listo' && pedido}
      <modulo-pago
        monto={Number(pedido.monto_base)}
        pedido={`pedido-${pedido.id}`}
        cupon={pedido.primer_pago_disponible ? cupon : ''}
        onpago-completado={alCompletarPago}
        onpago-rechazado={alRechazarPago}
      ></modulo-pago>
    {/if}

    {#if avisoPago}
      <p role="status" class="mensaje-aviso">{avisoPago}</p>
    {/if}
    {#if errorPago}
      <p role="alert" class="mensaje-error">{errorPago}</p>
    {/if}
  {/if}
</section>
