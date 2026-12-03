const CLAVE_CUPON = 'tutorhub.cupon';
const CUPON_BIENVENIDA = 'BIENVENIDA10';

export interface Cupon {
  codigo: string;
  origen: string;
  fechaLlegada: string;
}

/**
 * Lee el cupón de bienvenida guardado en sessionStorage para este navegador.
 */
export function leerCupon(): Cupon | null {
  const guardado = sessionStorage.getItem(CLAVE_CUPON);
  if (guardado === null) return null;
  try {
    const dato = JSON.parse(guardado) as Partial<Cupon>;
    if (typeof dato.codigo === 'string' && typeof dato.origen === 'string') {
      return {
        codigo: dato.codigo,
        origen: dato.origen,
        fechaLlegada:
          typeof dato.fechaLlegada === 'string' && dato.fechaLlegada
            ? dato.fechaLlegada
            : new Date().toISOString(),
      };
    }
  } catch {
    sessionStorage.removeItem(CLAVE_CUPON);
    return null;
  }
  sessionStorage.removeItem(CLAVE_CUPON);
  return null;
}

/**
 * Registra el cupón inicial si la persona llegó mediante ?ref= en la URL.
 */
export function recibirCupon(): Cupon | null {
  const origen = new URLSearchParams(window.location.search).get('ref');
  const fuente = origen?.trim().slice(0, 80);
  const anterior = leerCupon();
  const navegacion = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (fuente && (!anterior || fuente !== anterior.origen || navegacion?.type === 'navigate')) {
    const previoMs = anterior ? Date.parse(anterior.fechaLlegada) : Number.NaN;
    const marcaMs = Number.isFinite(previoMs)
      ? Math.max(Date.now(), previoMs + 1)
      : Date.now();
    const cupon: Cupon = {
      codigo: CUPON_BIENVENIDA,
      origen: fuente,
      fechaLlegada: new Date(marcaMs).toISOString(),
    };
    sessionStorage.setItem(CLAVE_CUPON, JSON.stringify(cupon));
  }
  return leerCupon();
}

/**
 * Elimina el cupón guardado después de completar un pago aprobado.
 */
export function gastarCupon(): void {
  sessionStorage.removeItem(CLAVE_CUPON);
}

/**
 * Registra en Supabase la llegada y registro de un usuario proveniente de red social.
 */
export async function registrarLlegadaEmbudo(
  urlBase: string,
  clavePublica: string,
  accessToken: string,
  usuarioId: number,
  cupon: Cupon
): Promise<void> {
  try {
    await fetch(`${urlBase}/rest/v1/eventos_embudo?on_conflict=usuario_id,fecha_llegada`, {
      method: 'POST',
      headers: {
        apikey: clavePublica,
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=ignore-duplicates,return=minimal',
      },
      body: JSON.stringify({
        usuario_id: usuarioId,
        origen: cupon.origen,
        cupon: cupon.codigo,
        fecha_llegada: cupon.fechaLlegada,
      }),
    });
  } catch {
    // No interrumpir la carga ni ensuciar la consola si la tabla aún no existe o falta red.
  }
}
