import { LitElement, css, html, type PropertyValues } from "lit";

// Microfrontend de pago de TutorHub: componente web hecho con Lit.
// Contrato público (documentado en LEEME.md):
//   Atributos (entrada): monto, pedido, cupon
//   Eventos (salida):    pago-completado, pago-rechazado
// La pasarela es SIMULADA: no se conecta a ningún banco ni cobra dinero real.

const APROBADA = "4242424242424242";
const RECHAZADA = "4000000000000002";

// Cupones configurables (código en mayúsculas -> porcentaje de descuento).
export const CUPONES: Record<string, number> = {
  BIENVENIDA10: 10,
  TUTOR20: 20,
  ESTUDIANTE15: 15,
};

type Estado = "listo" | "procesando" | "aprobado" | "rechazado";

export interface PagoCompletado {
  pedido: string;
  monto: number;
  cupon: string | null;
  referencia: string;
}

export interface PagoRechazado {
  pedido: string;
  motivo: string;
}

function dinero(valor: number): string {
  const seguro = Number.isFinite(valor) && valor >= 0 ? valor : 0;
  return seguro.toLocaleString("es-EC", {
    style: "currency",
    currency: "USD",
  });
}

export class ModuloPago extends LitElement {
  static properties = {
    monto: { type: Number },
    pedido: { type: String },
    cupon: { type: String },
    estado: { state: true },
    errores: { state: true },
    mensaje: { state: true },
  };

  declare monto: number;
  declare pedido: string;
  declare cupon: string;
  declare estado: Estado;
  declare errores: Record<string, string>;
  declare mensaje: string;

  constructor() {
    super();
    this.monto = 0;
    this.pedido = "";
    this.cupon = "";
    this.estado = "listo";
    this.errores = {};
    this.mensaje = "";
  }

  // Si cambia el pedido o el monto desde la app anfitriona, se reinicia el estado.
  protected override updated(cambiadas: PropertyValues): void {
    const cambioPedido =
      cambiadas.has("pedido") && cambiadas.get("pedido") !== undefined;
    const cambioMonto =
      cambiadas.has("monto") && cambiadas.get("monto") !== undefined;

    if (cambioPedido || (cambioMonto && this.estado === "aprobado")) {
      this.estado = "listo";
      this.errores = {};
      this.mensaje = "";
    }
  }

  private get montoSeguro(): number {
    return Number.isFinite(this.monto) && this.monto > 0
      ? Math.round(this.monto * 100) / 100
      : 0;
  }

  private get cuponValido(): string | null {
    const codigo = (this.cupon ?? "").trim().toUpperCase();
    return codigo in CUPONES ? codigo : null;
  }

  private get porcentajeDescuento(): number {
    const codigo = this.cuponValido;
    return codigo ? CUPONES[codigo] : 0;
  }

  private get descuento(): number {
    const codigo = this.cuponValido;
    if (codigo === null) return 0;
    return Math.round(this.montoSeguro * CUPONES[codigo]) / 100;
  }

  private get total(): number {
    return Math.max(
      0,
      Math.round((this.montoSeguro - this.descuento) * 100) / 100
    );
  }

  // Limpia cualquier espacio o letra y deja máximo 16 dígitos seguidos.
  private formatearNumero(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    input.value = input.value.replace(/\D/g, "").slice(0, 16);
  }

  // Inserta "/" automáticamente tras los 2 dígitos del mes sin trabar el borrado.
  private formatearVencimiento(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const tipo = (evento as InputEvent).inputType ?? "";
    const borrando = tipo.startsWith("delete");
    const digitos = input.value.replace(/\D/g, "").slice(0, 4);

    if (digitos.length > 2) {
      input.value = `${digitos.slice(0, 2)}/${digitos.slice(2)}`;
    } else if (digitos.length === 2 && !borrando) {
      input.value = `${digitos}/`;
    } else {
      input.value = digitos;
    }
  }

  private formatearCvc(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    input.value = input.value.replace(/\D/g, "").slice(0, 3);
  }

  private revisar(datos: FormData): Record<string, string> {
    const errores: Record<string, string> = {};
    const numero = String(datos.get("numero") ?? "").replace(/\D/g, "");
    const vence = String(datos.get("vence") ?? "").trim();
    const cvc = String(datos.get("cvc") ?? "").trim();

    if (numero === "") {
      errores.numero = "Error: escriba los 16 dígitos de la tarjeta de prueba.";
    } else if (numero !== APROBADA && numero !== RECHAZADA) {
      errores.numero =
        "Error: use una de las dos tarjetas de prueba. " +
        "Este módulo no acepta tarjetas reales.";
    }

    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(vence)) {
      errores.vence = "Error: escriba mes y año válidos (MM/AA, ej. 12/30).";
    }

    if (!/^\d{3}$/.test(cvc)) {
      errores.cvc = "Error: el código de seguridad son tres números.";
    }

    return errores;
  }

  private async pagar(evento: SubmitEvent): Promise<void> {
    evento.preventDefault();
    if (this.estado === "procesando") return;

    if (this.montoSeguro <= 0) {
      this.estado = "rechazado";
      this.mensaje =
        "No se puede procesar: el monto del pedido debe ser mayor a $0,00.";
      await this.updateComplete;
      this.renderRoot.querySelector<HTMLElement>("#resultado")?.focus();
      return;
    }

    const form = evento.currentTarget as HTMLFormElement;
    const datos = new FormData(form);
    this.errores = this.revisar(datos);

    if (Object.keys(this.errores).length > 0) {
      this.mensaje = "No se pagó. Corrija los campos marcados.";
      await this.updateComplete;
      this.renderRoot
        .querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
      return;
    }

    this.estado = "procesando";
    this.mensaje = "Procesando el pago…";
    await new Promise((listo) => setTimeout(listo, 1500));

    const numero = String(datos.get("numero") ?? "").replace(/\D/g, "");
    if (numero === APROBADA) {
      const detalle: PagoCompletado = {
        pedido: this.pedido,
        monto: this.total,
        cupon: this.cuponValido,
        referencia: "SIM-" + Date.now().toString(36).toUpperCase(),
      };
      this.estado = "aprobado";
      this.mensaje =
        "Pago aprobado: " +
        dinero(this.total) +
        ". Referencia " +
        detalle.referencia +
        ".";
      this.avisar("pago-completado", detalle);
    } else {
      const detalle: PagoRechazado = {
        pedido: this.pedido,
        motivo: "La tarjeta fue rechazada.",
      };
      this.estado = "rechazado";
      this.mensaje =
        "Pago rechazado: la tarjeta fue rechazada. " +
        "No se cobró nada. Puede intentar con otra tarjeta.";
      this.avisar("pago-rechazado", detalle);
    }

    await this.updateComplete;
    this.renderRoot.querySelector<HTMLElement>("#resultado")?.focus();
  }

  private avisar(nombre: string, detalle: object): void {
    this.dispatchEvent(
      new CustomEvent(nombre, {
        detail: detalle,
        bubbles: true,
        composed: true,
      })
    );
  }

  private campo(
    id: string,
    etiqueta: string,
    ayuda: string,
    extra: {
      inputmode: string;
      placeholder: string;
      maxlength: number;
      onInput: (e: Event) => void;
    }
  ) {
    const error = this.errores[id] ?? "";
    return html`
      <div class="campo">
        <label for=${id}>${etiqueta}</label>
        <input
          id=${id}
          name=${id}
          required
          inputmode=${extra.inputmode}
          autocomplete="off"
          placeholder=${extra.placeholder}
          maxlength=${extra.maxlength}
          aria-invalid=${error !== "" ? "true" : "false"}
          aria-describedby=${id + "-ayuda " + id + "-error"}
          ?disabled=${this.estado === "procesando"}
          @input=${extra.onInput}
        />
        <p id=${id + "-ayuda"} class="ayuda">${ayuda}</p>
        <p id=${id + "-error"} class="error">${error}</p>
      </div>
    `;
  }

  render() {
    const codigo = this.cuponValido;
    const escrito = (this.cupon ?? "").trim();
    const claseResultado = this.mensaje
      ? "resultado " + this.estado
      : "resultado vacio";

    return html`
      <section class="tarjeta" aria-labelledby="titulo-pago">
        <div class="cabecera">
          <div class="cabecera-superior">
            <h2 id="titulo-pago">Pago de prueba</h2>
            <span class="insignia">Simulado</span>
          </div>

          <dl class="resumen">
            <dt>Pedido</dt>
            <dd>${this.pedido || "—"}</dd>

            <dt>Subtotal</dt>
            <dd>${dinero(this.montoSeguro)}</dd>

            ${codigo
              ? html`
                  <dt class="linea-descuento">
                    Cupón ${codigo} (-${this.porcentajeDescuento}%)
                  </dt>
                  <dd class="linea-descuento">−${dinero(this.descuento)}</dd>
                `
              : ""}

            <dt class="linea-total">Total a pagar</dt>
            <dd class="linea-total"><strong>${dinero(this.total)}</strong></dd>
          </dl>
        </div>

        <div class="cuerpo">
          <p class="nota">
            No se cobra dinero real ni se aceptan tarjetas reales. Aprueba:
            <code>4242424242424242</code> · Rechaza:
            <code>4000000000000002</code>.
          </p>

          ${escrito !== "" && codigo === null
            ? html`
                <p class="cupon-invalido" role="status">
                  El cupón «${escrito}» no es válido: se cobra el monto completo.
                </p>
              `
            : ""}

          ${this.estado === "aprobado"
            ? ""
            : html`
                <form novalidate autocomplete="off" @submit=${this.pagar}>
                  ${this.campo(
                    "numero",
                    "Número de tarjeta",
                    "16 dígitos sin espacios.",
                    {
                      inputmode: "numeric",
                      placeholder: "4242424242424242",
                      maxlength: 19,
                      onInput: (e) => this.formatearNumero(e),
                    }
                  )}

                  <div class="fila-doble">
                    ${this.campo(
                      "vence",
                      "Vencimiento (MM/AA)",
                      "La barra / se agrega sola.",
                      {
                        inputmode: "numeric",
                        placeholder: "12/30",
                        maxlength: 5,
                        onInput: (e) => this.formatearVencimiento(e),
                      }
                    )}
                    ${this.campo(
                      "cvc",
                      "Código (CVC)",
                      "3 dígitos numéricos.",
                      {
                        inputmode: "numeric",
                        placeholder: "123",
                        maxlength: 3,
                        onInput: (e) => this.formatearCvc(e),
                      }
                    )}
                  </div>

                  <button
                    type="submit"
                    ?disabled=${this.estado === "procesando"}
                  >
                    ${this.estado === "procesando"
                      ? "Procesando…"
                      : "Pagar " + dinero(this.total)}
                  </button>
                </form>
              `}

          <p
            id="resultado"
            class=${claseResultado}
            role="status"
            tabindex="-1"
          >${this.mensaje}</p>
        </div>
      </section>
    `;
  }

  static styles = css`
    :host {
      display: block;
      width: 100%;
      max-width: 100%;
      box-sizing: border-box;
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      color: #0f172a;
      line-height: 1.5;
    }

    *,
    *::before,
    *::after {
      box-sizing: border-box;
    }

    .tarjeta {
      background-color: #ffffff;
      border: 1px solid #dfe3f0;
      border-radius: 1rem;
      overflow: hidden;
      box-shadow: 0 10px 28px rgba(26, 22, 56, 0.1);
    }

    .cabecera {
      background: linear-gradient(135deg, #1d1842 0%, #312570 100%);
      color: #ffffff;
      padding: 1.35rem 1.5rem;
    }

    .cabecera-superior {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-bottom: 1rem;
    }

    h2 {
      margin: 0;
      font-size: 1.25rem;
      line-height: 1.25;
      color: #ffffff;
    }

    .insignia {
      display: inline-block;
      padding: 0.2rem 0.7rem;
      border-radius: 999px;
      background-color: #4c3cb5;
      border: 1px solid #9e91f7;
      color: #ffffff;
      font-size: 0.8125rem;
      font-weight: 700;
    }

    .resumen {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 0.35rem 1rem;
      margin: 0;
      padding: 0.9rem 1rem;
      border-radius: 0.75rem;
      background-color: rgba(15, 11, 41, 0.45);
      border: 1px solid rgba(196, 187, 255, 0.28);
    }

    dt {
      color: #dcd6ff;
      font-size: 0.9375rem;
      overflow-wrap: anywhere;
    }

    dd {
      margin: 0;
      text-align: right;
      color: #ffffff;
      font-weight: 600;
      font-size: 0.9375rem;
      overflow-wrap: anywhere;
    }

    .linea-descuento {
      color: #a7f3d0;
    }

    .linea-total {
      margin-top: 0.35rem;
      padding-top: 0.55rem;
      border-top: 1px solid rgba(196, 187, 255, 0.3);
      color: #ffffff;
      font-size: 1.0625rem;
    }

    .cuerpo {
      padding: 1.35rem 1.5rem 1.5rem;
    }

    .nota {
      margin: 0 0 1rem;
      padding: 0.75rem 0.875rem;
      background-color: #f3f0ff;
      border: 1px solid #d9d1ff;
      border-left: 4px solid #553ce0;
      border-radius: 0.5rem;
      color: #261b5e;
      font-size: 0.875rem;
    }

    .nota code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-weight: 700;
      background-color: #ffffff;
      color: #261b5e;
      padding: 0.05rem 0.3rem;
      border-radius: 0.25rem;
      border: 1px solid #c9bfff;
    }

    .cupon-invalido {
      margin: 0 0 1rem;
      padding: 0.65rem 0.8rem;
      background-color: #fffbeb;
      border: 1px solid #d97706;
      border-radius: 0.5rem;
      color: #92400e;
      font-size: 0.875rem;
      font-weight: 600;
    }

    .campo {
      margin-top: 0.95rem;
    }

    .fila-doble {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
      gap: 0 1rem;
    }

    label {
      display: block;
      margin-bottom: 0.35rem;
      font-weight: 600;
      font-size: 0.9375rem;
      color: #1e1b4b;
    }

    input {
      display: block;
      width: 100%;
      min-height: 2.75rem;
      padding: 0.55rem 0.8rem;
      font: inherit;
      color: #0f172a;
      background-color: #ffffff;
      border: 1.5px solid #6b7280;
      border-radius: 0.6rem;
      transition: border-color 0.15s ease;
    }

    input::placeholder {
      color: #64748b;
    }

    input:focus-visible {
      outline: 3px solid #553ce0;
      outline-offset: 2px;
      border-color: #553ce0;
    }

    input:disabled {
      background-color: #f1f5f9;
      color: #475569;
      cursor: not-allowed;
    }

    input[aria-invalid="true"] {
      border-color: #b91c1c;
      background-color: #fef2f2;
    }

    .ayuda {
      margin: 0.25rem 0 0;
      font-size: 0.85rem;
      color: #475569;
    }

    .error {
      margin: 0.25rem 0 0;
      font-size: 0.875rem;
      color: #b91c1c;
      font-weight: 600;
    }

    .error:empty,
    .ayuda:empty {
      display: none;
    }

    button {
      margin-top: 1.25rem;
      width: 100%;
      min-height: 2.9rem;
      padding: 0.65rem 1.25rem;
      font: inherit;
      font-weight: 700;
      color: #ffffff;
      background-color: #553ce0;
      border: 2px solid #442cc7;
      border-radius: 0.65rem;
      cursor: pointer;
      transition: background-color 0.15s ease;
    }

    button:hover:not(:disabled) {
      background-color: #442cc7;
    }

    button:focus-visible {
      outline: 3px solid #553ce0;
      outline-offset: 2px;
    }

    button:disabled {
      background-color: #64748b;
      border-color: #475569;
      cursor: not-allowed;
    }

    .resultado {
      margin: 1rem 0 0;
      padding: 0.8rem 0.9rem;
      border-radius: 0.6rem;
      font-weight: 600;
      font-size: 0.9375rem;
      border: 1.5px solid transparent;
    }

    .resultado.vacio {
      margin: 0;
      padding: 0;
      border: 0;
      min-height: 0;
    }

    .resultado:focus-visible {
      outline: 3px solid #553ce0;
      outline-offset: 2px;
    }

    .resultado.listo {
      background-color: #fef2f2;
      border-color: #dc2626;
      color: #991b1b;
    }

    .resultado.procesando {
      background-color: #f3f0ff;
      border-color: #553ce0;
      color: #261b5e;
    }

    .resultado.aprobado {
      background-color: #ecfdf5;
      border-color: #059669;
      color: #065f46;
    }

    .resultado.aprobado::before {
      content: "✓ ";
    }

    .resultado.rechazado {
      background-color: #fef2f2;
      border-color: #dc2626;
      color: #991b1b;
    }

    .resultado.rechazado::before {
      content: "✗ ";
    }
  `;
}

if (!customElements.get("modulo-pago")) {
  customElements.define("modulo-pago", ModuloPago);
}