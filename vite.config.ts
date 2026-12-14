import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'
import { buildTheorySearchIndex } from './src/data/theory/searchIndex.ts'

function theorySearch(): Plugin {
  const index = '\0virtual:theory-search'
  return {
    name: 'theory-search',
    resolveId(id) { if (id === 'virtual:theory-search') return index },
    load(id) {
      if (id !== index) return
      const entries = buildTheorySearchIndex(path => {
        const file = fileURLToPath(new URL('./src/data/theory/' + path, import.meta.url))
        this.addWatchFile(file)
        return readFileSync(file, 'utf8')
      })
      return 'export default ' + JSON.stringify(entries)
    },
  }
}

// Isolate the optimizer only inside Node test workers, including new browser suites.
function testCacheDir() {
  if (!process.env.NODE_TEST_CONTEXT) return undefined
  const dir = mkdtempSync('node_modules/.vite-browser-')
  process.once('exit', () => rmSync(dir, { recursive: true, force: true }))
  return dir
}

export default defineConfig({
  cacheDir: testCacheDir(),
  base: '/greek-app/',
  plugins: [vue(), tailwindcss(), theorySearch()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
})
