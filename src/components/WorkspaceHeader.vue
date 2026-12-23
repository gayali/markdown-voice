<script setup lang="ts">
import { nextTick, ref } from 'vue'
import {
  AudioLines,
  BookOpen,
  Moon,
  PanelLeftOpen,
  Sun,
  Trash2,
  Upload,
} from 'lucide-vue-next'
import { useDocumentStore } from '@/stores/document'
import { usePlayerStore } from '@/stores/player'
import { useWorkspaceStore } from '@/stores/workspace'
import type { ViewMode } from '@/types/workspace'

const emit = defineEmits<{
  importFile: []
}>()

const documentStore = useDocumentStore()
const workspaceStore = useWorkspaceStore()
const playerStore = usePlayerStore()

const isRenaming = ref(false)
const draftTitle = ref('')
const titleInputRef = ref<HTMLInputElement | null>(null)

const viewModes: { value: ViewMode; label: string }[] = [
  { value: 'editor', label: 'Editor' },
  { value: 'split', label: 'Split' },
  { value: 'preview', label: 'Preview' },
]

async function startRename() {
  if (documentStore.isEmpty) return
  draftTitle.value = documentStore.title
  isRenaming.value = true
  await nextTick()
  titleInputRef.value?.focus()
  titleInputRef.value?.select()
}

function commitRename() {
  if (!isRenaming.value) return
  documentStore.renameActiveDocument(draftTitle.value)
  isRenaming.value = false
}

function handleClear() {
  playerStore.stop()
  documentStore.clearDocument()
}
</script>

<template>
  <header
    v-show="!workspaceStore.readingMode"
    class="h-14 shrink-0 px-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest flex items-center justify-between gap-gutter-md"
  >
    <div class="flex items-center gap-gutter-md min-w-0">
      <button
        v-show="!workspaceStore.sidebarOpen"
        type="button"
        aria-label="Toggle sidebar"
        title="Toggle sidebar ([)"
        class="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
        @click="workspaceStore.toggleSidebar()"
      >
        <PanelLeftOpen class="w-4 h-4" />
      </button>
      <div class="flex items-center gap-gutter-sm min-w-0">
        <div
          class="w-6 h-6 rounded bg-light-primary-container dark:bg-dark-primary-container flex items-center justify-center text-light-on-primary-container dark:text-dark-on-primary-container shrink-0"
        >
          <AudioLines class="w-3.5 h-3.5" />
        </div>
        <input
          v-if="isRenaming"
          ref="titleInputRef"
          v-model="draftTitle"
          type="text"
          aria-label="Rename document"
          class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-primary dark:border-dark-primary rounded px-gutter-xs py-0.5 min-w-[160px]"
          @blur="commitRename"
          @keydown.enter="commitRename"
          @keydown.esc="isRenaming = false"
        />
        <h1
          v-else
          title="Double-click to rename"
          class="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate cursor-text"
          @dblclick="startRename"
        >
          {{ documentStore.title }}
        </h1>
      </div>
    </div>

    <!-- Center Presentation Mode Switcher -->
    <div
      role="tablist"
      aria-label="Editor presentation modes"
      class="hidden md:inline-flex items-center p-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low gap-gutter-xs"
    >
      <button
        v-for="mode in viewModes"
        :key="mode.value"
        type="button"
        role="tab"
        :aria-selected="workspaceStore.viewMode === mode.value"
        class="px-gutter-md py-gutter-xs rounded-sm font-label text-label-md transition-colors duration-state-change"
        :class="
          workspaceStore.viewMode === mode.value
            ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant'
            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
        "
        @click="workspaceStore.setViewMode(mode.value)"
      >
        <span>{{ mode.label }}</span>
      </button>
    </div>

    <!-- Right Header Actions -->
    <div class="flex items-center gap-gutter-sm shrink-0">
      <button
        type="button"
        class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
        @click="workspaceStore.setReadingMode(true)"
      >
        <BookOpen class="w-4 h-4 text-light-primary dark:text-dark-primary" />
        <span class="hidden sm:inline">Focus Mode</span>
      </button>

      <button
        type="button"
        class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
        @click="emit('importFile')"
      >
        <Upload class="w-3.5 h-3.5" />
        <span class="hidden sm:inline">Upload</span>
      </button>

      <button
        type="button"
        class="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
        @click="handleClear"
      >
        <Trash2 class="w-3.5 h-3.5" />
        <span class="hidden xl:inline">Clear</span>
      </button>

      <button
        type="button"
        aria-label="Toggle light or dark theme"
        class="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors duration-state-change"
        @click="workspaceStore.toggleTheme()"
      >
        <Sun v-if="workspaceStore.isDark" class="w-4 h-4" />
        <Moon v-else class="w-4 h-4" />
      </button>
    </div>
  </header>
</template>
