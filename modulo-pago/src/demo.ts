// Página independiente: escucha los eventos del contrato y permite
// cambiar los atributos monto, pedido y cupon para probar distintos casos.
import "./modulo-pago";

const pasarela = document.querySelector("#pasarela");
const lista = document.querySelector("#eventos");
const formEscenario = document.querySelector<HTMLFormElement>("#form-escenario");
const selectEscenario = document.querySelector<HTMLSelectElement>("#cfg-escenario");
const inputPedido = document.querySelector<HTMLInputElement>("#cfg-pedido");
const inputMonto = document.querySelector<HTMLInputElement>("#cfg-monto");
const inputCupon = document.querySelector<HTMLInputElement>("#cfg-cupon");

function aplicarAtributos(pedido: string, monto: string, cupon: string): void {
  if (!pasarela) return;
  pasarela.setAttribute("pedido", pedido.trim());
  pasarela.setAttribute("monto", monto.trim());
  pasarela.setAttribute("cupon", cupon.trim());
}

if (selectEscenario && inputPedido && inputMonto && inputCupon) {
  selectEscenario.addEventListener("change", () => {
    const [pedido, monto, cupon] = selectEscenario.value.split("|");
    inputPedido.value = pedido ?? "";
    inputMonto.value = monto ?? "0";
    inputCupon.value = cupon ?? "";
    aplicarAtributos(inputPedido.value, inputMonto.value, inputCupon.value);
  });
}

if (formEscenario && inputPedido && inputMonto && inputCupon) {
  formEscenario.addEventListener("submit", (evento) => {
    evento.preventDefault();
    aplicarAtributos(inputPedido.value, inputMonto.value, inputCupon.value);
  });
}

if (lista) {
  for (const nombre of ["pago-completado", "pago-rechazado"]) {
    document.addEventListener(nombre, (evento) => {
      const item = document.createElement("li");
      const detalle = (evento as CustomEvent).detail;
      item.textContent = nombre + ": " + JSON.stringify(detalle);
      lista.append(item);
    });
  }
}