<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-vue-next'
import ToastContainer from '@/components/ToastContainer.vue'
import { PIPER_VOICE_CATALOG } from '@/services/tts/modelCatalog'
import { useDocumentStore } from '@/stores/document'
import { useNotificationsStore } from '@/stores/notifications'
import { usePlayerStore } from '@/stores/player'
import { MAX_DICT_BYTES, MAX_DICT_ENTRIES, MAX_DICT_TERM_LENGTH } from '@/utils/security'

const documentStore = useDocumentStore()
const playerStore = usePlayerStore()
const notifications = useNotificationsStore()

const activeTab = ref<'voice' | 'rules'>('voice')
const speedOptions = [0.75, 1, 1.25, 1.5, 1.75, 2]
const termInput = ref('')
const spokenInput = ref('')
const dictFileInput = ref<HTMLInputElement | null>(null)

const nativeLanguageOptions = computed(() => {
  const langs = new Set<string>(['en-US', 'en-GB'])
  for (const v of playerStore.nativeVoices) {
    if (v.lang) langs.add(v.lang)
  }
  return Array.from(langs).sort()
})

const filteredNativeVoices = computed(() => {
  if (!playerStore.nativeLang) return playerStore.nativeVoices
  const prefix = playerStore.nativeLang.split('-')[0]?.toLowerCase() ?? ''
  const matching = playerStore.nativeVoices.filter((v) =>
    v.lang.toLowerCase().startsWith(prefix),
  )
  return matching.length > 0 ? matching : playerStore.nativeVoices
})

const isSelectedPiperCached = computed(() =>
  playerStore.cachedPiperVoices.includes(playerStore.piperVoice),
)
const isPiperBusy = computed(
  () =>
    playerStore.piperStatus === 'downloading' ||
    playerStore.piperStatus === 'initializing' ||
    playerStore.piperStatus === 'synthesizing',
)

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

function onScrubberInput(event: Event) {
  playerStore.seekPercent(Number((event.target as HTMLInputElement).value))
}

function onVolumeInput(event: Event) {
  const value = Number((event.target as HTMLInputElement).value)
  playerStore.volume = value
  if (value > 0 && playerStore.isMuted) {
    playerStore.isMuted = false
  }
}

function handleAddPair() {
  if (playerStore.addPronunciation(termInput.value, spokenInput.value)) {
    termInput.value = ''
    spokenInput.value = ''
  }
}

function exportDictionary() {
  const blob = new Blob([JSON.stringify(playerStore.pronunciationList, null, 2)], {
    type: 'application/json',
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'markdown-voice-dictionary.json'
  link.click()
  URL.revokeObjectURL(url)
}

function handleImportDictionary(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (file.size > MAX_DICT_BYTES) {
    notifications.error('Dictionary file is too large (max 256 KB).')
    input.value = ''
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result ?? '[]')) as unknown
      if (!Array.isArray(parsed)) {
        throw new Error('Dictionary JSON must be an array.')
      }
      const valid = parsed
        .filter(
          (item): item is { term: string; spokenAs: string } =>
            typeof item === 'object' &&
            item !== null &&
            typeof (item as { term?: unknown }).term === 'string' &&
            typeof (item as { spokenAs?: unknown }).spokenAs === 'string',
        )
        .slice(0, MAX_DICT_ENTRIES)
        .map((item) => ({
          term: item.term.trim().slice(0, MAX_DICT_TERM_LENGTH),
          spokenAs: item.spokenAs.trim().slice(0, MAX_DICT_TERM_LENGTH),
        }))
        .filter((item) => item.term.length > 0 && item.spokenAs.length > 0)
      playerStore.replacePronunciationList(valid)
      notifications.success(`Imported ${valid.length} entries.`)
    } catch (err) {
      notifications.error(err instanceof Error ? err.message : 'Invalid JSON file.')
    }
  }
  reader.readAsText(file)
  input.value = ''
}
</script>

<template>
  <div class="vsc-root">
    <!-- Active Document -->
    <div class="vsc-section vsc-file-row">
      <FileText class="vsc-icon-muted" :size="14" />
      <div class="vsc-file-meta">
        <div class="vsc-file-title">
          {{ documentStore.isEmpty ? 'Open a Markdown file' : documentStore.title }}
        </div>
        <div v-if="!documentStore.isEmpty" class="vsc-file-sub">
          {{ playerStore.activeSectionTitle }} · ¶ {{ playerStore.activeBlockIndex + 1 }}/{{
            documentStore.totalBlocks
          }}
        </div>
      </div>
    </div>

    <!-- Native VS Code Tabs (Voice & Rules FIRST) -->
    <div role="tablist" class="vsc-tabs">
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'voice'"
        class="vsc-tab"
        :class="{ active: activeTab === 'voice' }"
        @click="activeTab = 'voice'"
      >
        VOICE
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'rules'"
        class="vsc-tab"
        :class="{ active: activeTab === 'rules' }"
        @click="activeTab = 'rules'"
      >
        RULES
      </button>
    </div>

    <!-- Tab Body (Scrollable) -->
    <div class="vsc-body">
      <!-- VOICE TAB -->
      <div v-show="activeTab === 'voice'" class="vsc-panel">
        <div class="vsc-field">
          <label class="vsc-label">Engine</label>
          <div class="vsc-segmented">
            <button
              type="button"
              class="vsc-seg-btn"
              :class="{ active: playerStore.engine === 'native' }"
              @click="playerStore.setEngine('native')"
            >
              NATIVE
            </button>
            <button
              type="button"
              class="vsc-seg-btn"
              :class="{ active: playerStore.engine === 'piper' }"
              @click="playerStore.setEngine('piper')"
            >
              AI Voice
            </button>
          </div>
        </div>

        <!-- AI Voice options -->
        <template v-if="playerStore.engine === 'piper'">
          <div class="vsc-field">
            <label class="vsc-label">Voice</label>
            <select v-model="playerStore.piperVoice" class="vsc-select">
              <option v-for="meta in PIPER_VOICE_CATALOG" :key="meta.id" :value="meta.id">
                {{ meta.label }}
              </option>
            </select>
          </div>

          <div
            v-if="isPiperBusy || playerStore.piperStatus === 'error' || playerStore.piperStatus === 'ready'"
            class="vsc-status"
            :class="{
              error: playerStore.piperStatus === 'error',
              ready: playerStore.piperStatus === 'ready',
            }"
          >
            <Loader2 v-if="isPiperBusy" :size="13" class="vsc-spin" />
            <AlertCircle v-else-if="playerStore.piperStatus === 'error'" :size="13" />
            <CheckCircle2 v-else-if="playerStore.piperStatus === 'ready'" :size="13" />
            <span class="vsc-status-text">{{ playerStore.piperStatusText }}</span>
          </div>

          <div v-if="isPiperBusy" class="vsc-progress-track">
            <div class="vsc-progress-fill" :style="{ width: `${playerStore.piperProgress}%` }"></div>
          </div>

          <div class="vsc-btn-row">
            <button
              type="button"
              class="vsc-btn-primary"
              :disabled="isPiperBusy || !playerStore.piperSupported"
              @click="playerStore.initPiperModel()"
            >
              {{ isSelectedPiperCached ? 'Load Model' : 'Download Model' }}
            </button>
            <button
              v-if="isSelectedPiperCached"
              type="button"
              class="vsc-btn-secondary vsc-btn-icon"
              title="Remove cached model"
              @click="playerStore.removeCachedPiperModel(playerStore.piperVoice)"
            >
              <Trash2 :size="13" />
            </button>
          </div>
        </template>

        <!-- NATIVE Speech options -->
        <template v-else>
          <div v-if="!playerStore.nativeSupported" class="vsc-status error">
            <AlertCircle :size="13" />
            <span>Not supported in this environment.</span>
          </div>
          <template v-else>
            <div class="vsc-field">
              <label class="vsc-label">Voice</label>
              <select v-model="playerStore.nativeVoice" class="vsc-select">
                <option v-if="filteredNativeVoices.length === 0" value="">Default</option>
                <option v-for="voice in filteredNativeVoices" :key="voice.id" :value="voice.id">
                  {{ voice.name }}
                </option>
              </select>
            </div>
            <div class="vsc-field">
              <label class="vsc-label">Language</label>
              <select v-model="playerStore.nativeLang" class="vsc-select">
                <option v-for="lang in nativeLanguageOptions" :key="lang" :value="lang">
                  {{ lang }}
                </option>
              </select>
            </div>
          </template>
        </template>
      </div>

      <!-- RULES TAB -->
      <div v-show="activeTab === 'rules'" class="vsc-panel">
        <div class="vsc-field">
          <label class="vsc-label">Code Blocks</label>
          <select v-model="playerStore.narrationRules.codeBlocks" class="vsc-select">
            <option value="literal">Read literally</option>
            <option value="announce">Announce language</option>
            <option value="skip">Skip</option>
          </select>
        </div>

        <div class="vsc-field">
          <label class="vsc-label">Inline Code</label>
          <select v-model="playerStore.narrationRules.inlineCode" class="vsc-select">
            <option value="normal">Normal</option>
            <option value="announce">Announce</option>
          </select>
        </div>

        <div class="vsc-checks">
          <label class="vsc-check">
            <input v-model="playerStore.narrationRules.pauseAfterHeadings" type="checkbox" />
            <span>Pause after headings</span>
          </label>
          <label class="vsc-check">
            <input v-model="playerStore.narrationRules.pauseAtBullets" type="checkbox" />
            <span>Pause on bullets</span>
          </label>
          <label class="vsc-check">
            <input v-model="playerStore.narrationRules.readLinkUrls" type="checkbox" />
            <span>Read link URLs</span>
          </label>
          <label class="vsc-check">
            <input v-model="playerStore.narrationRules.readImageAlt" type="checkbox" />
            <span>Read image alt</span>
          </label>
          <label class="vsc-check">
            <input v-model="playerStore.narrationRules.readTablesNaturally" type="checkbox" />
            <span>Read tables</span>
          </label>
        </div>

        <div class="vsc-divider"></div>

        <div class="vsc-dict-header">
          <span class="vsc-label">Pronunciation</span>
          <div class="vsc-dict-actions">
            <button type="button" class="vsc-icon-btn" title="Export JSON" @click="exportDictionary">
              <Download :size="13" />
            </button>
            <button type="button" class="vsc-icon-btn" title="Import JSON" @click="dictFileInput?.click()">
              <Upload :size="13" />
            </button>
          </div>
        </div>

        <div class="vsc-dict-list">
          <div v-for="(entry, idx) in playerStore.pronunciationList" :key="`${entry.term}-${idx}`" class="vsc-dict-item">
            <span class="vsc-dict-term">{{ entry.term }}</span>
            <span class="vsc-dict-spoken">{{ entry.spokenAs }}</span>
            <button
              type="button"
              class="vsc-icon-btn"
              title="Remove"
              @click="playerStore.removePronunciation(idx)"
            >
              <Trash2 :size="12" />
            </button>
          </div>
        </div>

        <form class="vsc-dict-form" @submit.prevent="handleAddPair">
          <input v-model="termInput" type="text" placeholder="Term" class="vsc-input" />
          <input v-model="spokenInput" type="text" placeholder="Spoken" class="vsc-input" />
          <button type="submit" class="vsc-btn-secondary vsc-btn-icon" title="Add">
            <Plus :size="13" />
          </button>
        </form>

        <input
          ref="dictFileInput"
          type="file"
          accept=".json,application/json"
          style="display: none"
          @change="handleImportDictionary"
        />
      </div>
    </div>

    <!-- Transport Controls (Pinned at Bottom) -->
    <div class="vsc-section vsc-player vsc-player-bottom">
      <div class="vsc-transport">
        <button type="button" class="vsc-icon-btn" title="Previous block" @click="playerStore.prevPara()">
          <SkipBack :size="14" />
        </button>
        <button type="button" class="vsc-icon-btn" title="Rewind 10s" @click="playerStore.seekBySeconds(-10)">
          <RotateCcw :size="14" />
        </button>
        <button
          type="button"
          class="vsc-play-btn"
          title="Play / Pause"
          @click="playerStore.togglePlayPause()"
        >
          <Loader2 v-if="playerStore.isLoading" :size="15" class="vsc-spin" />
          <Pause v-else-if="playerStore.isPlaying" :size="15" />
          <Play v-else :size="15" />
        </button>
        <button type="button" class="vsc-icon-btn" title="Forward 10s" @click="playerStore.seekBySeconds(10)">
          <RotateCw :size="14" />
        </button>
        <button type="button" class="vsc-icon-btn" title="Next block" @click="playerStore.nextPara()">
          <SkipForward :size="14" />
        </button>
      </div>

      <div class="vsc-seeker-row">
        <span class="vsc-time">{{ playerStore.formattedCurrentTime }}</span>
        <input
          type="range"
          min="0"
          max="100"
          :value="seekerPercent"
          aria-label="Playback progress"
          class="vsc-range"
          :style="{
            background: `linear-gradient(to right, var(--vscode-progressBar-background, #007acc) ${seekerPercent}%, var(--vscode-panel-border, rgba(128,128,128,0.35)) ${seekerPercent}%)`,
          }"
          @input="onScrubberInput"
        />
        <span class="vsc-time">{{ playerStore.formattedTotalTime }}</span>
      </div>

      <div class="vsc-controls-row">
        <select v-model.number="playerStore.speed" aria-label="Playback speed" class="vsc-select vsc-select-sm">
          <option v-for="opt in speedOptions" :key="opt" :value="opt">{{ opt }}x</option>
        </select>

        <div class="vsc-volume">
          <button
            type="button"
            class="vsc-icon-btn"
            :aria-label="playerStore.isMuted ? 'Unmute' : 'Mute'"
            @click="playerStore.toggleMute()"
          >
            <VolumeX v-if="playerStore.isMuted || playerStore.volume === 0" :size="14" />
            <Volume2 v-else :size="14" />
          </button>
          <input
            type="range"
            min="0"
            max="100"
            :value="effectiveVolumePercent"
            aria-label="Volume"
            class="vsc-range"
            :style="{
              background: `linear-gradient(to right, var(--vscode-progressBar-background, #007acc) ${effectiveVolumePercent}%, var(--vscode-panel-border, rgba(128,128,128,0.35)) ${effectiveVolumePercent}%)`,
            }"
            @input="onVolumeInput"
          />
        </div>
      </div>
    </div>

    <ToastContainer />
  </div>
</template>

<style scoped>
.vsc-root {
  height: 100vh;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--vscode-sideBar-background, #1e1e1e);
  color: var(--vscode-sideBar-foreground, var(--vscode-foreground, #cccccc));
  font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, sans-serif);
  font-size: var(--vscode-font-size, 13px);
}

.vsc-section {
  flex-shrink: 0;
  padding: 10px 12px;
  border-bottom: 1px solid var(--vscode-panel-border, rgba(128, 128, 128, 0.25));
}

.vsc-file-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.vsc-icon-muted {
  color: var(--vscode-descriptionForeground, #8a8a8a);
  flex-shrink: 0;
}

.vsc-file-meta {
  min-width: 0;
  flex: 1;
}

.vsc-file-title {
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.vsc-file-sub {
  font-size: 11px;
  color: var(--vscode-descriptionForeground, #8a8a8a);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 1px;
}

.vsc-player {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.vsc-player-bottom {
  border-bottom: none;
  border-top: 1px solid var(--vscode-panel-border, rgba(128, 128, 128, 0.25));
}

.vsc-transport {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.vsc-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 3px;
  border: none;
  background: transparent;
  color: var(--vscode-icon-foreground, var(--vscode-foreground, #cccccc));
  cursor: pointer;
}

.vsc-icon-btn:hover {
  background: var(--vscode-toolbar-hoverBackground, rgba(90, 93, 94, 0.31));
}

.vsc-play-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 4px;
  border: none;
  background: var(--vscode-button-background, #0e639c);
  color: var(--vscode-button-foreground, #ffffff);
  cursor: pointer;
}

.vsc-play-btn:hover {
  background: var(--vscode-button-hoverBackground, #1177bb);
}

.vsc-seeker-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.vsc-time {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--vscode-descriptionForeground, #8a8a8a);
  min-width: 32px;
  text-align: center;
}

.vsc-range {
  flex: 1;
  height: 3px;
  border-radius: 999px;
  color: var(--vscode-progressBar-background, #007acc);
}

.vsc-controls-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.vsc-volume {
  display: flex;
  align-items: center;
  gap: 4px;
  flex: 1;
  max-width: 120px;
}

.vsc-tabs {
  flex-shrink: 0;
  display: flex;
  padding: 0 12px;
  gap: 16px;
  border-bottom: 1px solid var(--vscode-panel-border, rgba(128, 128, 128, 0.25));
}

.vsc-tab {
  padding: 8px 0;
  font-size: 11px;
  font-weight: 500;
  letter-spacing: 0.04em;
  border: none;
  border-bottom: 1px solid transparent;
  background: transparent;
  color: var(--vscode-panelTitle-inactiveForeground, var(--vscode-descriptionForeground, #8a8a8a));
  cursor: pointer;
}

.vsc-tab.active {
  color: var(--vscode-panelTitle-activeForeground, var(--vscode-foreground, #ffffff));
  border-bottom-color: var(--vscode-panelTitle-activeBorder, var(--vscode-focusBorder, #007acc));
}

.vsc-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
}

.vsc-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vsc-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.vsc-label {
  font-size: 11px;
  color: var(--vscode-descriptionForeground, #a0a0a0);
}

.vsc-segmented {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  padding: 2px;
  border-radius: 3px;
  background: var(--vscode-input-background, #3c3c3c);
  border: 1px solid var(--vscode-input-border, rgba(128, 128, 128, 0.3));
}

.vsc-seg-btn {
  padding: 4px 8px;
  font-size: 12px;
  border: none;
  border-radius: 2px;
  background: transparent;
  color: var(--vscode-foreground, #cccccc);
  cursor: pointer;
}

.vsc-seg-btn.active {
  background: var(--vscode-button-background, #0e639c);
  color: var(--vscode-button-foreground, #ffffff);
}

.vsc-select,
.vsc-input {
  width: 100%;
  padding: 4px 8px;
  font-size: 12px;
  border-radius: 2px;
  border: 1px solid var(--vscode-dropdown-border, var(--vscode-input-border, #3c3c3c));
  background: var(--vscode-dropdown-background, var(--vscode-input-background, #3c3c3c));
  color: var(--vscode-dropdown-foreground, var(--vscode-input-foreground, #cccccc));
}

.vsc-select-sm {
  width: auto;
  min-width: 58px;
}

.vsc-select:focus,
.vsc-input:focus {
  outline: 1px solid var(--vscode-focusBorder, #007acc);
  outline-offset: -1px;
}

.vsc-btn-row {
  display: flex;
  gap: 6px;
}

.vsc-btn-primary {
  flex: 1;
  padding: 5px 10px;
  font-size: 12px;
  border: none;
  border-radius: 2px;
  background: var(--vscode-button-background, #0e639c);
  color: var(--vscode-button-foreground, #ffffff);
  cursor: pointer;
}

.vsc-btn-primary:hover:not(:disabled) {
  background: var(--vscode-button-hoverBackground, #1177bb);
}

.vsc-btn-primary:disabled {
  opacity: 0.5;
  cursor: default;
}

.vsc-btn-secondary {
  padding: 4px 8px;
  font-size: 12px;
  border: none;
  border-radius: 2px;
  background: var(--vscode-button-secondaryBackground, #3a3d41);
  color: var(--vscode-button-secondaryForeground, #ffffff);
  cursor: pointer;
}

.vsc-btn-secondary:hover {
  background: var(--vscode-button-secondaryHoverBackground, #45494e);
}

.vsc-btn-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  padding: 0;
  flex-shrink: 0;
}

.vsc-status {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 11px;
  color: var(--vscode-descriptionForeground, #a0a0a0);
}

.vsc-status.ready {
  color: var(--vscode-testing-iconPassed, #4ec9b0);
}

.vsc-status.error {
  color: var(--vscode-errorForeground, #f48771);
}

.vsc-status-text {
  word-break: break-word;
}

.vsc-progress-track {
  width: 100%;
  height: 2px;
  background: var(--vscode-panel-border, rgba(128, 128, 128, 0.3));
  overflow: hidden;
}

.vsc-progress-fill {
  height: 100%;
  background: var(--vscode-progressBar-background, #007acc);
  transition: width 150ms ease;
}

.vsc-checks {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.vsc-check {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  cursor: pointer;
}

.vsc-divider {
  border-top: 1px solid var(--vscode-panel-border, rgba(128, 128, 128, 0.25));
  margin: 2px 0;
}

.vsc-dict-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.vsc-dict-actions {
  display: flex;
  gap: 2px;
}

.vsc-dict-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.vsc-dict-item {
  display: grid;
  grid-template-columns: 1fr 1fr auto;
  align-items: center;
  gap: 6px;
  padding: 3px 6px;
  font-size: 11px;
  font-family: var(--vscode-editor-font-family, monospace);
  background: var(--vscode-input-background, #2d2d2d);
  border-radius: 2px;
}

.vsc-dict-term,
.vsc-dict-spoken {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.vsc-dict-spoken {
  color: var(--vscode-descriptionForeground, #a0a0a0);
}

.vsc-dict-form {
  display: flex;
  gap: 4px;
}

.vsc-spin {
  animation: vsc-spin 1s linear infinite;
}

@keyframes vsc-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
</style>
