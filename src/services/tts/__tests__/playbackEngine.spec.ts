import { describe, expect, it, vi } from 'vitest'
import { PlaybackEngine } from '../playbackEngine'
import type { PlaybackState, SpeakCallbacks, SpeakOptions, TTSProvider } from '../types'
import type { SpeechSegment } from '@/types/workspace'

function makeSegment(index: number, text = `Paragraph ${index}`): SpeechSegment {
  return {
    id: `seg-${index}`,
    index,
    blockIndex: index,
    blockType: 'paragraph',
    headingId: null,
    sectionTitle: 'Intro',
    rawText: text,
    spokenText: text,
    pauseAfterMs: 0,
    estimatedDurationSec: 2,
    position: null,
    skipped: false,
  }
}

function createMockSpeakProvider(id: 'native' | 'piper' = 'native'): TTSProvider & {
  spoken: string[]
  stopCalls: number
} {
  const spoken: string[] = []
  let stopCalls = 0
  return {
    id,
    spoken,
    get stopCalls() {
      return stopCalls
    },
    isSupported: () => true,
    getCapabilities: () => ({
      supportsAudioBuffer: false,
      supportsSeeking: false,
      supportsWordBoundary: true,
      supportsOfflineCache: false,
      supportsWebGpu: false,
      crossOriginIsolated: false,
    }),
    getVoices: async () => [],
    initialize: async () => {},
    speak: async (text: string, options: SpeakOptions, callbacks: SpeakCallbacks) => {
      spoken.push(text)
      if (options.signal.aborted) return
      callbacks.onStart?.()
      await new Promise((r) => setTimeout(r, 5))
      if (!options.signal.aborted) callbacks.onEnd?.()
    },
    pause: () => {},
    resume: () => {},
    stop: () => {
      stopCalls++
    },
    dispose: () => {},
  }
}

describe('PlaybackEngine', () => {
  it('transitions IDLE -> LOADING -> PLAYING -> COMPLETED across segments', async () => {
    const states: PlaybackState[] = []
    const provider = createMockSpeakProvider()
    const engine = new PlaybackEngine(provider, {
      onStateChange: (s) => states.push(s.state),
    })

    engine.setSegments([makeSegment(0), makeSegment(1)])
    await engine.playSegment(0)
    await new Promise((r) => setTimeout(r, 40))

    expect(states).toContain('LOADING')
    expect(states).toContain('PLAYING')
    expect(states).toContain('COMPLETED')
    expect(engine.getSnapshot().currentTimeSec).toBe(engine.getSnapshot().segmentDurationSec)
    expect(provider.spoken).toEqual(['Paragraph 0', 'Paragraph 1'])
  })

  it('transitions to ERROR and invokes onError on synthesis failure', async () => {
    const onError = vi.fn()
    const failingProvider: TTSProvider = {
      id: 'native',
      isSupported: () => true,
      getCapabilities: () => ({
        supportsAudioBuffer: false,
        supportsSeeking: false,
        supportsWordBoundary: false,
        supportsOfflineCache: false,
        supportsWebGpu: false,
        crossOriginIsolated: false,
      }),
      getVoices: async () => [],
      initialize: async () => {
        throw new Error('Engine init failed')
      },
      pause: () => {},
      resume: () => {},
      stop: () => {},
      dispose: () => {},
    }

    const engine = new PlaybackEngine(failingProvider, { onError })
    engine.setSegments([makeSegment(0)])
    await engine.playSegment(0)

    expect(engine.getSnapshot().state).toBe('ERROR')
    expect(onError).toHaveBeenCalledWith('Engine init failed')
  })

  it('cancels previous provider cleanly when switching providers', async () => {
    const native = createMockSpeakProvider('native')
    const piper = createMockSpeakProvider('piper')
    const engine = new PlaybackEngine(native)
    engine.setSegments([makeSegment(0), makeSegment(1)])

    void engine.playSegment(0)
    const stopsBefore = native.stopCalls
    engine.setProvider(piper, false)

    expect(native.stopCalls).toBeGreaterThan(stopsBefore)
    expect(engine.getSnapshot().segmentIndex).toBe(0)
  })
})
