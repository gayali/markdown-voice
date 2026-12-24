import { fileURLToPath, URL } from 'node:url'
import { copyFileSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

const rootDir = fileURLToPath(new URL('../..', import.meta.url))
const chromeDir = fileURLToPath(new URL('.', import.meta.url))
const outDir = fileURLToPath(new URL('../../dist-chrome', import.meta.url))

export default defineConfig({
  root: rootDir,
  base: './',
  plugins: [
    vue(),
    tailwindcss(),
    {
      name: 'copy-chrome-manifest-and-wasm',
      closeBundle() {
        mkdirSync(outDir, { recursive: true })
        copyFileSync(`${chromeDir}/manifest.json`, `${outDir}/manifest.json`)
        const wasmOut = `${outDir}/wasm`
        mkdirSync(wasmOut, { recursive: true })
        const threadedWasm = `${wasmOut}/ort-wasm-simd-threaded.wasm`
        if (existsSync(threadedWasm)) {
          rmSync(threadedWasm, { force: true })
        }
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
    outDir,
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: `${rootDir}/index.html`,
        background: `${chromeDir}/background.ts`,
      },
      output: {
        entryFileNames: (chunkInfo) =>
          chunkInfo.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
      },
    },
  },
  worker: {
    format: 'es',
  },
})
