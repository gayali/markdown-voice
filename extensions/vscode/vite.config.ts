import { fileURLToPath, URL } from 'node:url'
import { copyFileSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

const rootDir = fileURLToPath(new URL('../..', import.meta.url))
const mediaDir = fileURLToPath(new URL('./media', import.meta.url))

export default defineConfig({
  root: rootDir,
  base: './',
  plugins: [
    vue(),
    tailwindcss(),
    {
      name: 'copy-vscode-single-threaded-wasm',
      closeBundle() {
        const wasmOut = `${mediaDir}/wasm`
        mkdirSync(wasmOut, { recursive: true })
        const threadedWasm = `${wasmOut}/ort-wasm-simd-threaded.wasm`
        if (existsSync(threadedWasm)) {
          rmSync(threadedWasm, { force: true })
        }
        // Only ship single-threaded SIMD WASM to stay comfortably under the 50 MB VSIX limit.
        // Skip overwriting files Vite already copied from public/wasm/ (avoids Windows copy locks).
        for (const file of ['ort-wasm-simd.wasm', 'piper_phonemize.wasm', 'piper_phonemize.data']) {
          const src = `${rootDir}/public/wasm/${file}`
          const dest = `${wasmOut}/${file}`
          if (existsSync(src) && !existsSync(dest)) {
            copyFileSync(src, dest)
          }
        }
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('../../src', import.meta.url)),
    },
  },
  build: {
    outDir: mediaDir,
    emptyOutDir: true,
    sourcemap: false,
  },
  worker: {
    format: 'es',
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
})
