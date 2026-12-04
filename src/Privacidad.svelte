<script lang="ts">
  // Confirmar antes del despliegue quién atiende las solicitudes de este buzón.
  const CORREO_CONTACTO = 'e1316837812@live.uleam.edu.ec';
</script>

<section class="seccion-acceso" aria-labelledby="titulo-principal">
  <p class="texto-secundario">
    Este aviso explica de forma directa qué datos recoge TutorHub, cómo se usan y qué servicios se encuentran activos o pendientes de incorporación.
  </p>

  <article aria-labelledby="priv-datos">
    <h2 id="priv-datos">Qué datos pedimos</h2>
    <p>
      Para crear una cuenta solicitamos únicamente su <strong>nombre</strong>, <strong>correo electrónico</strong> y <strong>contraseña</strong>. No pedimos número de cédula, dirección física, teléfono ni datos bancarios reales.
    </p>
    <p>
      Si crea o revisa contenido en la plataforma, almacenamos los tutoriales, pasos, enlaces de capturas y observaciones de revisión que usted registre voluntariamente. En el navegador guardamos la sesión de Supabase, el filtro por estado, el borrador temporal de la pestaña con el identificador de usuario que permite separarlo por sesión y copias del catálogo público para consultar sin conexión.
    </p>
  </article>

  <article aria-labelledby="priv-uso">
    <h2 id="priv-uso">Para qué los usamos</h2>
    <ul>
      <li>Crear y verificar su cuenta mediante confirmación de correo electrónico.</li>
      <li>Mantener su sesión autenticada y aplicar los permisos correspondientes a su rol (inicialmente <strong>Creador</strong>).</li>
      <li>Asociar la autoría de sus tutoriales y gestionar el flujo de revisión académica antes de su publicación.</li>
    </ul>
  </article>

  <article aria-labelledby="priv-quien">
    <h2 id="priv-quien">Quién los ve</h2>
    <p>
      Los <strong>tutoriales en estado publicado</strong> son visibles para cualquier visitante del catálogo público. Los borradores y los tutoriales en revisión son visibles para su autor y para quienes tienen el rol <strong>Revisor</strong>. La base de datos aplica estos permisos mediante políticas de seguridad a nivel de fila.
    </p>
    <p>
      <strong>Servicios activos actualmente:</strong> la autenticación y la base de datos funcionan sobre <strong>Supabase</strong>, y la aplicación web se aloja en <strong>Render</strong> bajo HTTPS. No vendemos ni cedemos datos personales a terceros con fines publicitarios.
    </p>
  </article>

  <article aria-labelledby="priv-analitica">
    <h2 id="priv-analitica">Analítica</h2>
    <p>
      Utilizamos <strong>Cloudflare Web Analytics</strong>, una herramienta de analítica de terceros gratuita y sin cookies, para medir visitas agregadas por día y conocer desde qué enlace o red social llegan los visitantes, sin rastrear ni identificar personas individuales.
    </p>
  </article>

  <article aria-labelledby="priv-ia">
    <h2 id="priv-ia">Inteligencia artificial</h2>
    <p>
      En la vista <strong>Nuevo tutorial</strong> existe un asistente opcional de redacción. <strong>Qué texto se envía:</strong> únicamente la idea breve que usted escribe en el campo del asistente; no se envían su correo, contraseña, datos de cuenta ni el contenido de otros tutoriales.
    </p>
    <p>
      <strong>Con qué finalidad y en qué momento:</strong> el texto se envía a Google Gemini a través de una función de servidor en Supabase (<em>Edge Function</em>) <strong>únicamente</strong> cuando usted pulsa el botón <strong>Generar sugerencia</strong>, con el solo fin de proponer un título y una descripción inicial. La propuesta no se guarda de forma automática: usted decide si la aplica, la edita o la descarta, y el tutorial solo se registra en Supabase cuando confirma el formulario.
    </p>
  </article>

  <article aria-labelledby="priv-contacto">
    <h2 id="priv-contacto">Contacto</h2>
    <p>
      Al registrarse puede elegir de forma completamente <strong>opcional</strong> si autoriza que le escribamos una pregunta corta sobre su experiencia de uso; no marcar esa opción no limita el acceso a TutorHub.
    </p>
    <p>
      Para consultas sobre privacidad, corrección de datos o solicitud de eliminación de su cuenta de TutorHub, puede escribir al equipo responsable:
    </p>
    <p>
      <strong>Correo electrónico:</strong>
      <a href={`mailto:${CORREO_CONTACTO}`}>{CORREO_CONTACTO}</a>
    </p>
  </article>
</section>