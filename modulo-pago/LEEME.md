# Módulo de pago — TutorHub (`<modulo-pago>`)

Microfrontend independiente construido con **Lit** y **TypeScript**, compilado con **Vite** y distribuido como componente web autónomo (`<modulo-pago>`) para TutorHub.

## Dirección publicada

- **Página independiente de verificación:** `https://tutorhub-modulo-pago.onrender.com/`
- **Script del componente web:** `https://tutorhub-modulo-pago.onrender.com/modulo-pago.js`

## Contrato del componente `<modulo-pago>`

### Atributos (entrada)

| Nombre | Tipo | Ejemplo | Qué es |
| --- | --- | --- | --- |
| `monto` | número, en dólares | `12.50` | Monto base del servicio, antes de aplicar cupón. |
| `pedido` | texto | `tutorial-101` | Identificador del pedido o tutorial que se paga. |
| `cupon` | texto | `BIENVENIDA10` | Código de cupón de descuento; vacío si no aplica. |

### Eventos (salida)

Ambos eventos se emiten con `bubbles: true` y `composed: true`.

| Nombre | Qué datos lleva (`detail`) | Cuándo sale |
| --- | --- | --- |
| `pago-completado` | `pedido`, `monto` (monto final cobrado con descuento), `cupon` (código aplicado o `null`), `referencia` | La pasarela simulada aprobó el pago. |
| `pago-rechazado` | `pedido`, `motivo` | La pasarela simulada rechazó el pago. |

## Estados del módulo

1. **`listo`:** formulario habilitado para ingresar los datos de prueba.
2. **`procesando`:** espera simulada de 1,5 segundos con campos y botón deshabilitados.
3. **`aprobado`:** confirma el pago con referencia `SIM-...`, oculta el formulario y emite `pago-completado`.
4. **`rechazado`:** informa el rechazo sin cobrar, permite reintentar y emite `pago-rechazado`.

## Cupones configurables

Definidos en `CUPONES` dentro de `src/modulo-pago.ts` (pendientes de confirmación comercial definitiva):

- `BIENVENIDA10`: 10% de descuento.
- `TUTOR20`: 20% de descuento.
- `ESTUDIANTE15`: 15% de descuento.

Si se recibe un cupón no reconocido, el módulo muestra un aviso y cobra el monto completo.

## Tarjetas de prueba (pasarela simulada)

Este módulo no se conecta a ningún banco, no cobra dinero real y rechaza cualquier tarjeta real:

- **Aprueba:** `4242424242424242`
- **Rechaza:** `4000000000000002`

## Integración en la aplicación principal (Svelte)

No instalar como dependencia de `npm`. Cargar en tiempo de ejecución con `<script type="module">`:

```html
<script type="module" src="[https://tutorhub-modulo-pago.onrender.com/modulo-pago.js](https://tutorhub-modulo-pago.onrender.com/modulo-pago.js)"></script>
<modulo-pago monto="12.50" pedido="tutorial-101" cupon="BIENVENIDA10"></modulo-pago>
```

## Comandos locales

Ejecutar dentro de la carpeta `modulo-pago/`:

```bash
npm install
npx tsc --noEmit
npm run build
npm run preview
```

La página independiente abre en `http://localhost:4174` y permite probar escenarios de pedido, monto, cupón, navegación con teclado y eventos emitidos.