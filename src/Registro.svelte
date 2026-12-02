<script lang="ts">
  import { sesion } from './sesion.svelte';
  import { supabase } from './supabase';

  let nombre = $state('');
  let correo = $state('');
  let contrasena = $state('');
  let confirmacion = $state('');

  let inputNombre = $state<HTMLInputElement | null>(null);
  let inputCorreo = $state<HTMLInputElement | null>(null);
  let inputContrasena = $state<HTMLInputElement | null>(null);
  let inputConfirmacion = $state<HTMLInputElement | null>(null);

  let enviado = $state(false);
  let procesando = $state(false);
  let error = $state('');
  let exito = $state('');

  const PATRON_NOMBRE = /^[\p{L}]+(?:[ '-][\p{L}]+)*$/u;
  const PATRON_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function normalizarNombre(valor: string): string {
    return valor.trim().replace(/\s+/g, ' ');
  }

  function validarNombre(valor: string): string {
    const limpio = normalizarNombre(valor);
    if (limpio.length < 2) {
      return 'Ingrese su nombre completo (al menos 2 letras).';
    }
    if (!PATRON_NOMBRE.test(limpio)) {
      return 'Use solo letras y espacios para su nombre.';
    }
    return '';
  }

  let errorNombre = $derived(enviado ? validarNombre(nombre) : '');

  let errorCorreo = $derived(
    enviado && !PATRON_CORREO.test(correo.trim())
      ? 'Ingrese un correo electrónico válido.'
      : ''
  );

  let requisitosContrasena = $derived([
    {
      texto: 'Al menos 8 caracteres',
      cumple: contrasena.length >= 8,
    },
    {
      texto: 'Al menos 1 letra mayúscula',
      cumple: /\p{Lu}/u.test(contrasena),
    },
    {
      texto: 'Al menos 1 letra minúscula',
      cumple: /\p{Ll}/u.test(contrasena),
    },
    {
      texto: 'Al menos 2 números',
      cumple: (contrasena.match(/\d/g) ?? []).length >= 2,
    },
    {
      texto: 'Al menos 1 carácter especial (ej. @, _, -, /, *, !)',
      cumple: /[^\p{L}\p{N}\s]/u.test(contrasena),
    },
  ]);

  function validarContrasena(): string {
    if (contrasena.trim().length === 0) {
      return 'Ingrese una contraseña que cumpla los requisitos indicados (no puede estar vacía ni contener solo espacios).';
    }

    const faltantes = requisitosContrasena
      .filter((r) => !r.cumple)
      .map((r) => r.texto.toLowerCase());

    if (faltantes.length > 0) {
      return `A la contraseña le falta: ${faltantes.join(', ')}.`;
    }

    return '';
  }

  let errorContrasena = $derived(enviado ? validarContrasena() : '');

  let errorConfirmacion = $derived.by(() => {
    if (!enviado) return '';
    if (confirmacion === '') return 'Confirme su contraseña.';
    if (confirmacion !== contrasena) {
      return 'La confirmación no coincide con la contraseña.';
    }
    return '';
  });

  function traducirErrorRegistro(mensaje: string): string {
    const texto = mensaje.toLowerCase();

    if (texto.includes('already registered') || texto.includes('already exists')) {
      return 'Ya existe una cuenta registrada con ese correo electrónico.';
    }
    if (texto.includes('password should be at least') || texto.includes('weak password')) {
      return 'La contraseña no cumple con el mínimo de seguridad requerido.';
    }
    if (texto.includes('unable to validate email') || texto.includes('invalid format')) {
      return 'El formato del correo electrónico no es válido.';
    }
    if (texto.includes('rate limit') || texto.includes('too many requests')) {
      return 'Se realizaron demasiados intentos. Espere unos minutos e inténtelo nuevamente.';
    }
    if (texto.includes('signups not allowed')) {
      return 'El registro de nuevas cuentas está deshabilitado temporalmente.';
    }
    if (texto.includes('failed to fetch')) {
      return 'Sin conexión con el servidor. Verifique su acceso a internet e inténtelo nuevamente.';
    }

    return 'No se pudo completar el registro. Inténtelo nuevamente.';
  }

  async function registrarCuenta(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    enviado = true;
    error = '';
    exito = '';

    if (validarNombre(nombre)) {
      inputNombre?.focus();
      return;
    }

    if (!PATRON_CORREO.test(correo.trim())) {
      inputCorreo?.focus();
      return;
    }

    if (validarContrasena()) {
      inputContrasena?.focus();
      return;
    }

    if (confirmacion === '' || confirmacion !== contrasena) {
      inputConfirmacion?.focus();
      return;
    }

    procesando = true;

    try {
      const correoLimpio = correo.trim().toLowerCase();
      const { data, error: errorAuth } = await supabase.auth.signUp({
        email: correoLimpio,
        password: contrasena,
        options: {
          data: {
            nombre: normalizarNombre(nombre),
          },
          emailRedirectTo: `${window.location.origin}/#/acceso`,
        },
      });

      if (errorAuth) {
        throw errorAuth;
      }

      // Cuando la confirmación de correo está activa, Supabase devuelve identities vacío si el correo ya existe.
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        error = 'Ya existe una cuenta registrada con ese correo electrónico.';
        inputCorreo?.focus();
        return;
      }

      if (data.session) {
        exito =
          'Su cuenta de Creador fue creada y la sesión se inició correctamente.';
      } else {
        exito =
          `Cuenta creada para ${correoLimpio}. Revise su correo electrónico y abra el enlace de confirmación antes de iniciar sesión.`;
      }

      nombre = '';
      correo = '';
      contrasena = '';
      confirmacion = '';
      enviado = false;
    } catch (err) {
      error =
        err instanceof Error
          ? traducirErrorRegistro(err.message)
          : 'No se pudo completar el registro.';
    } finally {
      procesando = false;
    }
  }
</script>

<section class="seccion-acceso" aria-labelledby="titulo-registro">
  <h2 id="titulo-registro">Crear cuenta en TutorHub</h2>

  {#if sesion.cargando}
    <p role="status" class="bloque-estado">Comprobando sesión activa...</p>
  {:else if sesion.actual}
    <div class="tarjeta-resumen" role="status">
      <p>
        Ya tiene una sesión activa con <strong>{sesion.actual.user.email}</strong>.
      </p>
    </div>

    <div class="acciones-celda">
      <a class="enlace-boton" href="#/">Ir a Mis tutoriales</a>
      <a class="enlace-boton" href="#/acceso">Gestionar sesión</a>
    </div>
  {:else}
    <p class="texto-secundario">
      Las cuentas nuevas se registran inicialmente con el rol <strong>Creador</strong> para redactar y enviar tutoriales a revisión.
    </p>

    {#if exito}
      <div class="tarjeta-resumen" role="status">
        <p>{exito}</p>
        <p>
          <a href="#/acceso">Ir a Iniciar sesión</a>
        </p>
      </div>
    {/if}

    <form onsubmit={registrarCuenta} novalidate aria-labelledby="titulo-registro">
      <div class="grupo-campo">
        <label for="nombre-registro">Nombre completo (obligatorio)</label>
        <input
          bind:this={inputNombre}
          id="nombre-registro"
          name="nombre"
          type="text"
          bind:value={nombre}
          autocomplete="name"
          maxlength="120"
          required
          aria-invalid={errorNombre ? 'true' : undefined}
          aria-describedby={errorNombre ? 'nombre-registro-error' : undefined}
        />

        {#if errorNombre}
          <p id="nombre-registro-error" class="mensaje-error" role="alert">
            {errorNombre}
          </p>
        {/if}
      </div>

      <div class="grupo-campo">
        <label for="correo-registro">Correo electrónico (obligatorio)</label>
        <input
          bind:this={inputCorreo}
          id="correo-registro"
          name="correo"
          type="email"
          bind:value={correo}
          autocomplete="email"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
          required
          aria-invalid={errorCorreo ? 'true' : undefined}
          aria-describedby={errorCorreo ? 'correo-registro-error' : undefined}
        />

        {#if errorCorreo}
          <p id="correo-registro-error" class="mensaje-error" role="alert">
            {errorCorreo}
          </p>
        {/if}
      </div>

      <div class="grupo-campo">
        <label for="contrasena-registro">Contraseña (obligatorio)</label>
        <input
          bind:this={inputContrasena}
          id="contrasena-registro"
          name="contrasena"
          type="password"
          bind:value={contrasena}
          autocomplete="new-password"
          minlength="8"
          required
          aria-invalid={errorContrasena ? 'true' : undefined}
          aria-describedby={errorContrasena
            ? 'contrasena-registro-ayuda contrasena-registro-error'
            : 'contrasena-registro-ayuda'}
        />

        <div id="contrasena-registro-ayuda" class="texto-secundario">
          <p>La contraseña debe incluir:</p>
          <ul>
            {#each requisitosContrasena as req (req.texto)}
              <li>
                <span aria-hidden="true">{req.cumple ? '✓' : '○'}</span>
                <span class="visually-hidden">
                  {req.cumple ? 'Cumplido: ' : 'Pendiente: '}
                </span>
                {req.texto}
              </li>
            {/each}
          </ul>
        </div>

        {#if errorContrasena}
          <p id="contrasena-registro-error" class="mensaje-error" role="alert">
            {errorContrasena}
          </p>
        {/if}
      </div>

      <div class="grupo-campo">
        <label for="confirmacion-registro">Confirmar contraseña (obligatorio)</label>
        <input
          bind:this={inputConfirmacion}
          id="confirmacion-registro"
          name="confirmacion"
          type="password"
          bind:value={confirmacion}
          autocomplete="new-password"
          required
          aria-invalid={errorConfirmacion ? 'true' : undefined}
          aria-describedby={errorConfirmacion ? 'confirmacion-registro-error' : undefined}
        />

        {#if errorConfirmacion}
          <p id="confirmacion-registro-error" class="mensaje-error" role="alert">
            {errorConfirmacion}
          </p>
        {/if}
      </div>

      <p class="texto-secundario">
        Al crear una cuenta, revisa cómo tratamos tus datos en el
        <a href="#/privacidad">Aviso de privacidad</a>.
      </p>

      <div class="acciones-celda">
        <button type="submit" disabled={procesando}>
          {procesando ? 'Creando cuenta...' : 'Crear cuenta'}
        </button>
        <a class="enlace-boton" href="#/acceso">Ya tengo cuenta</a>
      </div>
    </form>
  {/if}

  {#if error}
    <p role="alert" class="mensaje-error">
      {error}
    </p>
  {/if}
</section>