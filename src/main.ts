import { mount } from 'svelte'
import App from './App.svelte'
import './app.css'

const app = mount(App, {
  target: document.getElementById('app')!,
})

// La parte progresiva: si el navegador no tiene service worker, la
// aplicación funciona igual, solo que sin red no abre. Solo en build:
// con npm run dev guardaría copias de un código que cambia a cada rato.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js')
    .catch((error) => {
      console.error('Error al registrar el service worker:', error)
    })
}

export default app
