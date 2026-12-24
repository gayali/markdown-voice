import piperWorkerUrl from './piper.worker?worker&url'
import { PIPER_VOICE_CATALOG } from './modelCatalog'
import type {
  ModelLoadProgress,
  ProviderCapabilities,
  SpeakOptions,
  SynthesizedAudio,
  TTSProvider,
  VoiceInfo,
} from './types'

interface PendingRequest {
  resolve: (value: unknown) => void
  reject: (reason: Error) => void
  onProgress?: (progress: ModelLoadProgress) => void
}

type WorkerIncoming =
  | {
      id: number
      type: 'progress'
      phase: 'downloading' | 'initializing' | 'synthesizing'
      loadedBytes: number
      totalBytes: number
      percent: number
      label: string
    }
  | { id: number; type: 'init_done'; voiceId: string; cachedVoices: string[] }
  | { id: number; type: 'prefetch_done'; voiceId: string; cachedVoices: string[] }
  | { id: number; type: 'synthesize_done'; buffer: ArrayBuffer; mimeType: string }
  | { id: number; type: 'stored_done'; voiceIds: string[] }
  | { id: number; type: 'remove_done'; voiceIds: string[] }
  | { id: number; type: 'error'; message: string }

export class PiperSpeechProvider implements TTSProvider {
  readonly id = 'piper' as const
  private worker: Worker | null = null
  private workerPromise: Promise<Worker> | null = null
  private workerBlobUrl: string | null = null
  private nextRequestId = 1
  private pending = new Map<number, PendingRequest>()
  private cachedVoiceIds = new Set<string>()
  private initializedVoiceId: string | null = null
  private runtimeConfig: { wasmBaseUrl?: string; numThreads?: number } = {}

  configureRuntime(config: { wasmBaseUrl?: string; numThreads?: number }) {
    this.runtimeConfig = { ...this.runtimeConfig, ...config }
    if (this.worker) {
      this.worker.postMessage({ id: 0, type: 'configure', config: this.runtimeConfig })
    }
  }

  isSupported(): boolean {
    return typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined'
  }

  getCapabilities(): ProviderCapabilities {
    const supportsWebGpu =
      typeof navigator !== 'undefined' &&
      'gpu' in navigator &&
      Boolean((navigator as Navigator & { gpu?: unknown }).gpu)
    return {
      supportsAudioBuffer: true,
      supportsSeeking: true,
      supportsWordBoundary: false,
      supportsOfflineCache: typeof navigator !== 'undefined' && 'storage' in navigator,
      supportsWebGpu,
      crossOriginIsolated: typeof globalThis !== 'undefined' && Boolean(globalThis.crossOriginIsolated),
    }
  }

  private attachWorkerHandlers(worker: Worker) {
    worker.onmessage = (event: MessageEvent<WorkerIncoming>) => {
      const msg = event.data
      const entry = this.pending.get(msg.id)
      if (!entry) return

      if (msg.type === 'progress') {
        entry.onProgress?.({
          phase: msg.phase,
          loadedBytes: msg.loadedBytes,
          totalBytes: msg.totalBytes,
          percent: msg.percent,
          label: msg.label,
        })
        return
      }

      this.pending.delete(msg.id)

      if (msg.type === 'error') {
        entry.reject(new Error(msg.message))
        return
      }

      if (msg.type === 'init_done' || msg.type === 'prefetch_done') {
        if (msg.type === 'init_done') {
          this.initializedVoiceId = msg.voiceId
        }
        this.cachedVoiceIds = new Set(msg.cachedVoices)
        entry.resolve(msg.cachedVoices)
        return
      }

      if (msg.type === 'stored_done' || msg.type === 'remove_done') {
        this.cachedVoiceIds = new Set(msg.voiceIds)
        entry.resolve(msg.voiceIds)
        return
      }

      entry.resolve(msg)
    }

    worker.onerror = (event) => {
      const err = new Error(event.message || 'Piper worker crashed unexpectedly.')
      for (const [, entry] of this.pending) {
        entry.reject(err)
      }
      this.pending.clear()
    }
  }

  private async ensureWorker(): Promise<Worker> {
    if (this.worker) return this.worker
    if (this.workerPromise) return this.workerPromise

    if (!this.isSupported()) {
      throw new Error('AI Voice requires Web Worker and WebAssembly support.')
    }

    const create = async (): Promise<Worker> => {
      const workerUrl = new URL(piperWorkerUrl, import.meta.url)
      let worker: Worker

      // VS Code Webviews serve assets from a different origin (*.vscode-cdn.net) than
      // vscode-webview://, so wrap cross-origin worker scripts in a same-origin Blob URL.
      if (typeof window !== 'undefined' && workerUrl.origin !== window.location.origin) {
        let res: Response
        try {
          res = await fetch(workerUrl.href)
        } catch (err) {
          throw new Error(
            `Failed to fetch worker script (${workerUrl.href}): ${err instanceof Error ? err.message : String(err)}`,
          )
        }
        if (!res.ok) {
          throw new Error(`Failed to fetch worker script (${res.status}): ${workerUrl.href}`)
        }
        const source = await res.text()
        const blobUrl = URL.createObjectURL(new Blob([source], { type: 'application/javascript' }))
        this.workerBlobUrl = blobUrl
        worker = new Worker(blobUrl, { type: 'module' })
      } else {
        worker = new Worker(workerUrl, { type: 'module' })
      }

      this.attachWorkerHandlers(worker)
      this.worker = worker
      if (this.runtimeConfig.wasmBaseUrl || this.runtimeConfig.numThreads) {
        const configToSend: Record<string, unknown> = { ...this.runtimeConfig }
        const transfers: Transferable[] = []

        // In cross-origin contexts (VS Code Webviews), fetch WASM/data binaries on the
        // main thread where *.vscode-cdn.net is allowed, then transfer into the Blob worker.
        if (
          typeof window !== 'undefined' &&
          workerUrl.origin !== window.location.origin &&
          this.runtimeConfig.wasmBaseUrl
        ) {
          const base = this.runtimeConfig.wasmBaseUrl.endsWith('/')
            ? this.runtimeConfig.wasmBaseUrl
            : `${this.runtimeConfig.wasmBaseUrl}/`
          const [ortBuf, phWasmBuf, phDataBuf] = await Promise.all([
            fetch(`${base}ort-wasm-simd.wasm`).then((r) => {
              if (!r.ok) throw new Error(`Failed to load ort-wasm-simd.wasm (${r.status})`)
              return r.arrayBuffer()
            }),
            fetch(`${base}piper_phonemize.wasm`).then((r) => {
              if (!r.ok) throw new Error(`Failed to load piper_phonemize.wasm (${r.status})`)
              return r.arrayBuffer()
            }),
            fetch(`${base}piper_phonemize.data`).then((r) => {
              if (!r.ok) throw new Error(`Failed to load piper_phonemize.data (${r.status})`)
              return r.arrayBuffer()
            }),
          ])
          configToSend.ortWasmBinary = ortBuf
          configToSend.phonemizeWasmBinary = phWasmBuf
          configToSend.phonemizeDataBinary = phDataBuf
          transfers.push(ortBuf, phWasmBuf, phDataBuf)
        }

        worker.postMessage({ id: 0, type: 'configure', config: configToSend }, transfers)
      }
      return worker
    }

    this.workerPromise = create().finally(() => {
      this.workerPromise = null
    })
    return this.workerPromise
  }

  private async send<T>(
    payload: Record<string, unknown>,
    onProgress?: (progress: ModelLoadProgress) => void,
    signal?: AbortSignal,
  ): Promise<T> {
    const worker = await this.ensureWorker()
    const id = this.nextRequestId++

    return new Promise<T>((resolve, reject) => {
      if (signal?.aborted) {
        reject(new DOMException('Operation aborted', 'AbortError'))
        return
      }

      const onAbort = () => {
        if (this.pending.has(id)) {
          this.pending.delete(id)
          reject(new DOMException('Operation aborted', 'AbortError'))
        }
      }

      signal?.addEventListener('abort', onAbort, { once: true })

      this.pending.set(id, {
        resolve: (value) => {
          signal?.removeEventListener('abort', onAbort)
          resolve(value as T)
        },
        reject: (err) => {
          signal?.removeEventListener('abort', onAbort)
          reject(err)
        },
        onProgress,
      })

      worker.postMessage({ id, ...payload })
    })
  }

  async getVoices(): Promise<VoiceInfo[]> {
    const stored = await this.listCachedVoices().catch(() => [])
    this.cachedVoiceIds = new Set(stored)

    return PIPER_VOICE_CATALOG.map((meta) => ({
      id: meta.id,
      name: meta.label,
      lang: meta.lang,
      engine: 'piper' as const,
      quality: meta.quality,
      sizeMb: meta.approxSizeMb,
      cached: this.cachedVoiceIds.has(meta.id),
    }))
  }

  async listCachedVoices(): Promise<string[]> {
    if (!this.isSupported()) return []
    return this.send<string[]>({ type: 'stored' })
  }

  async removeCachedVoice(voiceId: string): Promise<string[]> {
    if (!this.isSupported()) return []
    if (this.initializedVoiceId === voiceId) {
      this.initializedVoiceId = null
    }
    return this.send<string[]>({ type: 'remove', voiceId })
  }

  isVoiceCached(voiceId: string): boolean {
    return this.cachedVoiceIds.has(voiceId)
  }

  async prefetchVoice(voiceId: string): Promise<string[]> {
    if (!this.isSupported()) return []
    return this.send<string[]>({ type: 'prefetch', voiceId })
  }

  async initialize(
    voiceId: string,
    onProgress?: (progress: ModelLoadProgress) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    await this.send(
      { type: 'init', voiceId },
      onProgress,
      signal,
    )
    onProgress?.({
      phase: 'ready',
      loadedBytes: 0,
      totalBytes: 0,
      percent: 100,
      label: 'Ready',
    })
  }

  async synthesize(text: string, options: SpeakOptions): Promise<SynthesizedAudio> {
    const res = await this.send<{ buffer: ArrayBuffer; mimeType: string }>(
      { type: 'synthesize', voiceId: options.voiceId, text },
      undefined,
      options.signal,
    )
    return {
      buffer: res.buffer,
      mimeType: res.mimeType,
      durationSec: null,
    }
  }

  pause(): void {
    // Audio playback pause/resume is managed by PlaybackEngine for Piper buffers
  }

  resume(): void {
    // Audio playback pause/resume is managed by PlaybackEngine for Piper buffers
  }

  stop(): void {
    for (const [, entry] of this.pending) {
      entry.reject(new DOMException('Playback stopped', 'AbortError'))
    }
    this.pending.clear()
  }

  dispose(): void {
    this.stop()
    this.worker?.terminate()
    this.worker = null
    this.workerPromise = null
    if (this.workerBlobUrl) {
      URL.revokeObjectURL(this.workerBlobUrl)
      this.workerBlobUrl = null
    }
    this.initializedVoiceId = null
  }
}
