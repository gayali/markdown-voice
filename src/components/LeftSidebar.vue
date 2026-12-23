<script setup lang="ts">
import {
  ArrowUpRight,
  AudioLines,
  Bookmark,
  FilePlus,
  Github,
  Keyboard,
  PanelLeftClose,
  Trash2,
  Upload,
} from 'lucide-vue-next'
import { useDocumentStore } from '@/stores/document'
import { usePlayerStore } from '@/stores/player'
import { useWorkspaceStore } from '@/stores/workspace'

const emit = defineEmits<{
  importFile: []
}>()

const documentStore = useDocumentStore()
const workspaceStore = useWorkspaceStore()
const playerStore = usePlayerStore()

function selectDocument(id: string) {
  playerStore.stop()
  const progress = documentStore.loadDocumentById(id)
  if (progress) {
    playerStore.jumpToBlock(progress.blockIndex, false)
  } else {
    playerStore.jumpToBlock(0, false)
  }
}

function handleNewDocument() {
  playerStore.stop()
  documentStore.clearDocument()
}

function progressBarClass(variant: 'primary' | 'secondary' | 'success') {
  if (variant === 'success') return 'bg-light-success dark:bg-dark-success'
  if (variant === 'secondary') return 'bg-light-secondary dark:bg-dark-secondary'
  return 'bg-light-primary dark:bg-dark-primary'
}

function progressTextClass(variant: 'primary' | 'secondary' | 'success') {
  if (variant === 'success') return 'text-light-success dark:text-dark-success'
  if (variant === 'secondary') return 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
  return 'text-light-primary dark:text-dark-primary'
}
</script>

<template>
  <aside
    v-show="workspaceStore.sidebarOpen && !workspaceStore.readingMode"
    class="w-[240px] shrink-0 h-full min-h-0 overflow-hidden flex flex-col justify-between border-r border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest"
  >
    <div class="flex-1 min-h-0 overflow-y-auto flex flex-col gap-gutter-lg p-gutter-md">
      <!-- Brand Header -->
      <div class="flex items-center justify-between gap-gutter-sm px-gutter-xs pt-gutter-xs">
        <div class="flex items-center gap-gutter-sm">
          <div
            class="w-7 h-7 rounded bg-light-primary-container dark:bg-dark-primary-container flex items-center justify-center text-light-on-primary-container dark:text-dark-on-primary-container shrink-0"
          >
            <AudioLines class="w-4 h-4" />
          </div>
          <span
            class="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface tracking-tight"
          >
            Markdown Voice
          </span>
        </div>
        <button
          type="button"
          aria-label="Collapse sidebar"
          title="Collapse sidebar ([)"
          class="inline-flex items-center justify-center w-7 h-7 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
          @click="workspaceStore.setSidebarOpen(false)"
        >
          <PanelLeftClose class="w-4 h-4" />
        </button>
      </div>

      <!-- Primary Document Actions -->
      <div class="grid grid-cols-1 gap-gutter-xs">
        <button
          type="button"
          class="w-full inline-flex items-center justify-start gap-gutter-sm px-gutter-md py-gutter-sm rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-md transition-colors duration-state-change hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          @click="handleNewDocument"
        >
          <FilePlus class="w-4 h-4 text-light-primary dark:text-dark-primary" aria-hidden="true" />
          <span>New Document</span>
        </button>
        <button
          type="button"
          class="w-full inline-flex items-center justify-start gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-md transition-colors duration-state-change hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          @click="emit('importFile')"
        >
          <Upload class="w-4 h-4" aria-hidden="true" />
          <span>Import Markdown</span>
        </button>
      </div>

      <!-- Recent Documents -->
      <div v-if="documentStore.recentDocs.length > 0" class="flex flex-col gap-gutter-xs">
        <div class="px-gutter-xs flex items-center justify-between">
          <span
            class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider"
          >
            Recent Documents
          </span>
        </div>
        <nav aria-label="Recent documents" class="flex flex-col gap-gutter-xs">
          <div
            v-for="doc in documentStore.recentDocs"
            :key="doc.id"
            class="group w-full px-gutter-sm py-gutter-sm rounded flex flex-col gap-gutter-xs transition-colors duration-state-change cursor-pointer"
            :class="
              !documentStore.isEmpty && documentStore.activeDocId === doc.id
                ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant'
                : 'border border-transparent hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
            "
            @click="selectDocument(doc.id)"
          >
            <div class="flex items-center justify-between gap-gutter-xs">
              <span
                class="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate"
              >
                {{ doc.title }}
              </span>
              <span
                class="font-mono text-mono-sm tabular-nums shrink-0"
                :class="progressTextClass(doc.barVariant)"
              >
                {{ doc.progress }}%
              </span>
            </div>
            <div class="flex items-center justify-between gap-gutter-xs">
              <span
                class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                {{ doc.updatedAt }}
              </span>
              <div class="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  :aria-label="doc.saved ? 'Remove bookmark' : 'Bookmark document'"
                  class="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary"
                  @click.stop="documentStore.toggleSaveDocument(doc.id)"
                >
                  <Bookmark class="w-3 h-3" :class="doc.saved ? 'fill-current text-light-primary dark:text-dark-primary' : ''" />
                </button>
                <button
                  type="button"
                  aria-label="Delete document"
                  class="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error"
                  @click.stop="documentStore.removeDocument(doc.id)"
                >
                  <Trash2 class="w-3 h-3" />
                </button>
              </div>
            </div>
            <div
              class="w-full h-1 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant overflow-hidden"
            >
              <div
                class="h-full rounded-full"
                :class="progressBarClass(doc.barVariant)"
                :style="{ width: `${doc.progress}%` }"
              ></div>
            </div>
          </div>
        </nav>
      </div>

      <!-- Saved Documents -->
      <div v-if="documentStore.savedDocs.length > 0" class="flex flex-col gap-gutter-xs">
        <div class="px-gutter-xs">
          <span
            class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider"
          >
            Saved Documents
          </span>
        </div>
        <nav aria-label="Saved documents" class="flex flex-col gap-gutter-xs">
          <button
            v-for="doc in documentStore.savedDocs"
            :key="doc.id"
            type="button"
            class="w-full text-left px-gutter-sm py-gutter-xs rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container flex items-center gap-gutter-sm text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
            @click="selectDocument(doc.id)"
          >
            <Bookmark class="w-3.5 h-3.5 shrink-0" />
            <span class="font-body text-body-sm truncate">{{ doc.title }}</span>
          </button>
        </nav>
      </div>
    </div>

    <!-- Sidebar Bottom Utilities -->
    <div
      class="shrink-0 flex flex-col gap-gutter-xs p-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant"
    >
      <button
        type="button"
        class="w-full flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
        @click="workspaceStore.openShortcutsModal()"
      >
        <span class="flex items-center gap-gutter-sm">
          <Keyboard class="w-4 h-4" />
          <span class="font-label text-label-md">Shortcuts</span>
        </span>
        <kbd
          class="font-mono text-mono-sm px-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant"
        >
          ?
        </kbd>
      </button>
      <a
        href="https://github.com/gayali/markdown-voice"
        target="_blank"
        rel="noopener noreferrer"
        class="w-full flex items-center justify-between gap-gutter-sm px-gutter-sm py-gutter-xs rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
      >
        <span class="flex items-center gap-gutter-sm">
          <Github class="w-4 h-4" />
          <span class="font-label text-label-md">GitHub</span>
        </span>
        <ArrowUpRight class="w-3.5 h-3.5" />
      </a>
    </div>
  </aside>
</template>
