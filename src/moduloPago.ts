// El módulo de pago es una aplicación independiente publicada aparte.
// Se carga en tiempo de ejecución con <script type="module">.
export const URL_MODULO: string =
  import.meta.env.VITE_MODULO_PAGO_URL ||
  'https://tutorhub-modulo-pago.onrender.com/modulo-pago.js';

const ESPERA_MS = 8000;

let cargando: Promise<void> | null = null;

/**
 * Carga <modulo-pago> desde su dirección publicada o local mediante <script type="module">.
 * Falla si no responde dentro de ESPERA_MS o si hay error de red/bloqueo.
 */
export function cargarModuloPago(): Promise<void> {
  if (customElements.get('modulo-pago')) return Promise.resolve();
  if (cargando) return cargando;

  cargando = new Promise<void>((listo, falla) => {
    if (!URL_MODULO) {
      falla(new Error('Falta configurar VITE_MODULO_PAGO_URL.'));
      return;
    }

    const script = document.createElement('script');
    script.type = 'module';
    script.src = URL_MODULO;
    script.onerror = () => falla(new Error('No cargó ' + URL_MODULO));

    const reloj = setTimeout(
      () => falla(new Error('No respondió ' + URL_MODULO)),
      ESPERA_MS
    );

    customElements.whenDefined('modulo-pago').then(() => {
      clearTimeout(reloj);
      listo();
    });

    document.head.append(script);
  });

  cargando.catch(() => {
    cargando = null;
    document.querySelector(`script[src="${URL_MODULO}"]`)?.remove();
  });

  return cargando;
}
