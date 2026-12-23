import { splitIntoSpeechChunks } from '@/services/markdown/textNormalizer'
import type {
  ModelLoadProgress,
  ProviderCapabilities,
  SpeakCallbacks,
  SpeakOptions,
  TTSProvider,
  VoiceInfo,
} from './types'

function hasSpeechSynthesis(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  )
}

export class NativeSpeechProvider implements TTSProvider {
  readonly id = 'native' as const
  private activeSessionToken = 0
  private voicesCache: VoiceInfo[] = []
  private paused = false

  isSupported(): boolean {
    return hasSpeechSynthesis()
  }

  getCapabilities(): ProviderCapabilities {
    return {
      supportsAudioBuffer: false,
      supportsSeeking: false,
      supportsWordBoundary: true,
      supportsOfflineCache: false,
      supportsWebGpu: false,
      crossOriginIsolated: typeof globalThis !== 'undefined' && Boolean(globalThis.crossOriginIsolated),
    }
  }

  async getVoices(): Promise<VoiceInfo[]> {
    if (!this.isSupported()) return []

    const mapVoices = (): VoiceInfo[] =>
      window.speechSynthesis.getVoices().map((v) => ({
        id: v.voiceURI || v.name,
        name: `${v.name} (${v.lang})`,
        lang: v.lang,
        engine: 'native' as const,
        localService: v.localService,
      }))

    const immediate = mapVoices()
    if (immediate.length > 0) {
      this.voicesCache = immediate
      return immediate
    }

    return new Promise<VoiceInfo[]>((resolve) => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        window.speechSynthesis.removeEventListener('voiceschanged', onChanged)
        clearTimeout(timeout)
        const loaded = mapVoices()
        this.voicesCache = loaded
        resolve(loaded)
      }
      const onChanged = () => finish()
      const timeout = setTimeout(finish, 1200)
      window.speechSynthesis.addEventListener('voiceschanged', onChanged)
    })
  }

  async initialize(
    _voiceId: string,
    onProgress?: (progress: ModelLoadProgress) => void,
  ): Promise<void> {
    if (!this.isSupported()) {
      throw new Error('Browser Native Speech (Web Speech API) is not supported in this browser.')
    }
    await this.getVoices()
    onProgress?.({
      phase: 'ready',
      loadedBytes: 0,
      totalBytes: 0,
      percent: 100,
      label: 'Browser speech engine ready',
    })
  }

  private resolveVoice(voiceId: string, lang?: string): SpeechSynthesisVoice | null {
    if (!this.isSupported()) return null
    const voices = window.speechSynthesis.getVoices()
    if (voices.length === 0) return null

    const exact = voices.find((v) => v.voiceURI === voiceId || v.name === voiceId)
    if (exact) return exact

    const byLabel = voices.find((v) => `${v.name} (${v.lang})` === voiceId)
    if (byLabel) return byLabel

    if (lang) {
      const langPrefix = lang.split(' ')[0]?.toLowerCase() ?? ''
      const langMatch = voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix))
      if (langMatch) return langMatch
    }

    return voices.find((v) => v.default) ?? voices[0] ?? null
  }

  async speak(text: string, options: SpeakOptions, callbacks: SpeakCallbacks): Promise<void> {
    if (!this.isSupported()) {
      const err = new Error('Browser Native Speech (Web Speech API) is not supported in this browser.')
      callbacks.onError?.(err)
      throw err
    }

    const sessionToken = ++this.activeSessionToken
    this.paused = false
    window.speechSynthesis.cancel()

    const chunks = splitIntoSpeechChunks(text, 220)
    if (chunks.length === 0) {
      callbacks.onEnd?.()
      return
    }

    const voice = this.resolveVoice(options.voiceId, options.lang)
    let started = false

    const abortHandler = () => {
      if (this.activeSessionToken === sessionToken) {
        this.activeSessionToken++
        window.speechSynthesis.cancel()
      }
    }
    options.signal.addEventListener('abort', abortHandler, { once: true })

    try {
      for (const chunk of chunks) {
        if (options.signal.aborted || this.activeSessionToken !== sessionToken) {
          return
        }

        await new Promise<void>((resolve, reject) => {
          const utterance = new SpeechSynthesisUtterance(chunk)
          if (voice) {
            utterance.voice = voice
            utterance.lang = voice.lang
          } else if (options.lang) {
            utterance.lang = options.lang.split(' ')[0] ?? options.lang
          }
          utterance.rate = Math.min(2, Math.max(0.5, options.rate))
          utterance.volume = Math.min(1, Math.max(0, options.volume))

          utterance.onstart = () => {
            if (this.activeSessionToken !== sessionToken) return
            if (!started) {
              started = true
              callbacks.onStart?.()
            }
          }

          utterance.onboundary = (event) => {
            if (this.activeSessionToken !== sessionToken) return
            callbacks.onBoundary?.(event.charIndex)
          }

          utterance.onend = () => {
            resolve()
          }

          utterance.onerror = (event) => {
            if (
              options.signal.aborted ||
              this.activeSessionToken !== sessionToken ||
              event.error === 'canceled' ||
              event.error === 'interrupted'
            ) {
              resolve()
              return
            }
            reject(new Error(`Native speech error: ${event.error || 'unknown failure'}`))
          }

          window.speechSynthesis.speak(utterance)
        })
      }

      if (!options.signal.aborted && this.activeSessionToken === sessionToken) {
        callbacks.onEnd?.()
      }
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err))
      if (!options.signal.aborted && this.activeSessionToken === sessionToken) {
        callbacks.onError?.(error)
      }
      throw error
    } finally {
      options.signal.removeEventListener('abort', abortHandler)
    }
  }

  pause(): void {
    if (!this.isSupported()) return
    this.paused = true
    window.speechSynthesis.pause()
  }

  resume(): void {
    if (!this.isSupported()) return
    if (this.paused || window.speechSynthesis.paused) {
      this.paused = false
      window.speechSynthesis.resume()
    }
  }

  stop(): void {
    this.activeSessionToken++
    this.paused = false
    if (this.isSupported()) {
      window.speechSynthesis.cancel()
    }
  }

  dispose(): void {
    this.stop()
    this.voicesCache = []
  }

  getCachedVoices(): VoiceInfo[] {
    return this.voicesCache
  }
}
