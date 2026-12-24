import type { SpeechSegment } from '@/types/workspace'
import type { ModelLoadProgress, PlaybackState, SynthesizedAudio, TTSProvider } from './types'

export interface PlaybackSnapshot {
  state: PlaybackState
  segmentIndex: number
  currentTimeSec: number
  segmentDurationSec: number
  error: string | null
  buffering: boolean
}

export interface PlaybackEngineHooks {
  onStateChange?: (snapshot: PlaybackSnapshot) => void
  onSegmentChange?: (segmentIndex: number, blockIndex: number) => void
  onProgress?: (progress: ModelLoadProgress) => void
  onError?: (message: string) => void
  onComplete?: () => void
}

const MAX_AUDIO_CACHE_ENTRIES = 12
const LOOKAHEAD_COUNT = 2
const MAX_SYNTH_RETRIES = 2
// Minimal 1-sample silent WAV used to unlock HTMLAudioElement inside a user gesture
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA'

export class PlaybackEngine {
  private provider: TTSProvider
  private hooks: PlaybackEngineHooks
  private segments: SpeechSegment[] = []

  private state: PlaybackState = 'IDLE'
  private segmentIndex = 0
  private currentTimeSec = 0
  private segmentDurationSec = 0
  private error: string | null = null
  private buffering = false

  private voiceId = ''
  private lang = ''
  private rate = 1.0
  private volume = 0.85

  private sessionId = 0
  private abortController: AbortController | null = null
  private prefetchControllers = new Map<string, AbortController>()
  private audioCache = new Map<string, SynthesizedAudio>()
  private inFlightCache = new Map<string, Promise<SynthesizedAudio>>()

  private activeAudio: HTMLAudioElement | null = null
  private sharedAudio: HTMLAudioElement | null = null
  private audioUnlocked = false
  private activeObjectUrl: string | null = null
  private pauseTimer: ReturnType<typeof setTimeout> | null = null

  constructor(provider: TTSProvider, hooks: PlaybackEngineHooks = {}) {
    this.provider = provider
    this.hooks = hooks
  }

  getSnapshot(): PlaybackSnapshot {
    return {
      state: this.state,
      segmentIndex: this.segmentIndex,
      currentTimeSec: this.currentTimeSec,
      segmentDurationSec: this.segmentDurationSec,
      error: this.error,
      buffering: this.buffering,
    }
  }

  private emit() {
    this.hooks.onStateChange?.(this.getSnapshot())
  }

  private setState(next: PlaybackState, error: string | null = null) {
    this.state = next
    this.error = error
    this.emit()
  }

  private cacheKey(segment: SpeechSegment): string {
    return `${this.provider.id}:${this.voiceId}:${segment.id}:${segment.spokenText}`
  }

  setProvider(nextProvider: TTSProvider, resumeIfActive = false) {
    const wasPlaying = this.state === 'PLAYING' || this.state === 'LOADING'
    this.cancelCurrentPlayback()
    this.clearPrefetches()
    this.audioCache.clear()
    this.inFlightCache.clear()
    this.provider = nextProvider
    this.setState(wasPlaying && !resumeIfActive ? 'PAUSED' : 'IDLE')

    if (wasPlaying && resumeIfActive) {
      void this.playSegment(this.segmentIndex)
    }
  }

  setSegments(segments: SpeechSegment[], preserveBlockIndex?: number) {
    this.segments = segments
    this.audioCache.clear()
    this.clearPrefetches()

    if (segments.length === 0) {
      this.segmentIndex = 0
      this.segmentDurationSec = 0
      this.currentTimeSec = 0
      return
    }

    if (preserveBlockIndex !== undefined) {
      const found = segments.findIndex((s) => s.blockIndex === preserveBlockIndex)
      this.segmentIndex = found >= 0 ? found : Math.min(this.segmentIndex, segments.length - 1)
    } else if (this.segmentIndex >= segments.length) {
      this.segmentIndex = segments.length - 1
    }

    this.segmentDurationSec = this.segments[this.segmentIndex]?.estimatedDurationSec ?? 0
    this.emit()
  }

  updateSettings(opts: { voiceId?: string; lang?: string; rate?: number; volume?: number }) {
    const voiceChanged = opts.voiceId !== undefined && opts.voiceId !== this.voiceId
    if (opts.voiceId !== undefined) this.voiceId = opts.voiceId
    if (opts.lang !== undefined) this.lang = opts.lang
    if (opts.rate !== undefined) {
      this.rate = opts.rate
      if (this.activeAudio) {
        this.activeAudio.playbackRate = Math.min(2, Math.max(0.5, this.rate))
      }
    }
    if (opts.volume !== undefined) {
      this.volume = Math.min(1, Math.max(0, opts.volume))
      if (this.activeAudio) {
        this.activeAudio.volume = this.volume
      }
    }
    if (voiceChanged) {
      this.currentTimeSec = 0
      this.audioCache.clear()
      this.clearPrefetches()
      this.emit()
    }
  }

  private findNextSpeakable(fromIndex: number): number {
    for (let i = Math.max(0, fromIndex); i < this.segments.length; i++) {
      if (!this.segments[i]?.skipped) return i
    }
    return -1
  }

  private findPrevSpeakable(fromIndex: number): number {
    for (let i = Math.min(this.segments.length - 1, fromIndex); i >= 0; i--) {
      if (!this.segments[i]?.skipped) return i
    }
    return -1
  }

  private getOrCreateAudioElement(): HTMLAudioElement {
    if (!this.sharedAudio) {
      this.sharedAudio = new Audio()
    }
    return this.sharedAudio
  }

  private unlockAudio() {
    if (this.audioUnlocked || typeof Audio === 'undefined') return
    const el = this.getOrCreateAudioElement()
    const prevVolume = el.volume
    el.muted = true
    el.volume = 0
    el.src = SILENT_WAV_DATA_URI
    el.play()
      .then(() => {
        el.pause()
        el.muted = false
        el.volume = prevVolume
        this.audioUnlocked = true
      })
      .catch(() => {
        el.muted = false
        el.volume = prevVolume
      })
  }

  async playSegment(index: number): Promise<void> {
    if (this.segments.length === 0) return

    const targetIndex = this.findNextSpeakable(index)
    if (targetIndex < 0) {
      this.cancelCurrentPlayback()
      this.setState('COMPLETED')
      this.hooks.onComplete?.()
      return
    }

    // Unlock the reusable audio element synchronously within the user's click gesture
    // so playback still succeeds after async ONNX synthesis finishes.
    if (this.provider.synthesize) {
      this.unlockAudio()
    }

    this.cancelCurrentPlayback()
    const mySession = ++this.sessionId
    const controller = new AbortController()
    this.abortController = controller

    this.segmentIndex = targetIndex
    this.currentTimeSec = 0
    const segment = this.segments[targetIndex]!
    this.segmentDurationSec = segment.estimatedDurationSec
    this.buffering = true
    this.hooks.onSegmentChange?.(targetIndex, segment.blockIndex)
    this.setState('LOADING')

    try {
      await this.provider.initialize(this.voiceId, this.hooks.onProgress, controller.signal)
      if (this.sessionId !== mySession || controller.signal.aborted) return

      if (this.provider.synthesize) {
        const audio = await this.getOrSynthesizeAudio(segment, controller.signal)
        if (this.sessionId !== mySession || controller.signal.aborted) return

        // Kick off lookahead prefetch for upcoming segments
        this.prefetchAhead(targetIndex)
        await this.playAudioBuffer(audio, mySession, controller.signal)
      } else if (this.provider.speak) {
        this.buffering = false
        await this.provider.speak(
          segment.spokenText,
          {
            voiceId: this.voiceId,
            lang: this.lang,
            rate: this.rate,
            volume: this.volume,
            signal: controller.signal,
          },
          {
            onStart: () => {
              if (this.sessionId !== mySession) return
              this.setState('PLAYING')
            },
            onError: (err) => {
              if (this.sessionId !== mySession) return
              this.handlePlaybackError(err)
            },
          },
        )
      }

      if (this.sessionId !== mySession || controller.signal.aborted) return

      // Advance to the next speakable segment after natural pause
      const nextIndex = this.findNextSpeakable(targetIndex + 1)
      if (nextIndex < 0) {
        this.buffering = false
        this.currentTimeSec = this.segmentDurationSec
        this.setState('COMPLETED')
        this.hooks.onComplete?.()
        return
      }

      const pauseMs = Math.max(0, segment.pauseAfterMs / Math.max(0.5, this.rate))
      await new Promise<void>((resolve) => {
        this.pauseTimer = setTimeout(resolve, pauseMs)
      })
      this.pauseTimer = null

      if (this.sessionId === mySession && !controller.signal.aborted && this.state === 'PLAYING') {
        void this.playSegment(nextIndex)
      }
    } catch (err) {
      if (
        controller.signal.aborted ||
        this.sessionId !== mySession ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return
      }
      this.handlePlaybackError(err instanceof Error ? err : new Error(String(err)))
    }
  }

  private handlePlaybackError(err: Error) {
    this.buffering = false
    this.setState('ERROR', err.message)
    this.hooks.onError?.(err.message)
  }

  private async getOrSynthesizeAudio(
    segment: SpeechSegment,
    signal: AbortSignal,
  ): Promise<SynthesizedAudio> {
    const key = this.cacheKey(segment)
    const cached = this.audioCache.get(key)
    if (cached) return cached

    const inFlight = this.inFlightCache.get(key)
    if (inFlight) return inFlight

    const run = async (): Promise<SynthesizedAudio> => {
      let lastError: Error | null = null
      for (let attempt = 0; attempt <= MAX_SYNTH_RETRIES; attempt++) {
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError')
        try {
          const result = await this.provider.synthesize!(segment.spokenText, {
            voiceId: this.voiceId,
            lang: this.lang,
            rate: this.rate,
            volume: this.volume,
            signal,
          })
          this.setCachedAudio(key, result)
          return result
        } catch (err) {
          if (signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
            throw err
          }
          lastError = err instanceof Error ? err : new Error(String(err))
          if (attempt < MAX_SYNTH_RETRIES) {
            await new Promise((r) => setTimeout(r, 250 * (attempt + 1)))
          }
        }
      }
      throw lastError ?? new Error('Speech synthesis failed.')
    }

    const promise = run().finally(() => {
      this.inFlightCache.delete(key)
    })
    this.inFlightCache.set(key, promise)
    return promise
  }

  private setCachedAudio(key: string, audio: SynthesizedAudio) {
    if (this.audioCache.size >= MAX_AUDIO_CACHE_ENTRIES) {
      const oldestKey = this.audioCache.keys().next().value
      if (oldestKey !== undefined) {
        this.audioCache.delete(oldestKey)
      }
    }
    this.audioCache.set(key, audio)
  }

  private prefetchAhead(fromIndex: number) {
    if (!this.provider.synthesize) return
    let queued = 0
    for (let i = fromIndex + 1; i < this.segments.length && queued < LOOKAHEAD_COUNT; i++) {
      const seg = this.segments[i]
      if (!seg || seg.skipped) continue
      const key = this.cacheKey(seg)
      if (this.audioCache.has(key) || this.inFlightCache.has(key)) {
        queued++
        continue
      }
      const ctrl = new AbortController()
      this.prefetchControllers.set(key, ctrl)
      void this.getOrSynthesizeAudio(seg, ctrl.signal)
        .catch(() => {
          // Prefetch errors are retried on demand when playback reaches this segment
        })
        .finally(() => {
          this.prefetchControllers.delete(key)
        })
      queued++
    }
  }

  private async playAudioBuffer(
    audio: SynthesizedAudio,
    mySession: number,
    signal: AbortSignal,
  ): Promise<void> {
    this.releaseActiveAudio()

    // Clone buffer before Blob creation so cached ArrayBuffer stays reusable/transfer-safe
    const blob = new Blob([audio.buffer.slice(0)], { type: audio.mimeType })
    const url = URL.createObjectURL(blob)
    const element = this.getOrCreateAudioElement()
    element.muted = false
    element.src = url
    element.playbackRate = Math.min(2, Math.max(0.5, this.rate))
    element.volume = this.volume

    this.activeObjectUrl = url
    this.activeAudio = element
    this.buffering = false

    await new Promise<void>((resolve, reject) => {
      const cleanup = () => {
        element.onloadedmetadata = null
        element.ontimeupdate = null
        element.onended = null
        element.onerror = null
        signal.removeEventListener('abort', onAbort)
      }

      const onAbort = () => {
        cleanup()
        this.releaseActiveAudio()
        resolve()
      }

      signal.addEventListener('abort', onAbort, { once: true })

      element.onloadedmetadata = () => {
        if (this.sessionId !== mySession) return
        if (Number.isFinite(element.duration) && element.duration > 0) {
          this.segmentDurationSec = element.duration
          this.emit()
        }
      }

      element.ontimeupdate = () => {
        if (this.sessionId !== mySession) return
        this.currentTimeSec = element.currentTime
        this.emit()
      }

      element.onended = () => {
        if (this.sessionId === mySession) {
          this.currentTimeSec = Number.isFinite(element.duration) && element.duration > 0
            ? element.duration
            : this.segmentDurationSec
          this.emit()
        }
        cleanup()
        this.releaseActiveAudio()
        resolve()
      }

      element.onerror = () => {
        cleanup()
        this.releaseActiveAudio()
        reject(new Error('Failed to decode or play synthesized audio.'))
      }

      element
        .play()
        .then(() => {
          if (this.sessionId === mySession) {
            this.setState('PLAYING')
          }
        })
        .catch((err) => {
          cleanup()
          this.releaseActiveAudio()
          reject(err instanceof Error ? err : new Error(String(err)))
        })
    })
  }

  private releaseActiveAudio() {
    if (this.activeAudio) {
      this.activeAudio.pause()
      this.activeAudio.src = ''
      this.activeAudio = null
    }
    if (this.activeObjectUrl) {
      URL.revokeObjectURL(this.activeObjectUrl)
      this.activeObjectUrl = null
    }
  }

  private clearPrefetches() {
    for (const [, ctrl] of this.prefetchControllers) {
      ctrl.abort()
    }
    this.prefetchControllers.clear()
  }

  private cancelCurrentPlayback() {
    this.sessionId++
    if (this.pauseTimer) {
      clearTimeout(this.pauseTimer)
      this.pauseTimer = null
    }
    this.abortController?.abort()
    this.abortController = null
    this.releaseActiveAudio()
    this.provider.stop()
    this.buffering = false
  }

  pause(): void {
    if (this.state !== 'PLAYING' && this.state !== 'LOADING') return
    if (this.activeAudio) {
      this.activeAudio.pause()
    } else {
      this.provider.pause()
    }
    this.setState('PAUSED')
  }

  resume(): void {
    if (this.state === 'PAUSED') {
      if (this.activeAudio) {
        void this.activeAudio.play().then(() => this.setState('PLAYING'))
      } else {
        this.provider.resume()
        this.setState('PLAYING')
      }
      return
    }
    void this.playSegment(this.segmentIndex)
  }

  togglePlayPause(): void {
    if (this.state === 'PLAYING' || this.state === 'LOADING') {
      this.pause()
    } else if (this.state === 'PAUSED') {
      this.resume()
    } else if (this.state === 'COMPLETED') {
      void this.playSegment(0)
    } else {
      void this.playSegment(this.segmentIndex)
    }
  }

  stop(): void {
    this.cancelCurrentPlayback()
    this.currentTimeSec = 0
    this.segmentIndex = 0
    this.setState('IDLE')
    const first = this.segments[0]
    if (first) {
      this.hooks.onSegmentChange?.(0, first.blockIndex)
    }
  }

  nextSegment(): void {
    const next = this.findNextSpeakable(this.segmentIndex + 1)
    if (next < 0) return
    if (this.state === 'PLAYING' || this.state === 'LOADING') {
      void this.playSegment(next)
    } else {
      this.segmentIndex = next
      const seg = this.segments[next]!
      this.segmentDurationSec = seg.estimatedDurationSec
      this.currentTimeSec = 0
      this.hooks.onSegmentChange?.(next, seg.blockIndex)
      this.emit()
    }
  }

  prevSegment(): void {
    const prev = this.findPrevSpeakable(this.segmentIndex - 1)
    if (prev < 0) return
    if (this.state === 'PLAYING' || this.state === 'LOADING') {
      void this.playSegment(prev)
    } else {
      this.segmentIndex = prev
      const seg = this.segments[prev]!
      this.segmentDurationSec = seg.estimatedDurationSec
      this.currentTimeSec = 0
      this.hooks.onSegmentChange?.(prev, seg.blockIndex)
      this.emit()
    }
  }

  seekBySeconds(deltaSeconds: number): void {
    if (this.activeAudio && Number.isFinite(this.activeAudio.duration)) {
      const target = Math.min(
        this.activeAudio.duration,
        Math.max(0, this.activeAudio.currentTime + deltaSeconds),
      )
      this.activeAudio.currentTime = target
      this.currentTimeSec = target
      this.emit()
    } else if (deltaSeconds < 0) {
      this.prevSegment()
    } else {
      this.nextSegment()
    }
  }

  dispose(): void {
    this.cancelCurrentPlayback()
    this.clearPrefetches()
    this.audioCache.clear()
    this.inFlightCache.clear()
  }
}
