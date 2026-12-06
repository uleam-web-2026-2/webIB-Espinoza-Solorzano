// Funciones puras de validación y saneamiento de URLs (sin dependencias de red ni navegador).

export interface ErroresValidacionPaso {
  instruccion?: string;
  captura_url?: string;
  posicion_x?: string;
  posicion_y?: string;
  pagina_url?: string;
}

export interface ErroresValidacionRevision {
  resultado?: string;
  observaciones?: string;
  enlace_verificado?: string;
}

export const PREFIJO_CAPTURA_BUCKET = '/capturas-tutoriales/';

const PATRON_OBJETO_CAPTURA =
  /^\/capturas-tutoriales\/([1-9]\d*\/[a-zA-Z0-9._-]+\.(?:webp|png|jpg|jpeg))$/;

export function extraerObjetoBucket(
  capturaUrl: string | null | undefined
): string | null {
  if (!capturaUrl) return null;
  const limpio = capturaUrl.trim();
  if (!limpio.startsWith(PREFIJO_CAPTURA_BUCKET) || limpio.includes('..')) {
    return null;
  }
  const coincidencia = PATRON_OBJETO_CAPTURA.exec(limpio);
  return coincidencia ? coincidencia[1] : null;
}

export function esUrlORutaValida(valor: string): boolean {
  const limpio = valor.trim();
  if (
    limpio.length === 0 ||
    limpio.includes(' ') ||
    limpio.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(limpio)
  ) {
    return false;
  }

  if (limpio.startsWith('/')) {
    return limpio.length > 1 && !limpio.startsWith('//');
  }

  try {
    const u = new URL(limpio);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function obtenerUrlSegura(
  valor: string | null | undefined
): string | null {
  if (!valor) return null;
  const limpio = valor.trim();
  return esUrlORutaValida(limpio) ? limpio : null;
}

export function esUrlExternaHttp(valor: string): boolean {
  const limpio = valor.trim();
  if (
    limpio.length === 0 ||
    limpio.includes(' ') ||
    limpio.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(limpio)
  ) {
    return false;
  }

  try {
    const u = new URL(limpio);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function pasosSinEnlaceVideo(
  pasos: ReadonlyArray<{ orden: number; pagina_url?: string | null }>
): number[] {
  return pasos
    .filter((paso) => !esUrlExternaHttp(paso.pagina_url ?? ''))
    .map((paso) => paso.orden);
}

export function coincideOrigenConfiable(
  urlCandidata: string,
  urlConfiable: string
): boolean {
  try {
    const apiOrigin = (
      globalThis as unknown as {
        Origin?: {
          from: (v: string) => { isSameOrigin: (o: unknown) => boolean };
        };
      }
    ).Origin;

    if (apiOrigin && typeof apiOrigin.from === 'function') {
      return apiOrigin
        .from(urlCandidata)
        .isSameOrigin(apiOrigin.from(urlConfiable));
    }

    const candidata = new URL(urlCandidata);
    const confiable = new URL(urlConfiable);
    return (
      candidata.origin !== 'null' && candidata.origin === confiable.origin
    );
  } catch {
    return false;
  }
}

export function validarDatosPaso(campos: {
  instruccion: string;
  captura_url: string;
  posicion_x: number | string | undefined;
  posicion_y: number | string | undefined;
  pagina_url: string;
  exigirEnlaceVideo?: boolean;
  exigirCaptura?: boolean;
}): ErroresValidacionPaso {
  const errores: ErroresValidacionPaso = {};

  if (campos.instruccion.trim() === '') {
    errores.instruccion = 'Escriba la instrucción que debe seguir la persona.';
  }

  const captura = campos.captura_url.trim();
  const capturaObligatoria =
    !campos.exigirEnlaceVideo && campos.exigirCaptura !== false;

  if (!campos.exigirEnlaceVideo) {
    if (captura === '') {
      if (capturaObligatoria) {
        errores.captura_url =
          'Indique la dirección o ruta de la imagen de referencia (por ejemplo, /icono-512.png o https://...).';
      }
    } else if (!esUrlORutaValida(captura)) {
      errores.captura_url =
        'Ingrese una ruta interna que inicie con / (sin //) o una dirección web válida con http:// o https://.';
    }
  }

  const x = Number(campos.posicion_x);
  if (
    String(campos.posicion_x ?? '').trim() === '' ||
    Number.isNaN(x) ||
    x < 0 ||
    x > 1
  ) {
    errores.posicion_x =
      'La posición horizontal debe ser un número entre 0 y 1 (por ejemplo, 0.5).';
  }

  const y = Number(campos.posicion_y);
  if (
    String(campos.posicion_y ?? '').trim() === '' ||
    Number.isNaN(y) ||
    y < 0 ||
    y > 1
  ) {
    errores.posicion_y =
      'La posición vertical debe ser un número entre 0 y 1 (por ejemplo, 0.5).';
  }

  const pagina = campos.pagina_url.trim();
  if (campos.exigirEnlaceVideo) {
    if (pagina === '') {
      errores.pagina_url =
        'En tutoriales de formato Video, el enlace del video (https://...) es obligatorio.';
    } else if (!esUrlExternaHttp(pagina)) {
      errores.pagina_url =
        'Ingrese un enlace web válido para el video que inicie con https:// o http://.';
    }
  } else if (pagina !== '' && !esUrlORutaValida(pagina)) {
    errores.pagina_url =
      'La dirección de la página debe iniciar con http://, https:// o una ruta interna /.';
  }

  return errores;
}

export function validarDictamenRevision(
  resultado: string,
  observaciones: string,
  opciones?: {
    requiereVerificarVideo?: boolean;
    enlaceVerificado?: boolean;
  }
): ErroresValidacionRevision {
  const errores: ErroresValidacionRevision = {};

  if (resultado !== 'Aprobado' && resultado !== 'Devuelto') {
    errores.resultado =
      'Seleccione si desea aprobar el tutorial o devolverlo con observaciones.';
  }

  if (resultado === 'Devuelto' && observaciones.trim() === '') {
    errores.observaciones =
      'Escriba las observaciones que el creador debe corregir antes de volver a enviar.';
  }

  if (
    resultado === 'Aprobado' &&
    opciones?.requiereVerificarVideo &&
    !opciones.enlaceVerificado
  ) {
    errores.enlace_verificado =
      'Confirme que abrió y verificó el enlace del video antes de aprobar el tutorial.';
  }

  return errores;
}