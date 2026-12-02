<script lang="ts">
  import { onMount } from "svelte";

  const urlModulo = "https://tutorhub-modulo-pago.onrender.com/modulo-pago.js";
  const pedido = "demo-tutorhub";
  let carga = $state<"pendiente" | "lista" | "error">("pendiente");
  let resultado = $state("");

  async function cargar() {
    carga = "pendiente";
    try {
      await import(/* @vite-ignore */ urlModulo);
      carga = customElements.get("modulo-pago") ? "lista" : "error";
    } catch {
      carga = "error";
    }
  }

  function escucharPago(nodo: HTMLElement) {
    function aprobado(evento: Event) {
      const pago = (evento as CustomEvent).detail;
      if (pago?.pedido === pedido) {
        resultado = `Pago simulado aprobado por USD ${pago.monto.toFixed(2)}. Referencia ${pago.referencia}.`;
      }
    }
    function rechazado(evento: Event) {
      const pago = (evento as CustomEvent).detail;
      if (pago?.pedido === pedido) resultado = `Pago simulado rechazado. ${pago.motivo}`;
    }
    nodo.addEventListener("pago-completado", aprobado);
    nodo.addEventListener("pago-rechazado", rechazado);
    return { destroy() {
      nodo.removeEventListener("pago-completado", aprobado);
      nodo.removeEventListener("pago-rechazado", rechazado);
    } };
  }

  onMount(() => { void cargar(); });
</script>

<p>Los tutoriales son gratuitos. Este pedido permite practicar un pago con datos ficticios.</p>
{#if carga === "lista"}
  <p>Para probar la aprobación, usa <code>4242424242424242</code>. Para probar el rechazo, usa <code>4000000000000002</code>. Completa los campos con una fecha futura y el código de prueba <code>123</code>.</p>
  <modulo-pago use:escucharPago monto={10} {pedido} cupon="BIENVENIDA10"></modulo-pago>
{:else if carga === "error"}
  <p role="alert">No se pudo cargar el módulo de pago. Comprueba la conexión.</p>
  <button type="button" onclick={cargar}>Reintentar carga</button>
{:else}
  <p role="status">Cargando el módulo de pago…</p>
{/if}
<p role="status">{resultado}</p>
