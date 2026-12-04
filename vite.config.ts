import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [svelte(), {
      name: 'tutorhub-service-worker',
      apply: 'build',
      generateBundle(_, bundle) {
        const plantilla = readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8')
        if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_PUBLISHABLE_KEY) {
          throw new Error('Falta configurar el origen o la clave pública de Supabase para la build.')
        }
        const origen = new URL(env.VITE_SUPABASE_URL).origin
        const hash = createHash('sha256').update(plantilla).update(origen).update(Object.keys(bundle).sort().join('|'))
        for (const archivo of [
          'index.html', 'public/manifest.webmanifest',
          'public/icono-192.png', 'public/icono-512.png', 'public/tutorhub-mesa-estudio.webp',
          'public/fonts/inter-latin.woff2',
        ]) {
          hash.update(readFileSync(new URL(archivo, import.meta.url)))
        }
        const revision = hash.digest('hex').slice(0, 16)
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: plantilla
          .replaceAll('__REVISION__', revision).replace('__ORIGEN_API__', origen) })
      },
    }],
  }
})
