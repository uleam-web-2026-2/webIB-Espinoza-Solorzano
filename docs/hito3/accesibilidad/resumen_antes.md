# Auditoría inicial de accesibilidad — Hito 3 (Antes de correcciones)

- **Fecha de ejecución:** 30 de noviembre de 2026 (`2026-11-30T22:58:09Z`)
- **Rama base auditada:** `hito3` (commit `c6ce351`, previo a cualquier modificación de código del Hito 3)
- **Herramienta ejecutada:** Lighthouse CLI `13.6.0` con motor `axe-core 4.14.0` en Google Chrome Headless sobre `vite preview`

## 1. Informes exportados (vistas existentes antes de Fase 2)

| Vista | Ruta evaluada | Puntaje Lighthouse / axe | Fallas automáticas detectadas | Archivos exportados |
| --- | --- | --- | --- | --- |
| Mis tutoriales (listado) | `#/` | 100 / 100 | 0 | `antes_listado.report.html`, `antes_listado.report.json` |
| Detalle del tutorial | `#/tutoriales/1` | 100 / 100 | 0 | `antes_detalle.report.html`, `antes_detalle.report.json` |
| Nuevo tutorial | `#/nuevo` | 100 / 100 | 0 | `antes_nuevo.report.html`, `antes_nuevo.report.json` |
| Acceso | `#/acceso` | 100 / 100 | 0 | `antes_acceso.report.html`, `antes_acceso.report.json` |

> Las vistas **Editor de tutorial**, **Bandeja de revisión** y **Revisión del tutorial** aún estaban en estado «Plan» del Hito 2 y no existían en el código al momento de esta auditoría inicial.

## 2. Brechas reales de accesibilidad detectadas en revisión técnica (no cubiertas por el puntaje automático inicial)

1. **Vistas faltantes del Hito 2:** tres de las seis vistas comprometidas (`Editor de tutorial`, `Bandeja de revisión`, `Revisión del tutorial`) no están implementadas ni conectadas por rutas.
2. **Tabla apilada sin etiquetas en móvil (`390 px`):** en `src/app.css`, `@media (max-width: 600px)` oculta `<thead>` y apila `<td>` como bloques sin mostrar a qué columna pertenece cada dato.
3. **Riesgo de desbordamiento horizontal a `1280 px` con `200 %` de zoom (`640 px` CSS):** el corte móvil está en `600 px`, por lo que a `640 px` CSS una tabla de 6 columnas con botones largos puede generar desplazamiento horizontal (incumpliendo el criterio 3.3).
4. **Navegación por teclado y estructura SPA:**
   - Falta enlace «Saltar al contenido principal» (`skip-link`).
   - El menú `<nav>` no marca la vista activa con `aria-current="page"`.
   - No se actualiza `document.title` al cambiar de ruta con `#`, ni existe un estilo `:focus-visible` uniforme de alto contraste (≥ 3:1) en todos los enlaces, botones y campos.
5. **Formularios y anuncio de errores con lector de pantalla (criterio 3.2):**
   - Al fallar la validación al enviar, el foco no se mueve al primer campo inválido.
   - En `src/Autenticacion.svelte`, los campos usan validación nativa del navegador sin `novalidate` ni asociación `aria-invalid` / `aria-describedby` con mensajes accesibles propios.
