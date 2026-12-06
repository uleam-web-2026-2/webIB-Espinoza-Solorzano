<script lang="ts">
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Eye from '@lucide/svelte/icons/eye';
  import EyeOff from '@lucide/svelte/icons/eye-off';
  import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
  import LogIn from '@lucide/svelte/icons/log-in';
  import LogOut from '@lucide/svelte/icons/log-out';
  import Mail from '@lucide/svelte/icons/mail';
  import {
    sesion,
  } from './sesion.svelte';
  import { supabase } from './supabase';

  let correo = $state('');
  let contrasena = $state('');
  let mostrarContrasena = $state(false);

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
</script>

<section class="seccion-acceso" aria-labelledby="titulo-principal">
  <header class="cabecera-formulario-cuenta">
    <span class="icono-formulario-cuenta"><LogIn size={23} /></span>
    <div><h2>Inicia sesión</h2><p>Usa el correo con el que creaste tu cuenta.</p></div>
  </header>

  <form onsubmit={iniciarSesion} novalidate aria-labelledby="titulo-principal">
    <div class="grupo-campo">
      <label for="correo-auth"><Mail size={17} /> Correo electrónico (obligatorio)</label>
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
      <label for="contrasena-auth"><LockKeyhole size={17} /> Contraseña (obligatorio)</label>
      <div class="campo-clave">
        <input
          bind:this={inputContrasena}
          id="contrasena-auth"
          name="contrasena"
          type={mostrarContrasena ? 'text' : 'password'}
          bind:value={contrasena}
          autocomplete="current-password"
          required
          aria-invalid={errorContrasena ? 'true' : undefined}
          aria-describedby={errorContrasena ? 'contrasena-auth-error' : undefined}
        />
        <button type="button" class="boton-secundario mostrar-clave" aria-controls="contrasena-auth"
          aria-label={mostrarContrasena ? 'Ocultar contraseña' : 'Mostrar contraseña'}
          onclick={() => mostrarContrasena = !mostrarContrasena}>
          {#if mostrarContrasena}<EyeOff size={18} />{:else}<Eye size={18} />{/if}
        </button>
      </div>

      {#if errorContrasena}
        <p id="contrasena-auth-error" class="mensaje-error" role="alert">
          Ingrese su contraseña.
        </p>
      {/if}
    </div>

    <button type="submit" disabled={procesando}>
      <LogIn size={17} /> {procesando ? 'Ingresando...' : 'Iniciar sesión'}
    </button>
  </form>
  <p class="acceso-registro">¿Todavía no tienes cuenta? <a href="#/registro">Crear cuenta <ArrowRight size={15} /></a></p>

  {#if error}
    <p role="alert" class="mensaje-error">
      {error}
    </p>
  {/if}
</section>
