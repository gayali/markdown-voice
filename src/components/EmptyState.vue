<script setup lang="ts">
import {
  AudioWaveform,
  BookOpen,
  ClipboardPaste,
  Microscope,
  Terminal,
  Upload,
} from 'lucide-vue-next'
import { useDocumentStore } from '@/stores/document'
import { useNotificationsStore } from '@/stores/notifications'
import { usePlayerStore } from '@/stores/player'
import { useWorkspaceStore } from '@/stores/workspace'
import type { SampleKey } from '@/types/workspace'
import {
  formatMegabytes,
  MAX_MARKDOWN_BYTES,
  utf8ByteLength,
  WARN_MARKDOWN_BYTES,
} from '@/utils/security'

const emit = defineEmits<{
  importFile: []
}>()

const documentStore = useDocumentStore()
const workspaceStore = useWorkspaceStore()
const playerStore = usePlayerStore()
const notifications = useNotificationsStore()

function selectSample(key: SampleKey) {
  documentStore.loadSample(key)
  playerStore.jumpToBlock(2)
}

async function handlePasteMarkdown() {
  try {
    if (navigator.clipboard?.readText) {
      const text = await navigator.clipboard.readText()
      if (text.trim()) {
        const bytes = utf8ByteLength(text)
        if (bytes > MAX_MARKDOWN_BYTES) {
          notifications.error(
            `Pasted text is too large (${formatMegabytes(bytes)}). Maximum allowed size is ${formatMegabytes(MAX_MARKDOWN_BYTES)}.`,
          )
          return
        }
        if (bytes > WARN_MARKDOWN_BYTES) {
          notifications.warning(
            `Large document (${formatMegabytes(bytes)}). Editing or previewing may feel slower.`,
          )
        }
        documentStore.loadFile('pasted-markdown.md', text)
        playerStore.jumpToBlock(0)
        return
      }
    }
  } catch {
    // Fall back to opening the editor view if clipboard permission is unavailable
  }
  documentStore.loadFile('pasted-markdown.md', '')
  workspaceStore.setViewMode('editor')
}
</script>

<template>
  <section class="flex-1 flex flex-col items-center justify-center p-gutter-xl text-center">
    <div class="max-w-2xl w-full flex flex-col items-center gap-gutter-xl">
      <div
        class="w-12 h-12 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-center text-light-primary dark:text-dark-primary"
      >
        <AudioWaveform class="w-6 h-6" />
      </div>

      <div class="flex flex-col gap-gutter-sm">
        <h2
          class="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance"
        >
          Give your Markdown a voice.
        </h2>
      </div>

      <div class="flex flex-wrap items-center justify-center gap-gutter-md">
        <button
          type="button"
          class="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-lg hover:opacity-90 transition-colors duration-state-change"
          @click="handlePasteMarkdown"
        >
          <ClipboardPaste class="w-4 h-4" />
          <span>Paste Markdown</span>
        </button>
        <button
          type="button"
          class="inline-flex items-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-lg hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
          @click="emit('importFile')"
        >
          <Upload class="w-4 h-4" />
          <span>Upload Markdown</span>
        </button>
      </div>

      <div
        class="w-full pt-gutter-lg border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-gutter-md"
      >
        <span
          class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider"
        >
          Examples
        </span>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-gutter-md text-left">
          <button
            type="button"
            class="flex items-center gap-gutter-sm p-gutter-md rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-state-change"
            @click="selectSample('guide')"
          >
            <BookOpen class="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" />
            <span class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Feature Guide
            </span>
          </button>

          <button
            type="button"
            class="flex items-center gap-gutter-sm p-gutter-md rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-state-change"
            @click="selectSample('research')"
          >
            <Microscope class="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" />
            <span class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Technical Research
            </span>
          </button>

          <button
            type="button"
            class="flex items-center gap-gutter-sm p-gutter-md rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-state-change"
            @click="selectSample('prompt')"
          >
            <Terminal class="w-4 h-4 text-light-primary dark:text-dark-primary shrink-0" />
            <span class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
              AI Prompt
            </span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
