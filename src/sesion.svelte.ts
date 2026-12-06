import type { Session } from '@supabase/supabase-js';
import type { Rol } from './tipos';

export interface PerfilActual { id: number; rol: Rol }

export const sesion = $state({
  actual: null as Session | null,
  perfil: null as PerfilActual | null,
  perfilSinConexion: false,
  cargando: true,
  aviso: '',
});

export function prepararAlmacenDeSesion(uid: string | null): void {
  // sessionStorage es propio de cada pestaña. También cubre una pestaña que
  // estaba suspendida durante un cambio de cuenta.
  const propietario = uid ?? 'anon';
  try {
    if (sessionStorage.getItem('tutorhub.cache_uid') !== propietario) {
      sessionStorage.removeItem('tutorhub.borrador');
      sessionStorage.setItem('tutorhub.cache_uid', propietario);
    }
    localStorage.removeItem('tutorhub.cache_uid');
  } catch { /* Almacenamiento restringido. */ }
  if ('caches' in window) {
    void Promise.all(['tutorhub-v1','tutorhub-v2'].map((n) => caches.delete(n))).catch(() => {});
  }
}
