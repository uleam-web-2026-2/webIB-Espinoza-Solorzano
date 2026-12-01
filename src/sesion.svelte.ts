import type { Session } from '@supabase/supabase-js';
import type { Rol } from './tipos';
import { coincideOrigenConfiable } from './validaciones';

export interface PerfilActual {
  id: number;
  rol: Rol;
}

// Estado compartido entre los componentes de TutorHub.
export const sesion = $state({
  actual: null as Session | null,
  perfil: null as PerfilActual | null,
  cargando: true,
  aviso: '',
});

const URL_BASE_CACHE = import.meta.env.VITE_SUPABASE_URL;
export const CLAVE_USUARIO_CACHE = 'tutorhub.cache_uid';
export const CLAVE_BORRADOR_SESION = 'tutorhub.borrador';

// Eliminar todas las respuestas cacheadas de Supabase y borradores en Web Storage
// al cerrar sesión o cambiar de cuenta.
export async function limpiarCacheDatos(): Promise<void> {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    sessionStorage.removeItem(CLAVE_BORRADOR_SESION);
  } catch {
    // Ignorar si sessionStorage está restringido.
  }

  if (!URL_BASE_CACHE || !('caches' in window)) {
    return;
  }

  try {
    const nombres = await caches.keys();
    for (const nombre of nombres) {
      const cache = await caches.open(nombre);
      const peticiones = await cache.keys();
      await Promise.all(
        peticiones
          .filter((peticion) =>
            coincideOrigenConfiable(peticion.url, URL_BASE_CACHE)
          )
          .map((peticion) => cache.delete(peticion))
      );
    }
  } catch {
    // Si el navegador restringe Cache API, continuar sin bloquear.
  }
}
