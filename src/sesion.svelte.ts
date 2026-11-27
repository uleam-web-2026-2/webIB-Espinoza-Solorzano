import type { Session } from '@supabase/supabase-js';
import type { Rol } from './tipos';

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
