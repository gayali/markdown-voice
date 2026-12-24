<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import AudioPlayer from '@/components/AudioPlayer.vue'
import EmptyState from '@/components/EmptyState.vue'
import LeftSidebar from '@/components/LeftSidebar.vue'
import MarkdownEditorPane from '@/components/MarkdownEditorPane.vue'
import MarkdownPreviewPane from '@/components/MarkdownPreviewPane.vue'
import ReadingModeBar from '@/components/ReadingModeBar.vue'
import RightInspector from '@/components/RightInspector.vue'
import ShortcutsModal from '@/components/ShortcutsModal.vue'
import ToastContainer from '@/components/ToastContainer.vue'
import VsCodeSidebar from '@/components/VsCodeSidebar.vue'
import WorkspaceHeader from '@/components/WorkspaceHeader.vue'
import { useFileImport } from '@/composables/useFileImport'
import { useHostBridge } from '@/composables/useHostBridge'
import { useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts'
import { useDocumentStore } from '@/stores/document'
import { usePlayerStore } from '@/stores/player'
import { useWorkspaceStore } from '@/stores/workspace'

const documentStore = useDocumentStore()
const workspaceStore = useWorkspaceStore()
const playerStore = usePlayerStore()
const { handleFileInputChange, readMarkdownFile } = useFileImport()

useHostBridge()
useKeyboardShortcuts()

const fileInputRef = ref<HTMLInputElement | null>(null)

function triggerFileImport() {
  fileInputRef.value?.click()
}

function handleWorkspaceDrop(event: DragEvent) {
  const file = event.dataTransfer?.files?.[0]
  if (file && /\.(md|markdown|txt)$/i.test(file.name)) {
    playerStore.stop()
    readMarkdownFile(file)
  }
}

onMounted(async () => {
  await playerStore.refreshVoices()
  if (playerStore.piperSupported) {
    if (playerStore.piperStatus === 'idle') {
      void playerStore.initPiperModel({ silent: true })
    }
    // Skip downloading all ~250 MB of extra models in VS Code Webview so the active voice loads fast
    if (!isVsCodeWebview) {
      void playerStore.prefetchAllPiperVoices()
    }
  }
})

onUnmounted(() => {
  playerStore.dispose()
})

const isVsCodeWebview = typeof window !== 'undefined' && typeof window.acquireVsCodeApi === 'function'

const showEditorPane = computed(
  () =>
    !workspaceStore.readingMode &&
    (workspaceStore.viewMode === 'editor' || workspaceStore.viewMode === 'split'),
)

const showPreviewPane = computed(
  () =>
    workspaceStore.readingMode ||
    workspaceStore.viewMode === 'preview' ||
    workspaceStore.viewMode === 'split',
)

const isSplitMode = computed(
  () => !workspaceStore.readingMode && workspaceStore.viewMode === 'split',
)
</script>

<template>
  <VsCodeSidebar v-if="isVsCodeWebview" />
  <div
    v-else
    class="h-screen overflow-hidden flex flex-col bg-light-background dark:bg-dark-background"
    @dragover.prevent
    @drop.prevent="handleWorkspaceDrop"
  >
    <!-- Main Workspace Row -->
    <div class="flex-1 flex min-h-0 overflow-hidden pb-[76px]">
      <LeftSidebar @import-file="triggerFileImport" />

      <main class="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-light-surface dark:bg-dark-surface">
        <WorkspaceHeader @import-file="triggerFileImport" />
        <ReadingModeBar />

        <EmptyState v-if="documentStore.isEmpty" @import-file="triggerFileImport" />

        <div
          v-else
          class="flex-1 grid grid-cols-1 min-h-0 overflow-hidden"
          :class="isSplitMode ? 'lg:grid-cols-2' : ''"
        >
          <MarkdownEditorPane v-show="showEditorPane" />
          <MarkdownPreviewPane v-show="showPreviewPane" />
        </div>
      </main>

      <RightInspector />
    </div>

    <AudioPlayer />
    <ShortcutsModal />
    <ToastContainer />

    <input
      ref="fileInputRef"
      type="file"
      accept=".md,.markdown,text/markdown,text/plain"
      class="hidden"
      @change="handleFileInputChange"
    />
  </div>
</template>
