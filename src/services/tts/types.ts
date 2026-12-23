import type { EngineType } from '@/types/workspace'

export type PlaybackState =
  | 'IDLE'
  | 'LOADING'
  | 'PLAYING'
  | 'PAUSED'
  | 'COMPLETED'
  | 'ERROR'
  | 'CANCELLED'

export interface VoiceInfo {
  id: string
  name: string
  lang: string
  engine: EngineType
  localService?: boolean
  sizeMb?: number
  quality?: string
  cached?: boolean
}

export interface ModelLoadProgress {
  phase: 'downloading' | 'initializing' | 'synthesizing' | 'ready' | 'error'
  loadedBytes: number
  totalBytes: number
  percent: number
  label: string
}

export interface ProviderCapabilities {
  supportsAudioBuffer: boolean
  supportsSeeking: boolean
  supportsWordBoundary: boolean
  supportsOfflineCache: boolean
  supportsWebGpu: boolean
  crossOriginIsolated: boolean
}

export interface SynthesizedAudio {
  buffer: ArrayBuffer
  mimeType: string
  durationSec: number | null
}

export interface SpeakCallbacks {
  onStart?: () => void
  onEnd?: () => void
  onError?: (err: Error) => void
  onBoundary?: (charIndex: number) => void
}

export interface SpeakOptions {
  voiceId: string
  lang?: string
  rate: number
  volume: number
  signal: AbortSignal
}

export interface TTSProvider {
  readonly id: EngineType
  isSupported(): boolean
  getCapabilities(): ProviderCapabilities
  getVoices(): Promise<VoiceInfo[]>
  initialize(voiceId: string, onProgress?: (progress: ModelLoadProgress) => void, signal?: AbortSignal): Promise<void>
  synthesize?(text: string, options: SpeakOptions): Promise<SynthesizedAudio>
  speak?(text: string, options: SpeakOptions, callbacks: SpeakCallbacks): Promise<void>
  pause(): void
  resume(): void
  stop(): void
  dispose(): void
}
