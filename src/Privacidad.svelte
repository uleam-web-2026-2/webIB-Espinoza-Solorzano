<script lang="ts">
  // Confirmar antes del despliegue quién atiende las solicitudes de este buzón.
  const CORREO_CONTACTO = 'e1316837812@live.uleam.edu.ec';
</script>

<section class="seccion-acceso" aria-labelledby="titulo-privacidad">
  <h2 id="titulo-privacidad">Aviso de privacidad</h2>

  <p class="texto-secundario">
    Este aviso explica de forma directa qué datos recoge TutorHub, cómo se usan y qué servicios se encuentran activos o pendientes de incorporación.
  </p>

  <article aria-labelledby="priv-datos">
    <h3 id="priv-datos">Qué datos pedimos</h3>
    <p>
      Para crear una cuenta solicitamos únicamente su <strong>nombre</strong>, <strong>correo electrónico</strong> y <strong>contraseña</strong>. No pedimos número de cédula, dirección física, teléfono ni datos bancarios reales.
    </p>
    <p>
      Si crea o revisa contenido en la plataforma, almacenamos los tutoriales, pasos, enlaces de capturas y observaciones de revisión que usted registre voluntariamente. En el navegador guardamos la sesión de Supabase, el filtro por estado, el borrador temporal de la pestaña con el identificador de usuario que permite separarlo por sesión y copias del catálogo público para consultar sin conexión.
    </p>
  </article>

  <article aria-labelledby="priv-uso">
    <h3 id="priv-uso">Para qué los usamos</h3>
    <ul>
      <li>Crear y verificar su cuenta mediante confirmación de correo electrónico.</li>
      <li>Mantener su sesión autenticada y aplicar los permisos correspondientes a su rol (inicialmente <strong>Creador</strong>).</li>
      <li>Asociar la autoría de sus tutoriales y gestionar el flujo de revisión académica antes de su publicación.</li>
    </ul>
  </article>

  <article aria-labelledby="priv-quien">
    <h3 id="priv-quien">Quién los ve</h3>
    <p>
      Los <strong>tutoriales en estado publicado</strong> son visibles para cualquier visitante del catálogo público. Los borradores y los tutoriales en revisión son visibles para su autor y para quienes tienen el rol <strong>Revisor</strong>. La base de datos aplica estos permisos mediante políticas de seguridad a nivel de fila.
    </p>
    <p>
      <strong>Servicios activos actualmente:</strong> la autenticación y la base de datos funcionan sobre <strong>Supabase</strong>, y la aplicación web se aloja en <strong>Render</strong> bajo HTTPS. No vendemos ni cedemos datos personales a terceros con fines publicitarios.
    </p>
  </article>

  <article aria-labelledby="priv-analitica">
    <h3 id="priv-analitica">Analítica</h3>
    <p>
      <strong>Estado actual:</strong> en esta versión preliminar TutorHub <strong>no</strong> utiliza cookies de seguimiento ni scripts de analítica activos.
    </p>
    <p>
      <strong>Pendiente de incorporación:</strong> está prevista la integración de una herramienta de analítica web agregada sin cookies (como Cloudflare Web Analytics) para medir visitas generales y el origen de enlaces compartidos, sin identificar personas individuales. Este apartado se actualizará en cuanto se active.
    </p>
  </article>

  <article aria-labelledby="priv-ia">
    <h3 id="priv-ia">Inteligencia artificial</h3>
    <p>
      <strong>Estado actual:</strong> la aplicación principal <strong>no</strong> envía datos personales ni contenido de sus tutoriales a modelos de inteligencia artificial.
    </p>
    <p>
      <strong>Pendiente de incorporación:</strong> se prevé incorporar un asistente opcional de apoyo para redactar borradores de tutoriales a través de una función de servidor en Supabase. Cuando esté disponible, solo procesará el texto que el usuario decida enviar explícitamente y requerirá confirmación manual antes de guardar cambios.
    </p>
  </article>

  <article aria-labelledby="priv-contacto">
    <h3 id="priv-contacto">Contacto</h3>
    <p>
      Para consultas sobre privacidad, corrección de datos o solicitud de eliminación de su cuenta de TutorHub, puede escribir al equipo responsable:
    </p>
    <p>
      <strong>Correo electrónico:</strong>
      <a href={`mailto:${CORREO_CONTACTO}`}>{CORREO_CONTACTO}</a>
    </p>
  </article>

</section>
