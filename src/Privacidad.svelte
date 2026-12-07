<script lang="ts">
  import Mail from '@lucide/svelte/icons/mail';
  // Confirmar antes del despliegue quién atiende las solicitudes de este buzón.
  const CORREO_CONTACTO = 'e1316837812@live.uleam.edu.ec';
  const apartados = {
    'priv-datos': 'Qué datos pedimos',
    'priv-uso': 'Para qué los usamos',
    'priv-quien': 'Quién los ve',
    'priv-analitica': 'Analítica',
    'priv-ia': 'Inteligencia artificial',
    'priv-contacto': 'Contacto',
  };

  function irAlApartado(id: string): void {
    const encabezado = document.getElementById(id);
    encabezado?.scrollIntoView({ block: 'start' });
    encabezado?.focus({ preventScroll: true });
  }
</script>

<section class="aviso-privacidad" aria-labelledby="titulo-principal">
  <nav class="privacidad-indice" aria-labelledby="priv-indice">
    <h2 id="priv-indice">En este aviso</h2>
    <ul role="list">
      {#each Object.entries(apartados) as [id, titulo] (id)}
        <li><button type="button" onclick={() => irAlApartado(id)}>{titulo}</button></li>
      {/each}
    </ul>
  </nav>

  <div class="privacidad-apartados">
  <article aria-labelledby="priv-datos">
    <h2 id="priv-datos" tabindex="-1">{apartados['priv-datos']}</h2>
    <p>
      Para crear una cuenta solicitamos únicamente su <strong>nombre</strong>, <strong>correo electrónico</strong> y <strong>contraseña</strong>. No pedimos número de cédula, dirección física, teléfono ni datos bancarios reales.
    </p>
    <p>
      Si crea o revisa contenido en la plataforma, almacenamos los tutoriales, pasos, enlaces de capturas y observaciones de revisión que usted registre voluntariamente. En el navegador guardamos la sesión de Supabase, el filtro por estado, el borrador temporal de la pestaña con el identificador de usuario que permite separarlo por sesión y copias del catálogo público para consultar sin conexión.
    </p>
  </article>

  <article aria-labelledby="priv-uso">
    <h2 id="priv-uso" tabindex="-1">{apartados['priv-uso']}</h2>
    <ul>
      <li>Crear y verificar su cuenta mediante confirmación de correo electrónico.</li>
      <li>Mantener su sesión autenticada y aplicar los permisos correspondientes a su rol (inicialmente <strong>Creador</strong>).</li>
      <li>Asociar la autoría de sus tutoriales y gestionar el flujo de revisión académica antes de su publicación.</li>
    </ul>
  </article>

  <article aria-labelledby="priv-quien">
    <h2 id="priv-quien" tabindex="-1">{apartados['priv-quien']}</h2>
    <p>
      Los <strong>tutoriales en estado publicado</strong> son visibles para cualquier visitante del catálogo público. Los borradores y los tutoriales en revisión son visibles para su autor y para quienes tienen el rol <strong>Revisor</strong>. La base de datos aplica estos permisos mediante políticas de seguridad a nivel de fila.
    </p>
    <p>
      <strong>Servicios activos actualmente:</strong> la autenticación y la base de datos funcionan sobre <strong>Supabase</strong>, y la aplicación web se aloja en <strong>Render</strong> bajo HTTPS. No vendemos ni cedemos datos personales a terceros con fines publicitarios.
    </p>
  </article>

  <article aria-labelledby="priv-analitica">
    <h2 id="priv-analitica" tabindex="-1">{apartados['priv-analitica']}</h2>
    <p>
      Utilizamos <strong>Cloudflare Web Analytics</strong>, una herramienta de analítica de terceros gratuita y sin cookies, para medir visitas agregadas por día y conocer desde qué enlace o red social llegan los visitantes, sin rastrear ni identificar personas individuales.
    </p>
  </article>

  <article aria-labelledby="priv-ia">
    <h2 id="priv-ia" tabindex="-1">{apartados['priv-ia']}</h2>
    <p>
      En la vista <strong>Nuevo tutorial</strong> existe un asistente opcional de redacción. <strong>Qué texto se envía:</strong> únicamente la idea breve que usted escribe en el campo del asistente; no se envían su correo, contraseña, datos de cuenta ni el contenido de otros tutoriales.
    </p>
    <p>
      Cuando pulsa <strong>Generar sugerencia</strong>, TutorHub envía el texto a Google Gemini a través de una función de servidor en Supabase para proponer un título y una descripción inicial. Usted decide si aplica, edita o descarta la propuesta. El tutorial se registra en Supabase cuando confirma el formulario.
    </p>
    <p>
      En el nivel gratuito de la API de Gemini, Google puede usar el texto enviado y las respuestas generadas para mejorar sus productos y servicios. Evite incluir información personal, confidencial o sensible en la idea que comparte con el asistente.
      <a href="https://ai.google.dev/gemini-api/terms">Condiciones de la API de Gemini</a>.
    </p>
  </article>

  <article class="privacidad-contacto" aria-labelledby="priv-contacto">
    <h2 id="priv-contacto" tabindex="-1">{apartados['priv-contacto']}</h2>
    <p>
      Al registrarse puede elegir de forma completamente <strong>opcional</strong> si autoriza que le escribamos una pregunta corta sobre su experiencia de uso; no marcar esa opción no limita el acceso a TutorHub.
    </p>
    <p>
      Para consultas sobre privacidad, corrección de datos o solicitud de eliminación de su cuenta de TutorHub, puede escribir al equipo responsable:
    </p>
    <p class="privacidad-correo">
      <strong>Correo electrónico:</strong>
      <a href={`mailto:${CORREO_CONTACTO}`}><Mail size={16} /> {CORREO_CONTACTO}</a>
    </p>
  </article>
  </div>
</section>
