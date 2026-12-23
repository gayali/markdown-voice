<script setup lang="ts">
import { computed } from 'vue'
import {
  Headphones,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-vue-next'
import { useDocumentStore } from '@/stores/document'
import { usePlayerStore } from '@/stores/player'
import { useWorkspaceStore } from '@/stores/workspace'

const documentStore = useDocumentStore()
const playerStore = usePlayerStore()
const workspaceStore = useWorkspaceStore()

const speedOptions = [0.75, 1, 1.25, 1.5, 1.75, 2]

const nowPlayingTitle = computed(() => {
  if (documentStore.isEmpty) return 'No document loaded'
  return `${playerStore.activeSectionTitle} · ¶ ${playerStore.activeBlockIndex + 1} of ${documentStore.totalBlocks}`
})

const seekerPercent = computed(() => {
  if (documentStore.isEmpty) return 0
  if (playerStore.playbackState === 'COMPLETED') return 100
  if (playerStore.totalEstimatedSec > 0) {
    return Math.min(
      100,
      Math.max(0, Math.round((playerStore.elapsedEstimatedSec / playerStore.totalEstimatedSec) * 100)),
    )
  }
  return playerStore.progressPercent
})

const effectiveVolumePercent = computed(() => (playerStore.isMuted ? 0 : playerStore.volume))

const trackEmptyColor = computed(() =>
  workspaceStore.isDark
    ? 'var(--color-dark-surface-variant)'
    : 'var(--color-light-surface-variant)',
)

const seekerTrackStyle = computed(() => ({
  background: `linear-gradient(to right, currentColor ${seekerPercent.value}%, ${trackEmptyColor.value} ${seekerPercent.value}%)`,
}))

const volumeTrackStyle = computed(() => ({
  background: `linear-gradient(to right, currentColor ${effectiveVolumePercent.value}%, ${trackEmptyColor.value} ${effectiveVolumePercent.value}%)`,
}))

function onScrubberInput(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  playerStore.seekPercent(value)
}

function onVolumeInput(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  playerStore.volume = value
  if (value > 0 && playerStore.isMuted) {
    playerStore.isMuted = false
  }
}
</script>

<template>
  <footer
    class="fixed bottom-0 inset-x-0 z-30 h-[76px] px-gutter-lg border-t border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest flex items-center justify-between gap-gutter-lg"
  >
    <!-- Left: Now Playing Section & Engine -->
    <div class="flex items-center gap-gutter-md min-w-0 w-1/4">
      <div
        class="w-9 h-9 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-center text-light-primary dark:text-dark-primary shrink-0"
      >
        <Headphones class="w-4 h-4" />
      </div>
      <div class="flex flex-col min-w-0">
        <span class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
          {{ nowPlayingTitle }}
        </span>
        <span
          class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate"
        >
          {{ playerStore.isLoading ? 'Generating audio…' : playerStore.engineBadgeText }}
        </span>
      </div>
    </div>

    <!-- Center: Transport Controls + Progress Bar -->
    <div class="flex-1 max-w-xl flex flex-col items-center gap-gutter-xs">
      <div class="flex items-center gap-gutter-sm">
        <button
          type="button"
          aria-label="Previous paragraph"
          title="Previous paragraph (K)"
          class="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
          @click="playerStore.prevPara()"
        >
          <SkipBack class="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Rewind 10 seconds"
          title="Rewind 10s"
          class="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
          @click="playerStore.seekBySeconds(-10)"
        >
          <RotateCcw class="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Play or pause"
          title="Play / Pause (Space)"
          class="inline-flex items-center justify-center w-9 h-9 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container hover:opacity-90 transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          @click="playerStore.togglePlayPause()"
        >
          <Loader2 v-if="playerStore.isLoading" class="w-4 h-4 animate-spin" />
          <Pause v-else-if="playerStore.isPlaying" class="w-4 h-4" />
          <Play v-else class="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Forward 10 seconds"
          title="Forward 10s (L)"
          class="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
          @click="playerStore.seekBySeconds(10)"
        >
          <RotateCw class="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Next paragraph"
          title="Next paragraph (J)"
          class="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
          @click="playerStore.nextPara()"
        >
          <SkipForward class="w-4 h-4" />
        </button>
      </div>

      <div class="w-full flex items-center gap-gutter-sm">
        <span
          class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums"
        >
          {{ playerStore.formattedCurrentTime }}
        </span>
        <input
          type="range"
          min="0"
          max="100"
          :value="seekerPercent"
          aria-label="Playback progress"
          class="flex-1 text-light-primary dark:text-dark-primary h-1 rounded-full"
          :style="seekerTrackStyle"
          @input="onScrubberInput"
        />
        <span
          class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums"
        >
          {{ playerStore.formattedTotalTime }}
        </span>
      </div>
    </div>

    <!-- Right: Playback Speed & Volume -->
    <div class="hidden md:flex items-center justify-end gap-gutter-md w-1/4">
      <select
        v-model.number="playerStore.speed"
        aria-label="Playback speed"
        class="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm py-gutter-xs px-gutter-sm focus:ring-light-primary dark:focus:ring-dark-primary tabular-nums"
      >
        <option v-for="option in speedOptions" :key="option" :value="option">
          {{ option }}x
        </option>
      </select>

      <div class="flex items-center gap-gutter-xs">
        <button
          type="button"
          :aria-label="playerStore.isMuted ? 'Unmute' : 'Mute'"
          title="Mute / Unmute (M)"
          class="inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
          @click="playerStore.toggleMute()"
        >
          <VolumeX v-if="playerStore.isMuted || playerStore.volume === 0" class="w-4 h-4" />
          <Volume2 v-else class="w-4 h-4" />
        </button>
        <input
          type="range"
          min="0"
          max="100"
          :value="effectiveVolumePercent"
          aria-label="Volume"
          class="w-20 text-light-on-surface-variant dark:text-dark-on-surface-variant h-1 rounded-full"
          :style="volumeTrackStyle"
          @input="onVolumeInput"
        />
      </div>
    </div>
  </footer>
</template>
