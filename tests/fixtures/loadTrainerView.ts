import { fileURLToPath } from 'node:url'
import vue from '@vitejs/plugin-vue'
import { build } from 'vite'
import type { Component } from 'vue'

const views = new Map<string, Promise<Component>>()

export function loadTrainerView(filename: URL): Promise<Component> {
  const name = filename.href
  const existing = views.get(name)
  if (existing) return existing
  const pending = bundleView(filename)
  views.set(name, pending)
  return pending
}

async function bundleView(filename: URL): Promise<Component> {
  const bundle = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [vue()],
    resolve: { alias: { '@': fileURLToPath(new URL('../../src', import.meta.url)) } },
    build: {
      write: false,
      minify: false,
      lib: { entry: fileURLToPath(filename), formats: ['es'] },
      rolldownOptions: { external: ['vue'] },
    },
  })
  if (!Array.isArray(bundle) || !('output' in bundle[0]!)) throw new Error('Expected a bundled Vue view')
  const entry = bundle[0].output.find(item => item.type === 'chunk' && item.isEntry)
  if (entry?.type !== 'chunk') throw new Error('Missing Vue view entry')
  const code = entry.code.replace(/(['"])vue\1/g, JSON.stringify(import.meta.resolve('vue')))
  return (await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'))).default
}
