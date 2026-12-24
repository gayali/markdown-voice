<script setup lang="ts">
import { ref } from 'vue'
import { Download, Plus, Trash2, Upload, Volume2 } from 'lucide-vue-next'
import { useNotificationsStore } from '@/stores/notifications'
import { usePlayerStore } from '@/stores/player'
import { MAX_DICT_BYTES, MAX_DICT_ENTRIES, MAX_DICT_TERM_LENGTH } from '@/utils/security'

const playerStore = usePlayerStore()
const notifications = useNotificationsStore()

const termInput = ref('')
const spokenInput = ref('')
const dictFileInput = ref<HTMLInputElement | null>(null)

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
        throw new Error('Dictionary JSON must be an array of { term, spokenAs } entries.')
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
  <div role="tabpanel" class="flex-1 min-h-0 overflow-y-auto p-gutter-lg flex flex-col gap-gutter-md">
    <div class="flex flex-col gap-gutter-md">
      <label class="flex flex-col gap-gutter-xs">
        <span class="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
          Code Blocks
        </span>
        <select
          v-model="playerStore.narrationRules.codeBlocks"
          class="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-body text-body-sm py-gutter-xs px-gutter-sm"
        >
          <option value="announce">Announce language</option>
          <option value="skip">Skip</option>
          <option value="literal">Read literally</option>
        </select>
      </label>

      <label class="flex flex-col gap-gutter-xs">
        <span class="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
          Inline Code
        </span>
        <select
          v-model="playerStore.narrationRules.inlineCode"
          class="w-full rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-body text-body-sm py-gutter-xs px-gutter-sm"
        >
          <option value="normal">Normal</option>
          <option value="announce">Announce</option>
        </select>
      </label>

      <div
        class="flex flex-col gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant dark:border-dark-outline-variant"
      >
        <label class="flex items-center justify-between gap-gutter-sm cursor-pointer">
          <span class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
            Pause after headings
          </span>
          <input
            v-model="playerStore.narrationRules.pauseAfterHeadings"
            type="checkbox"
            class="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest focus:ring-light-primary"
          />
        </label>
        <label class="flex items-center justify-between gap-gutter-sm cursor-pointer">
          <span class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
            Pause on bullets
          </span>
          <input
            v-model="playerStore.narrationRules.pauseAtBullets"
            type="checkbox"
            class="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest focus:ring-light-primary"
          />
        </label>
        <label class="flex items-center justify-between gap-gutter-sm cursor-pointer">
          <span class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
            Read link URLs
          </span>
          <input
            v-model="playerStore.narrationRules.readLinkUrls"
            type="checkbox"
            class="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest focus:ring-light-primary"
          />
        </label>
        <label class="flex items-center justify-between gap-gutter-sm cursor-pointer">
          <span class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
            Read image alt
          </span>
          <input
            v-model="playerStore.narrationRules.readImageAlt"
            type="checkbox"
            class="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest focus:ring-light-primary"
          />
        </label>
        <label class="flex items-center justify-between gap-gutter-sm cursor-pointer">
          <span class="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
            Read tables
          </span>
          <input
            v-model="playerStore.narrationRules.readTablesNaturally"
            type="checkbox"
            class="rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest focus:ring-light-primary"
          />
        </label>
      </div>

      <!-- Pronunciation -->
      <div
        class="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant dark:border-dark-outline-variant"
      >
        <div class="flex items-center justify-between">
          <span class="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
            Pronunciation
          </span>
          <div class="flex items-center gap-gutter-xs">
            <button
              type="button"
              title="Export JSON"
              aria-label="Export pronunciation dictionary"
              class="inline-flex items-center justify-center w-6 h-6 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              @click="exportDictionary"
            >
              <Download class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Import JSON"
              aria-label="Import pronunciation dictionary"
              class="inline-flex items-center justify-center w-6 h-6 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              @click="dictFileInput?.click()"
            >
              <Upload class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div class="flex flex-col gap-gutter-xs font-mono text-mono-sm">
          <div
            v-for="(entry, idx) in playerStore.pronunciationList"
            :key="`${entry.term}-${idx}`"
            class="flex items-center justify-between gap-gutter-xs px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant"
          >
            <span class="text-light-on-surface dark:text-dark-on-surface truncate">
              {{ entry.term }}
            </span>
            <span class="text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
              {{ entry.spokenAs }}
            </span>
            <div class="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                aria-label="Preview pronunciation"
                title="Preview"
                class="inline-flex items-center justify-center w-6 h-6 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary"
                @click="playerStore.previewPhrase(entry.term)"
              >
                <Volume2 class="w-3 h-3" />
              </button>
              <button
                type="button"
                aria-label="Remove pronunciation entry"
                title="Remove"
                class="inline-flex items-center justify-center w-6 h-6 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error"
                @click="playerStore.removePronunciation(idx)"
              >
                <Trash2 class="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        <form class="flex items-center gap-gutter-xs" @submit.prevent="handleAddPair">
          <input
            v-model="termInput"
            type="text"
            placeholder="Term"
            class="w-1/2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm py-gutter-xs px-gutter-sm"
          />
          <input
            v-model="spokenInput"
            type="text"
            placeholder="Spoken as"
            class="w-1/2 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface font-mono text-mono-sm py-gutter-xs px-gutter-sm"
          />
          <button
            type="submit"
            aria-label="Add pronunciation pair"
            class="inline-flex items-center justify-center w-8 h-8 shrink-0 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary"
          >
            <Plus class="w-4 h-4" />
          </button>
        </form>

        <input
          ref="dictFileInput"
          type="file"
          accept=".json,application/json"
          class="hidden"
          @change="handleImportDictionary"
        />
      </div>
    </div>
  </div>
</template>
