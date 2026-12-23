<script setup lang="ts">
import { ArrowLeft, Moon, Sun } from 'lucide-vue-next'
import { useWorkspaceStore } from '@/stores/workspace'
import type { ReadingFontSize, ReadingWidth } from '@/types/workspace'

const workspaceStore = useWorkspaceStore()

const fontSizes: { value: ReadingFontSize; label: string }[] = [
  { value: 'sm', label: 'A-' },
  { value: 'md', label: 'A' },
  { value: 'lg', label: 'A+' },
]

const widths: { value: ReadingWidth; label: string }[] = [
  { value: 'narrow', label: 'Narrow' },
  { value: 'medium', label: 'Optimal' },
  { value: 'wide', label: 'Wide' },
]
</script>

<template>
  <div
    v-show="workspaceStore.readingMode"
    class="h-12 shrink-0 px-gutter-xl border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest flex items-center justify-between gap-gutter-md"
  >
    <button
      type="button"
      class="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
      @click="workspaceStore.setReadingMode(false)"
    >
      <ArrowLeft class="w-4 h-4" />
      <span>Exit Focus Mode</span>
    </button>

    <div class="flex items-center gap-gutter-lg">
      <div class="flex items-center gap-gutter-xs">
        <span
          class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
        >
          Size
        </span>
        <button
          v-for="size in fontSizes"
          :key="size.value"
          type="button"
          class="px-gutter-sm py-gutter-xs rounded-sm font-label text-label-sm transition-colors duration-state-change"
          :class="
            workspaceStore.readingFontSize === size.value
              ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
          "
          @click="workspaceStore.setReadingFontSize(size.value)"
        >
          {{ size.label }}
        </button>
      </div>

      <div class="flex items-center gap-gutter-xs">
        <span
          class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
        >
          Width
        </span>
        <button
          v-for="width in widths"
          :key="width.value"
          type="button"
          class="px-gutter-sm py-gutter-xs rounded-sm font-label text-label-sm transition-colors duration-state-change"
          :class="
            workspaceStore.readingWidth === width.value
              ? 'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
          "
          @click="workspaceStore.setReadingWidth(width.value)"
        >
          {{ width.label }}
        </button>
      </div>

      <button
        type="button"
        aria-label="Toggle theme in focus mode"
        class="inline-flex items-center justify-center w-8 h-8 rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high transition-colors duration-state-change"
        @click="workspaceStore.toggleTheme()"
      >
        <Sun v-if="workspaceStore.isDark" class="w-4 h-4" />
        <Moon v-else class="w-4 h-4" />
      </button>
    </div>
  </div>
</template>
