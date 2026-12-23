<script setup lang="ts">
import { AudioWaveform, SlidersHorizontal } from 'lucide-vue-next'
import { useWorkspaceStore } from '@/stores/workspace'
import type { InspectorTab } from '@/types/workspace'
import EnginePanel from './inspector/EnginePanel.vue'
import RulesPanel from './inspector/RulesPanel.vue'

const workspaceStore = useWorkspaceStore()

const tabs: { value: InspectorTab; label: string; icon: typeof AudioWaveform }[] = [
  { value: 'engine', label: 'Engine', icon: AudioWaveform },
  { value: 'rules', label: 'Rules', icon: SlidersHorizontal },
]
</script>

<template>
  <aside
    v-show="!workspaceStore.readingMode"
    class="w-[300px] shrink-0 h-full min-h-0 overflow-hidden hidden xl:flex flex-col border-l border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest"
  >
    <!-- Inspector Tabs -->
    <div
      role="tablist"
      aria-label="Inspector panels"
      class="h-14 px-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex items-end gap-gutter-lg shrink-0"
    >
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        role="tab"
        :aria-selected="workspaceStore.inspectorTab === tab.value"
        class="inline-flex items-center gap-gutter-xs pb-gutter-md border-b-2 font-label text-label-md transition-colors duration-state-change"
        :class="
          workspaceStore.inspectorTab === tab.value
            ? 'border-light-primary dark:border-dark-primary text-light-on-surface dark:text-dark-on-surface'
            : 'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
        "
        @click="workspaceStore.setInspectorTab(tab.value)"
      >
        <component :is="tab.icon" class="w-3.5 h-3.5" aria-hidden="true" />
        <span>{{ tab.label }}</span>
      </button>
    </div>

    <EnginePanel v-show="workspaceStore.inspectorTab === 'engine'" />
    <RulesPanel v-show="workspaceStore.inspectorTab === 'rules'" />
  </aside>
</template>
