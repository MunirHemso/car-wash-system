import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// Keep recognition local. The browser downloads these files only on the first scan.
const ocrAssets = {
  'worker.min.js': 'tesseract.js/dist/worker.min.js',
  'worker.min.js.LICENSE.txt': 'tesseract.js/dist/worker.min.js.LICENSE.txt',
  'LICENSE.txt': 'tesseract.js-core/LICENSE',
  'tesseract-core-lstm.wasm.js': 'tesseract.js-core/tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js': 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js',
  'eng.traineddata.gz': '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz',
  'ara.traineddata.gz': '@tesseract.js-data/ara/4.0.0_best_int/ara.traineddata.gz'
}
function plateAssets() {
  const files = new Map(Object.entries(ocrAssets).map(([file, src]) =>
    ['plate-ocr/' + file, fileURLToPath(new URL('./node_modules/' + src, import.meta.url))]))
  return {
    name: 'plate-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const key = req.url.split('?')[0].slice(1)
        if (!files.has(key)) return next()
        res.setHeader('Content-Type', key.endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
        res.end(readFileSync(files.get(key)))
      })
    },
    generateBundle() {
      for (const [fileName, src] of files) {
        this.emitFile({type:'asset', fileName, source:readFileSync(src)})
      }
    }
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), plateAssets()],
  build: { rollupOptions: { input: { main: fileURLToPath(new URL('./index.html', import.meta.url)), setup: fileURLToPath(new URL('./setup/index.html', import.meta.url)) } } },
})
