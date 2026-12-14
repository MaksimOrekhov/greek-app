import { mkdtempSync, rmSync } from 'node:fs'
import { createServer as createVite, type InlineConfig } from 'vite'

// Give each Node test process its own optimizer cache under the Vite project root.
export function createServer(config: InlineConfig) {
  const cacheDir = mkdtempSync('node_modules/.vite-browser-')
  process.once('exit', () => rmSync(cacheDir, { recursive: true, force: true }))
  return createVite({ ...config, cacheDir })
}
