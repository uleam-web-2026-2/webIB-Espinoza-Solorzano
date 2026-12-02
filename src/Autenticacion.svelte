<script lang="ts">
  import {
    sesion,
  } from './sesion.svelte';
  import { supabase } from './supabase';

  let correo = $state('');
  let contrasena = $state('');

  let inputCorreo = $state<HTMLInputElement | null>(null);
  let inputContrasena = $state<HTMLInputElement | null>(null);

  let enviado = $state(false);
  let procesando = $state(false);
  let error = $state('');

  let errorCorreo = $derived(enviado && correo.trim() === '');
  let errorContrasena = $derived(enviado && contrasena === '');

  function traducirErrorAuth(mensaje: string): string {
    if (mensaje === 'Invalid login credentials') {
      return 'Correo o contraseña incorrectos.';
    }

    if (mensaje === 'Email not confirmed') {
      return 'El correo electrónico todavía no ha sido confirmado.';
    }

    if (mensaje.toLowerCase().includes('failed to fetch')) {
      return 'Sin conexión con el servidor. Verifique su acceso a internet e inténtelo nuevamente.';
    }

    return 'No se pudo completar la autenticación. Inténtelo nuevamente.';
  }

  async function iniciarSesion(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    enviado = true;
    error = '';

    if (!correo.trim()) {
      inputCorreo?.focus();
      return;
    }

    if (!contrasena) {
      inputContrasena?.focus();
      return;
    }

    procesando = true;

    try {
      const { error: errorAuth } = await supabase.auth.signInWithPassword({
        email: correo.trim(),
        password: contrasena,
      });

      if (errorAuth) {
        throw errorAuth;
      }

      contrasena = '';
      enviado = false;
    } catch (err) {
      error =
        err instanceof Error
          ? traducirErrorAuth(err.message)
          : 'No se pudo iniciar sesión.';
    } finally {
      procesando = false;
    }
  }

  async function cerrarSesion(): Promise<void> {
    procesando = true;
    error = '';

    try {
      const { error: errorAuth } = await supabase.auth.signOut({
        scope: 'local',
      });

      if (errorAuth) {
        throw errorAuth;
      }
    } catch (err) {
      error =
        err instanceof Error
          ? traducirErrorAuth(err.message)
          : 'No se pudo cerrar la sesión.';
    } finally {
      procesando = false;
    }
  }
</script>

<section class="seccion-acceso" aria-labelledby="titulo-auth">
  <h2 id="titulo-auth">Acceso a TutorHub</h2>

  {#if sesion.cargando}
    <p role="status" class="bloque-estado">Comprobando sesión activa...</p>
  {:else if sesion.actual}
    <div class="tarjeta-resumen" role="status">
      <p>
        <strong>Sesión iniciada:</strong> {sesion.actual.user.email}
      </p>
      <p>
        <strong>Rol asignado:</strong>
        {sesion.perfil ? sesion.perfil.rol : 'Comprobando perfil...'}
      </p>
    </div>

    <div class="acciones-celda">
      <a class="enlace-boton" href="#/">Ir a Mis tutoriales</a>

      {#if sesion.perfil?.rol === 'Creador'}
        <a class="enlace-boton" href="#/nuevo">Crear nuevo tutorial</a>
      {:else if sesion.perfil?.rol === 'Revisor'}
        <a class="enlace-boton" href="#/revisiones">Abrir Bandeja de revisión</a>
      {/if}

      <button
        type="button"
        class="boton-secundario"
        onclick={cerrarSesion}
        disabled={procesando}
      >
        {procesando ? 'Cerrando sesión...' : 'Cerrar sesión'}
      </button>
    </div>
  {:else}
    <p class="texto-secundario">
      Ingrese con su cuenta de Creador o Revisor para gestionar tutoriales.
    </p>

    <form onsubmit={iniciarSesion} novalidate aria-labelledby="titulo-auth">
      <div class="grupo-campo">
        <label for="correo-auth">Correo electrónico (obligatorio)</label>
        <input
          bind:this={inputCorreo}
          id="correo-auth"
          name="correo"
          type="email"
          bind:value={correo}
          autocomplete="username"
          autocorrect="off"
          autocapitalize="none"
          spellcheck="false"
          required
          aria-invalid={errorCorreo ? 'true' : undefined}
          aria-describedby={errorCorreo ? 'correo-auth-error' : undefined}
        />

        {#if errorCorreo}
          <p id="correo-auth-error" class="mensaje-error" role="alert">
            Ingrese su correo electrónico.
          </p>
        {/if}
      </div>

      <div class="grupo-campo">
        <label for="contrasena-auth">Contraseña (obligatorio)</label>
        <input
          bind:this={inputContrasena}
          id="contrasena-auth"
          name="contrasena"
          type="password"
          bind:value={contrasena}
          autocomplete="current-password"
          required
          aria-invalid={errorContrasena ? 'true' : undefined}
          aria-describedby={errorContrasena ? 'contrasena-auth-error' : undefined}
        />

        {#if errorContrasena}
          <p id="contrasena-auth-error" class="mensaje-error" role="alert">
            Ingrese su contraseña.
          </p>
        {/if}
      </div>

      <button type="submit" disabled={procesando}>
        {procesando ? 'Ingresando...' : 'Iniciar sesión'}
      </button>
    </form>
    <p class="texto-secundario">
      ¿Todavía no tiene cuenta? <a href="#/registro">Crear cuenta</a> ·
      <a href="#/privacidad">Aviso de privacidad</a>
    </p>
  {/if}

  {#if error}
    <p role="alert" class="mensaje-error">
      {error}
    </p>
  {/if}
</section>
