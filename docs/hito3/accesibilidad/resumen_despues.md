# Auditoría de accesibilidad — Hito 3 (Después de Fase 2 y revisión Fase 2.1)

- **Fecha de ejecución:** 30 de noviembre de 2026
- **Rama auditada:** `hito3` (conservando intactos todos los informes originales `antes_*.report.{html,json}` y `resumen_antes.md` publicados en el commit `e6e1e41`)
- **Herramienta automática ejecutada:** Lighthouse CLI `13.6.0` con motor `axe-core 4.14.0` en Google Chrome Headless + verificación programática de reflujo sin desplazamiento horizontal a `390 px`, `640 px` (`1280 px` al `200 %` de zoom) y `1280 px`

---

## 1. Pruebas automáticas ejecutadas sobre el contenido real de cada vista

Para cumplir con la revisión crítica de la Fase 2.1, se verificó en el DOM de cada vista que Lighthouse/`axe-core` evaluara los **formularios, tablas, listas de pasos y controles reales** y no pantallas de acceso denegado:

| Vista | Ruta evaluada | Contenido real verificado en el DOM auditado | Puntaje Lighthouse / axe | Fallas automáticas | Scroll horizontal (`390 px` / `640 px`) | Informes exportados |
| --- | --- | --- | --- | --- | --- | --- |
| 1. Mis tutoriales | `#/` (autenticado Creador) | Tabla `<table>` con `<caption>`, filtro `<search>`, etiquetas de estado, enlaces `Editar borrador` y botones `Pasar a En revisión` | 100 / 100 | 0 | No (`390/390`, `640/640`) | `despues_listado.report.html`, `.json` |
| 2. Detalle del tutorial | `#/tutoriales/1` | Metadatos `<dl>` y lista `<ol>` con los 4 pasos reales, enlaces saneados y referencias | 100 / 100 | 0 | No (`390/390`, `640/640`) | `despues_detalle.report.html`, `.json` |
| 3. Nuevo tutorial | `#/nuevo` | Formulario completo con `<input>`, `<select>` de categorías reales de Supabase y `<textarea>` | 100 / 100 | 0 | No (`390/390`, `640/640`) | `despues_nuevo.report.html`, `.json` |
| 4. Editor de tutorial | `#/tutoriales/9/editar` (autenticado Creador propietario) | Los 2 `<form>` reales del editor (datos generales del borrador + gestor de pasos) y sección de envío a revisión | 100 / 100 | 0 | No (`390/390`, `640/640`) | `despues_editor.report.html`, `.json` |
| 5. Bandeja de revisión | `#/revisiones` (vista Revisor renderizada*) | Tabla `<table>` real (`Tutoriales pendientes de revisión`) con encabezados, estado y acción `Revisar tutorial` | 100 / 100 | 0 | No (`390/390`, `640/640`) | `despues_bandeja.report.html`, `.json` |
| 6. Revisión del tutorial | `#/revisiones/1` (vista Revisor renderizada*) | Tarjeta de metadatos, `<ol>` con 4 pasos reales, `<fieldset>` + `<legend>` con 2 `<input type="radio">`, `<textarea>` de observaciones e historial previo | 100 / 100 | 0 | No (`390/390`, `640/640`) | `despues_revision.report.html`, `.json` |
| Acceso | `#/acceso` | Formulario de autenticación con `<label for>`, `autocomplete`, `novalidate` y botón de envío | 100 / 100 | 0 | No (`390/390`, `640/640`) | `despues_acceso.report.html`, `.json` |

*\*Nota de transparencia metodológica:* dado que el repositorio documenta únicamente credenciales de prueba para el rol `Creador` y está prohibido modificar registros o cuentas en Supabase remoto durante esta fase, para `despues_bandeja` y `despues_revision` se ejecutó el mismo código fuente de producción (`src/` íntegro, sin datos simulados en el código de la aplicación) contra un servidor HTTP local efímero en memoria durante la prueba, de modo que Lighthouse y `axe-core` evaluaran la tabla real (`td-has-header`) de `BandejaRevision.svelte` y el formulario completo (`<fieldset>`, radios, `<textarea>`, `<dl>` y `<ol>`) de `RevisionTutorial.svelte`.

---

## 2. Distinción entre pruebas automáticas y pruebas manuales (teclado y lector de pantalla)

Las herramientas automáticas (`axe-core` / Lighthouse) detectan aproximadamente entre el 30 % y el 50 % de los criterios WCAG 2.2 AA (contraste, etiquetas asociadas, jerarquía de encabezados, atributos ARIA válidos, títulos e idioma). No sustituyen la validación manual asistiva:

### A. Verificaciones técnicas ya comprobadas en código y navegador

- **Estructura semántica y atajos:** `<header>`, `<nav aria-label="Principal">` con `aria-current="page"`, `<main id="contenido-principal">`, `<search>` y enlace «Saltar al contenido principal» (`skip-link`).
- **Gestión de foco en SPA y formularios:** traslado programático del foco al `<h1>` tras cambios de ruta por `#`, indicador `:focus-visible` de alto contraste (`#0b57d0`, > 6:1) y traslado automático del foco al primer campo inválido al enviar cualquier formulario (`Autenticacion`, `Formulario`, `EditorTutorial`, `RevisionTutorial`).
- **Asociación programática de ayudas y errores:** uso de `<label for>`, `<fieldset>` + `<legend>`, `aria-invalid="true"`, `aria-describedby` y regiones vivas (`role="alert"` para errores, `role="status"` para carga y confirmaciones).
- **Reflujo adaptable:** tablas convertidas en bloques etiquetados (`data-label`) hasta `760 px`, garantizando ausencia de scroll horizontal tanto en móvil (`390 px`) como en escritorio `1280 px` al `200 %` de zoom (`640 px` CSS).

### B. Pruebas manuales pendientes de ejecución humana (no declaradas como aprobadas aún)

1. **Recorrido manual íntegro con teclado físico (`Tab`, `Shift+Tab`, `Enter`, `Espacio`, flechas en radios y `<select>`):** comprobar orden lógico de tabulación, ausencia de trampas de teclado y activación real del `skip-link` en las seis vistas.
2. **Prueba con lector de pantalla real (NVDA o Narrator en Windows):** verificar que al provocar errores de validación y al cambiar el estado o registrar un dictamen (una vez aplicada la migración SQL en Supabase), el lector anuncie verbalmente las etiquetas, leyendas de `<fieldset>`, cabeceras de tablas apiladas y mensajes `role="alert"` / `role="status"`.
