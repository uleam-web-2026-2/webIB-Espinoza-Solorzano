# Despliegue de TutorHub — Hito 3

## 1. Aplicación principal

- **Sitio oficial:** [TutorHub](https://tutorhub-xejn.onrender.com/). El [sitio anterior](https://webib-espinoza-solorzano.onrender.com/) sirve la misma aplicación.
- **Entrega en GitHub:** `main`. **Rama configurada en Render:** `hito3-publicacion`. Ambas ramas recibieron el commit de código `e849753`, verificado en los dos sitios.
- **Servicio:** Render Static Site con HTTPS, raíz del repositorio, compilación `npm install && npm run build` en el sitio oficial y publicación desde `dist`.
- **Configuración pública del cliente:** `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` para Supabase. La dirección del módulo se configura con `VITE_MODULO_PAGO_URL=https://tutorhub-modulo-pago.onrender.com/modulo-pago.js`.
- **Tarjeta al compartir:** `index.html` incluye `og:title`, `og:description` y `og:image`. La imagen absoluta del dominio anterior responde por HTTPS.
- **Registro:** la página enlaza al aviso de privacidad y exige confirmar el correo. El retorno de registro de producción es `https://tutorhub-xejn.onrender.com/?confirmacion=registro`.

## 2. Microfrontend de pago

- **Página independiente:** [TutorHub · Pasarela de pago](https://tutorhub-modulo-pago.onrender.com/). Define `<modulo-pago>`.
- **Script:** `https://tutorhub-modulo-pago.onrender.com/modulo-pago.js`. La aplicación lo carga con `<script type="module">`.
- **Servicio:** Render Static Site, rama `hito3-pago`, raíz `modulo-pago/`, compilación `npm ci && npm run build`, publicación desde `dist`.
- **CORS verificado:** el script responde con `Access-Control-Allow-Origin: *`. La guía del docente describe configurar el origen exacto del sitio principal y desplegar ambos servicios desde `main`. El código de `modulo-pago/` coincide en `hito3-pago` y `main`.
- **Contrato:** [atributos y eventos del módulo](../modulo-pago/LEEME.md). El pago es simulado.

## 3. Edge Function y base de datos

- **Proyecto:** TutorHub-BD, Supabase.
- **Función:** [`asistente-tutorial`](../supabase/functions/asistente-tutorial/index.ts), con Google Gemini para proponer título y descripción. La clave `GEMINI_API_KEY` se configura en Supabase Secrets. El navegador llama a la función con la sesión de la persona.
- **Despliegue de la función:** `npx supabase functions deploy asistente-tutorial --no-verify-jwt`. La función valida la sesión con Supabase Auth.
- **Contrato de datos y permisos:** [esquema SQL](hito3/esquema.sql), [migraciones de Supabase](../supabase/migrations) y matriz de la [hoja del Hito 3](hito3_hoja.md).

## 4. Campaña y comprobación de entrega

- **Enlace difundido:** [TutorHub desde Instagram](https://tutorhub-xejn.onrender.com/?ref=instagram). La historia se publicó el 6 de diciembre de 2026 y el enlace muestra el cupón `BIENVENIDA10`.
- **Analítica:** Cloudflare Web Analytics. [Publicación, estadísticas y consultas de Supabase](hito3/red_social/README.md).
- **Versión de la entrega:** `main` contiene el código y las evidencias. Verificar que el sitio publicado corresponda al commit registrado al cierre.
