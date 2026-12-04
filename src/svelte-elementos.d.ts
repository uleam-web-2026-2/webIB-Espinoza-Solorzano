declare namespace svelteHTML {
  interface IntrinsicElements {
    'modulo-pago': {
      monto?: number | string;
      pedido?: string;
      cupon?: string;
      'onpago-completado'?: (evento: CustomEvent<{
        pedido: string;
        monto: number;
        cupon: string | null;
        referencia: string;
      }>) => void;
      'onpago-rechazado'?: (evento: CustomEvent<{
        pedido: string;
        motivo: string;
      }>) => void;
    };
  }
}
