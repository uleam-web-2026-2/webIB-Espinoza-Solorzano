# Despliegue de TutorHub — Hito 3

*Borrador de despliegue. Los elementos marcados con `[Por verificar]` se confirman tras integrar la versión visual final en producción.*

## 1. Aplicación principal (TutorHub — Svelte + Vite)

- **Plataforma:** Render (Static Site con HTTPS)
- **URL pública:** `https://webib-espinoza-solorzano.onrender.com/` `[Por verificar que se mantenga como URL definitiva tras integrar hito3-diseno]`
- **Rama que despliega Render:** `[Por verificar — actualmente desplegado desde hito3-publicacion; confirmar cambio a hito3 o main para la entrega final]`
- **Directorio raíz:** *(raíz del repositorio)*
- **Comando de compilación:** `npm ci && npm run build`
- **Directorio publicado:** `dist`
- **Variables de entorno públicas en Render:**
  - `NODE_VERSION=22`
  - `VITE_SUPABASE_URL` *(URL pública del proyecto Supabase)*
  - `VITE_SUPABASE_PUBLISHABLE_KEY` *(clave pública / publishable; ninguna credencial privada)*
- **Etiquetas Open Graph (`index.html`):** configuradas con URLs absolutas hacia `https://webib-espinoza-solorzano.onrender.com/` e `/icono-512.png`.
- **Analítica web:** Cloudflare Web Analytics incorporado en `index.html` (`beacon.min.js`, token `488296240da14c77a18408163a3604e8`). `[Por verificar en la página pública que el panel de Cloudflare esté registrando visitas antes de publicar en redes]`
- **Supabase Auth (confirmación de correo):** `[Por verificar que https://webib-espinoza-solorzano.onrender.com esté autorizada en Site URL / Redirect URLs]`

## 2. Microfrontend de pago (`modulo-pago/` — Lit)

- **Plataforma:** Render (Static Site independiente con HTTPS)
- **URL de verificación independiente:** `https://tutorhub-modulo-pago.onrender.com/`
- **URL del script embebible:** `https://tutorhub-modulo-pago.onrender.com/modulo-pago.js`
- **Rama que despliega Render:** `hito3-pago` `[Por verificar si se cambia a hito3 o main tras la integración final]`
- **Directorio raíz:** `modulo-pago`
- **Comando de compilación:** `npm ci && npm run build`
- **Directorio publicado:** `dist`
- **Variables de entorno:** `NODE_VERSION=22`
- **Cabecera CORS en Render (`Headers`):** `Path: /*` · `Access-Control-Allow-Origin: *` `[Por verificar si se restringe al origen definitivo de TutorHub al cerrar producción]`

## 3. Edge Function y backend (Supabase)

- **Proyecto Supabase:** `TutorHub-BD` (referencia: `dpvakjwsgdohemwlongo`)
- **Edge Function:** `asistente-tutorial`
- **Endpoint desplegado:** `https://dpvakjwsgdohemwlongo.supabase.co/functions/v1/asistente-tutorial`
- **Modelo de IA:** `gemini-3.5-flash-lite`
- **Comando de despliegue:** `npx supabase functions deploy asistente-tutorial --no-verify-jwt`
- **Secretos de servidor (`supabase secrets`):** `GEMINI_API_KEY` *(almacenada exclusivamente en Supabase Secrets; no figura en el repositorio ni en variables `VITE_`)*
- **Estado de verificación:** Probada con éxito contra Supabase producción desde desarrollo local; `[Por verificar en la URL pública de Render tras desplegar la versión integrada]`.

## 4. Enlace de difusión para redes sociales (pendiente de publicación)

- **Enlace preparado:** `https://webib-espinoza-solorzano.onrender.com/?ref=redes-tutorhub`
  - Usa el código `redes-tutorhub` (distinto de `pruebas-hito3`) y coloca `?ref=` antes del `#` para que `recibirCupon()` en `src/cupon.ts` lo detecte automáticamente y active `BIENVENIDA10` (`data-cupon="BIENVENIDA10"`).
- **Estado:** **Pendiente de publicación.** No se difundirá hasta confirmar en la URL pública definitiva:
  1. Que Cloudflare Web Analytics está midiendo visitas reales en producción.
  2. Que entrar mediante `?ref=redes-tutorhub` muestra el aviso del cupón `BIENVENIDA10` con `data-cupon` y aplica el 10 % de descuento en el primer pago de paquete.
  3. Que la versión visual final ya está desplegada en Render.