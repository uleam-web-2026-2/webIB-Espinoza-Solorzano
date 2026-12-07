
import type { PasoTutorial, TutorialConCategoria } from './tipos';
import { traducirRespuestaHttp } from './errores';

export type TutorialPublico = TutorialConCategoria & {
  pasos_tutorial?: PasoTutorial[];
};

export async function leerCatalogoPublico(id?: number) {
  // Esta consulta es anónima. No debe solicitar datos de usuarios
  // que requieren autenticación.
  const campos =
    'id,titulo,descripcion,formato,estado,fecha_creacion,fecha_actualizacion,autor_id,categoria_id,categorias(nombre),autor:usuarios!tutoriales_autor_id_fkey(nombre)';
  const consulta = id === undefined
    ? `select=${campos},paquetes_practica(id)&estado=eq.publicado&order=fecha_creacion.desc`
    : `select=${campos},pasos_tutorial(id,orden,instruccion,captura_url,posicion_x,posicion_y,elemento_html,texto_elemento,pagina_url,tutorial_id)&estado=eq.publicado&id=eq.${id}&pasos_tutorial.order=orden.asc`;

  const respuesta = await fetch(
    `${import.meta.env.VITE_SUPABASE_URL}/rest/v1/tutoriales?${consulta}`,
    {
      headers: {
        apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      },
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
    }
  );

  if (!respuesta.ok) {
    throw new Error(
      traducirRespuestaHttp(
        respuesta.status,
        null,
        'consultar el catálogo público'
      )
    );
  }

  const filas: TutorialPublico[] = await respuesta.json();

  return {
    filas,
    fecha: respuesta.headers.get('X-Copia-Fecha'),
  };
}
