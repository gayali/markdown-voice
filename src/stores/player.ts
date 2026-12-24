import { computed, ref, watch } from 'vue'
import { defineStore } from 'pinia'
import {
  buildSpeechSegments,
  formatDuration,
  formatRemainingLabel,
} from '@/services/markdown/speechTransform'
import { DEFAULT_AI_VOICE, getPiperVoiceMeta, PIPER_VOICE_CATALOG } from '@/services/tts/modelCatalog'
import { NativeSpeechProvider } from '@/services/tts/nativeProvider'
import { PiperSpeechProvider } from '@/services/tts/piperProvider'
import { PlaybackEngine } from '@/services/tts/playbackEngine'
import type {
  ModelLoadProgress,
  PlaybackState,
  TTSProvider,
  VoiceInfo,
} from '@/services/tts/types'
import type { EngineType, NarrationRules, PronunciationEntry } from '@/types/workspace'
import { useDocumentStore } from './document'
import { useNotificationsStore } from './notifications'

export const usePlayerStore = defineStore('player', () => {
  const documentStore = useDocumentStore()
  const notifications = useNotificationsStore()

  const nativeProvider = new NativeSpeechProvider()
  const piperProvider = new PiperSpeechProvider()

  const playbackState = ref<PlaybackState>('IDLE')
  const buffering = ref(false)
  const playbackError = ref<string | null>(null)
  const activeSegmentIndex = ref(0)
  const activeBlockIndex = ref(0)
  const currentTimeSec = ref(0)
  const segmentDurationSec = ref(0)

  const isVsCodeHost =
    typeof window !== 'undefined' && typeof window.acquireVsCodeApi === 'function'
  const engine = ref<EngineType>(isVsCodeHost ? 'native' : 'piper')
  const nativeVoice = ref('')
  const nativeLang = ref('en-US')
  const piperVoice = ref(DEFAULT_AI_VOICE)

  const nativeVoices = ref<VoiceInfo[]>([])
  const piperVoices = ref<VoiceInfo[]>([])
  const cachedPiperVoices = ref<string[]>([])

  const nativeSupported = ref(nativeProvider.isSupported())
  const piperSupported = ref(piperProvider.isSupported())
  const piperCapabilities = ref(piperProvider.getCapabilities())

  const piperStatus = ref<'idle' | 'downloading' | 'initializing' | 'synthesizing' | 'ready' | 'error'>('idle')
  const piperProgress = ref(0)
  const piperPhaseLabel = ref('')
  const piperStatusText = ref('')

  const speed = ref(1.0)
  const volume = ref(85)
  const isMuted = ref(false)

  const narrationRules = ref<NarrationRules>({
    codeBlocks: 'literal',
    inlineCode: 'normal',
    pauseAfterHeadings: true,
    pauseAtBullets: true,
    readLinkUrls: false,
    readImageAlt: true,
    readTablesNaturally: true,
  })
  const pronunciationList = ref<PronunciationEntry[]>([
    { term: 'ONNX', spokenAs: 'on-ex' },
    { term: 'kubectl', spokenAs: 'cube-control' },
  ])

  function activeProvider(): TTSProvider {
    return engine.value === 'piper' ? piperProvider : nativeProvider
  }

  function effectiveVoiceId(): string {
    return engine.value === 'piper' ? piperVoice.value : nativeVoice.value
  }

  function effectiveVolume(): number {
    return isMuted.value ? 0 : Math.min(1, Math.max(0, volume.value / 100))
  }

  const speechSegments = computed(() =>
    buildSpeechSegments(documentStore.parsed, narrationRules.value, pronunciationList.value),
  )

  const playbackEngine = new PlaybackEngine(activeProvider(), {
    onStateChange(snapshot) {
      playbackState.value = snapshot.state
      buffering.value = snapshot.buffering
      playbackError.value = snapshot.error
      activeSegmentIndex.value = snapshot.segmentIndex
      currentTimeSec.value = snapshot.currentTimeSec
      segmentDurationSec.value = snapshot.segmentDurationSec
    },
    onSegmentChange(segmentIndex, blockIndex) {
      activeSegmentIndex.value = segmentIndex
      activeBlockIndex.value = blockIndex
      const pct = Math.round(((blockIndex + 1) / documentStore.totalBlocks) * 100)
      documentStore.recordProgress(blockIndex, segmentIndex, pct)
    },
    onProgress(progress: ModelLoadProgress) {
      if (engine.value !== 'piper') return
      piperStatus.value = progress.phase
      piperProgress.value = progress.percent
      piperPhaseLabel.value = progress.label
      piperStatusText.value = progress.phase === 'ready' ? 'Ready' : progress.label
    },
    onError(message) {
      if (engine.value === 'piper') {
        piperStatus.value = 'error'
        piperStatusText.value = message
      }
      notifications.error(message)
    },
  })

  // Sync segments & settings into playback engine
  playbackEngine.updateSettings({
    voiceId: effectiveVoiceId(),
    lang: nativeLang.value,
    rate: speed.value,
    volume: effectiveVolume(),
  })
  playbackEngine.setSegments(speechSegments.value, activeBlockIndex.value)

  watch(speechSegments, (segments) => {
    playbackEngine.setSegments(segments, activeBlockIndex.value)
  })

  watch([engine, nativeVoice, nativeLang, piperVoice, speed, volume, isMuted], () => {
    playbackEngine.updateSettings({
      voiceId: effectiveVoiceId(),
      lang: nativeLang.value,
      rate: speed.value,
      volume: effectiveVolume(),
    })
  })

  const isPlaying = computed(() => playbackState.value === 'PLAYING')
  const isLoading = computed(() => playbackState.value === 'LOADING' || buffering.value)

  const progressPercent = computed(() => {
    if (documentStore.isEmpty || documentStore.parsed.blocks.length === 0) return 0
    return Math.min(100, Math.round(((activeBlockIndex.value + 1) / documentStore.totalBlocks) * 100))
  })

  const totalEstimatedSec = computed(() => {
    const rate = Math.max(0.5, speed.value)
    return speechSegments.value.reduce((sum, seg) => sum + seg.estimatedDurationSec / rate, 0)
  })

  const elapsedEstimatedSec = computed(() => {
    if (documentStore.isEmpty) return 0
    if (playbackState.value === 'COMPLETED') {
      return totalEstimatedSec.value
    }
    const rate = Math.max(0.5, speed.value)
    let elapsed = 0
    for (let i = 0; i < activeSegmentIndex.value && i < speechSegments.value.length; i++) {
      elapsed += (speechSegments.value[i]?.estimatedDurationSec ?? 0) / rate
    }
    const activeSegEstimated = (speechSegments.value[activeSegmentIndex.value]?.estimatedDurationSec ?? 0) / rate
    const activeContribution = Math.min(currentTimeSec.value, activeSegEstimated)
    return Math.min(totalEstimatedSec.value, elapsed + activeContribution)
  })

  const remainingLabel = computed(() => {
    if (documentStore.isEmpty) return '0s'
    const remaining = Math.max(0, totalEstimatedSec.value - elapsedEstimatedSec.value)
    const prefix = engine.value === 'native' ? '~' : ''
    return `${prefix}${formatRemainingLabel(remaining)}`
  })

  const formattedCurrentTime = computed(() => formatDuration(elapsedEstimatedSec.value))
  const formattedTotalTime = computed(() => formatDuration(totalEstimatedSec.value))

  const activeSection = computed(() => {
    const headings = documentStore.parsed.headings
    for (let i = headings.length - 1; i >= 0; i--) {
      if (headings[i]!.blockIndex <= activeBlockIndex.value) {
        return headings[i]!
      }
    }
    return null
  })

  const activeSectionTitle = computed(() => activeSection.value?.text ?? 'Document')
  const activeHeadingId = computed(() => activeSection.value?.id ?? null)

  const activeSegment = computed(() => speechSegments.value[activeSegmentIndex.value] ?? null)

  const engineSidebarLabel = computed(() =>
    engine.value === 'native' ? 'Browser Speech' : 'AI Voice',
  )

  const engineBadgeText = computed(() => {
    if (engine.value === 'native') {
      return nativeVoice.value || 'Browser Speech'
    }
    return getPiperVoiceMeta(piperVoice.value)?.label ?? piperVoice.value
  })

  async function refreshVoices() {
    if (nativeSupported.value) {
      const voices = await nativeProvider.getVoices()
      nativeVoices.value = voices
      if (!nativeVoice.value && voices.length > 0) {
        const femaleHint = /\b(zira|aria|jenny|ava|emma|samantha|victoria|karen|moira|tessa|fiona|susan|hazel|libby|sonia|natasha|female|google uk english female|google us english)\b/i
        const preferred =
          voices.find((v) => v.lang.toLowerCase().startsWith('en') && femaleHint.test(v.name)) ??
          voices.find((v) => femaleHint.test(v.name)) ??
          voices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
          voices[0]!
        nativeVoice.value = preferred.id
      }
    }

    if (piperSupported.value) {
      const voices = await piperProvider.getVoices()
      piperVoices.value = voices
      cachedPiperVoices.value = voices.filter((v) => v.cached).map((v) => v.id)
      if (cachedPiperVoices.value.includes(piperVoice.value) && piperStatus.value === 'idle') {
        piperStatus.value = 'ready'
        piperStatusText.value = 'Ready'
      }
    }
  }

  function togglePlayPause() {
    if (documentStore.isEmpty) return
    playbackEngine.togglePlayPause()
  }

  function stop() {
    playbackEngine.stop()
    activeBlockIndex.value = 0
  }

  function jumpToBlock(blockIndex: number, autoPlay = false) {
    const maxBlock = Math.max(0, documentStore.parsed.blocks.length - 1)
    const clampedBlock = Math.min(Math.max(0, blockIndex), maxBlock)
    activeBlockIndex.value = clampedBlock

    const segIdx = speechSegments.value.findIndex((s) => s.blockIndex === clampedBlock)
    const targetSeg = segIdx >= 0 ? segIdx : 0
    activeSegmentIndex.value = targetSeg

    const pct = Math.round(((clampedBlock + 1) / documentStore.totalBlocks) * 100)
    documentStore.recordProgress(clampedBlock, targetSeg, pct)

    if (autoPlay && !documentStore.isEmpty) {
      void playbackEngine.playSegment(targetSeg)
    }
  }

  function nextPara() {
    playbackEngine.nextSegment()
  }

  function prevPara() {
    playbackEngine.prevSegment()
  }

  function seekBySeconds(deltaSeconds: number) {
    playbackEngine.seekBySeconds(deltaSeconds)
  }

  function seekPercent(percent: number) {
    const clamped = Math.min(100, Math.max(0, percent))
    const total = documentStore.totalBlocks
    const targetBlock = Math.round((clamped / 100) * total) - 1
    jumpToBlock(targetBlock, isPlaying.value)
  }

  function setEngine(nextEngine: EngineType) {
    if (engine.value === nextEngine) return
    engine.value = nextEngine
    playbackEngine.setProvider(activeProvider(), isPlaying.value)
    playbackEngine.updateSettings({
      voiceId: effectiveVoiceId(),
      lang: nativeLang.value,
      rate: speed.value,
      volume: effectiveVolume(),
    })
  }

  function toggleMute() {
    isMuted.value = !isMuted.value
  }

  async function initPiperModel(options: { silent?: boolean } = {}) {
    if (!piperSupported.value) {
      if (!options.silent) {
        notifications.error('AI Voice is not supported in this browser.')
      }
      return
    }
    try {
      piperStatus.value = 'initializing'
      piperStatusText.value = 'Loading…'
      await piperProvider.initialize(piperVoice.value, (progress) => {
        piperStatus.value = progress.phase
        piperProgress.value = progress.percent
        piperPhaseLabel.value = progress.label
        piperStatusText.value = progress.phase === 'ready' ? 'Ready' : progress.label
      })
      cachedPiperVoices.value = await piperProvider.listCachedVoices()
      piperVoices.value = await piperProvider.getVoices()
      if (!options.silent) {
        const label = getPiperVoiceMeta(piperVoice.value)?.label ?? piperVoice.value
        notifications.success(`${label} ready.`)
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      piperStatus.value = 'error'
      piperStatusText.value = msg
      notifications.error(`Failed to load AI Voice: ${msg}`)
    }
  }

  async function prefetchAllPiperVoices() {
    if (!piperSupported.value) return
    const existing = await piperProvider.listCachedVoices().catch(() => [])
    cachedPiperVoices.value = existing

    const missing = PIPER_VOICE_CATALOG.filter(
      (meta) => meta.id !== piperVoice.value && !cachedPiperVoices.value.includes(meta.id),
    )
    if (missing.length === 0) return

    await Promise.allSettled(
      missing.map(async (meta) => {
        const updated = await piperProvider.prefetchVoice(meta.id)
        cachedPiperVoices.value = updated
        piperVoices.value = await piperProvider.getVoices()
      }),
    )
  }

  async function removeCachedPiperModel(voiceId: string) {
    try {
      cachedPiperVoices.value = await piperProvider.removeCachedVoice(voiceId)
      piperVoices.value = await piperProvider.getVoices()
      if (piperVoice.value === voiceId) {
        piperStatus.value = 'idle'
        piperStatusText.value = ''
      }
      const label = getPiperVoiceMeta(voiceId)?.label ?? voiceId
      notifications.info(`Removed ${label}.`)
    } catch (err) {
      notifications.error(err instanceof Error ? err.message : String(err))
    }
  }

  function addPronunciation(term: string, spokenAs: string) {
    const cleanTerm = term.trim()
    const cleanSpoken = spokenAs.trim()
    if (!cleanTerm || !cleanSpoken) return false
    pronunciationList.value.push({ term: cleanTerm, spokenAs: cleanSpoken })
    return true
  }

  function updatePronunciation(index: number, term: string, spokenAs: string) {
    const cleanTerm = term.trim()
    const cleanSpoken = spokenAs.trim()
    if (!cleanTerm || !cleanSpoken || !pronunciationList.value[index]) return false
    pronunciationList.value[index] = { term: cleanTerm, spokenAs: cleanSpoken }
    return true
  }

  function removePronunciation(index: number) {
    pronunciationList.value.splice(index, 1)
  }

  function replacePronunciationList(entries: PronunciationEntry[]) {
    pronunciationList.value = entries.map((e) => ({ term: e.term.trim(), spokenAs: e.spokenAs.trim() }))
  }

  function previewPhrase(text: string) {
    const temp = buildSpeechSegments(
      {
        blocks: [{ type: 'paragraph', text, children: [{ type: 'text', value: text }], position: null }],
        headings: [],
        wordCount: text.split(/\s+/).length,
        lineCount: 1,
      },
      narrationRules.value,
      pronunciationList.value,
    )
    const seg = temp[0]
    if (!seg || seg.skipped) return
    const controller = new AbortController()
    const provider = activeProvider()
    if (provider.speak) {
      void provider.speak(
        seg.spokenText,
        {
          voiceId: effectiveVoiceId(),
          lang: nativeLang.value,
          rate: speed.value,
          volume: effectiveVolume(),
          signal: controller.signal,
        },
        {},
      )
    }
  }

  function configurePiperRuntime(config: { wasmBaseUrl?: string; numThreads?: number }) {
    piperProvider.configureRuntime(config)
  }

  function dispose() {
    playbackEngine.dispose()
    nativeProvider.dispose()
    piperProvider.dispose()
  }

  return {
    playbackState,
    buffering,
    playbackError,
    isPlaying,
    isLoading,
    activeSegmentIndex,
    activeBlockIndex,
    activeSegment,
    currentTimeSec,
    segmentDurationSec,
    speechSegments,
    engine,
    nativeVoice,
    nativeLang,
    piperVoice,
    nativeVoices,
    piperVoices,
    cachedPiperVoices,
    nativeSupported,
    piperSupported,
    piperCapabilities,
    piperStatus,
    piperProgress,
    piperPhaseLabel,
    piperStatusText,
    speed,
    volume,
    isMuted,
    narrationRules,
    pronunciationList,
    progressPercent,
    totalEstimatedSec,
    elapsedEstimatedSec,
    remainingLabel,
    formattedCurrentTime,
    formattedTotalTime,
    activeSection,
    activeSectionTitle,
    activeHeadingId,
    engineSidebarLabel,
    engineBadgeText,
    refreshVoices,
    togglePlayPause,
    stop,
    jumpToBlock,
    nextPara,
    prevPara,
    seekBySeconds,
    seekPercent,
    setEngine,
    toggleMute,
    initPiperModel,
    prefetchAllPiperVoices,
    removeCachedPiperModel,
    addPronunciation,
    updatePronunciation,
    removePronunciation,
    replacePronunciationList,
    previewPhrase,
    configurePiperRuntime,
    dispose,
  }
})
