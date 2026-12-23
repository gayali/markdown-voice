<script setup lang="ts">
import { X } from 'lucide-vue-next'
import { useWorkspaceStore } from '@/stores/workspace'

const workspaceStore = useWorkspaceStore()

const shortcuts = [
  { label: 'Play / Pause', key: 'Space' },
  { label: 'Next / Previous Block', key: 'J / K' },
  { label: 'Forward 10s / Next', key: 'L' },
  { label: 'Mute / Unmute', key: 'M' },
  { label: 'Toggle Focus Mode', key: 'R' },
  { label: 'Toggle Sidebar', key: '[' },
]
</script>

<template>
  <div
    v-if="workspaceStore.shortcutsModalOpen"
    class="fixed inset-0 z-50 flex items-center justify-center bg-light-on-surface/40 dark:bg-dark-surface-container-lowest/75 p-gutter-lg"
    @click.self="workspaceStore.closeShortcutsModal()"
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="shortcuts-title"
      class="w-full max-w-md rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-gutter-xl flex flex-col gap-gutter-lg"
    >
      <div class="flex items-center justify-between">
        <h2
          id="shortcuts-title"
          class="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface"
        >
          Keyboard Shortcuts
        </h2>
        <button
          type="button"
          aria-label="Close shortcuts"
          class="w-8 h-8 inline-flex items-center justify-center rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change"
          @click="workspaceStore.closeShortcutsModal()"
        >
          <X class="w-4 h-4" />
        </button>
      </div>
      <div class="flex flex-col gap-gutter-sm font-body text-body-sm">
        <div
          v-for="(shortcut, idx) in shortcuts"
          :key="shortcut.key"
          class="flex items-center justify-between py-gutter-xs"
          :class="
            idx < shortcuts.length - 1
              ? 'border-b border-light-outline-variant/50 dark:border-dark-outline-variant/50'
              : ''
          "
        >
          <span class="text-light-on-surface dark:text-dark-on-surface">{{ shortcut.label }}</span>
          <kbd
            class="font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded bg-light-surface-container-high dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant"
          >
            {{ shortcut.key }}
          </kbd>
        </div>
      </div>
    </div>
  </div>
</template>
