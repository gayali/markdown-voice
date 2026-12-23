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
  private nextRequestId = 1
  private pending = new Map<number, PendingRequest>()
  private cachedVoiceIds = new Set<string>()
  private initializedVoiceId: string | null = null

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

  private ensureWorker(): Worker {
    if (this.worker) return this.worker

    if (!this.isSupported()) {
      throw new Error('AI Voice requires Web Worker and WebAssembly support.')
    }

    const worker = new Worker(new URL('./piper.worker.ts', import.meta.url), {
      type: 'module',
    })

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

    this.worker = worker
    return worker
  }

  private send<T>(
    payload: Record<string, unknown>,
    onProgress?: (progress: ModelLoadProgress) => void,
    signal?: AbortSignal,
  ): Promise<T> {
    const worker = this.ensureWorker()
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
    this.initializedVoiceId = null
  }
}
