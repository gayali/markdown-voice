import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type {
  InspectorTab,
  ReadingFontSize,
  ReadingWidth,
  ViewMode,
} from '@/types/workspace'

export const useWorkspaceStore = defineStore('workspace', () => {
  const viewMode = ref<ViewMode>('preview')
  const readingMode = ref(false)
  const sidebarOpen = ref(false)
  const inspectorTab = ref<InspectorTab>('engine')
  const isDark = ref(true)
  const readingFontSize = ref<ReadingFontSize>('md')
  const readingWidth = ref<ReadingWidth>('medium')
  const shortcutsModalOpen = ref(false)

  function syncThemeClass(dark: boolean) {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', dark)
    }
  }

  watch(isDark, (dark) => syncThemeClass(dark), { immediate: true })

  function toggleTheme() {
    isDark.value = !isDark.value
  }

  function setViewMode(mode: ViewMode) {
    viewMode.value = mode
  }

  function setReadingMode(enabled: boolean) {
    readingMode.value = enabled
  }

  function toggleReadingMode() {
    readingMode.value = !readingMode.value
  }

  function toggleSidebar() {
    sidebarOpen.value = !sidebarOpen.value
  }

  function setSidebarOpen(open: boolean) {
    sidebarOpen.value = open
  }

  function setInspectorTab(tab: InspectorTab) {
    inspectorTab.value = tab
  }

  function setReadingFontSize(size: ReadingFontSize) {
    readingFontSize.value = size
  }

  function setReadingWidth(width: ReadingWidth) {
    readingWidth.value = width
  }

  function openShortcutsModal() {
    shortcutsModalOpen.value = true
  }

  function closeShortcutsModal() {
    shortcutsModalOpen.value = false
  }

  return {
    viewMode,
    readingMode,
    sidebarOpen,
    inspectorTab,
    isDark,
    readingFontSize,
    readingWidth,
    shortcutsModalOpen,
    toggleTheme,
    setViewMode,
    setReadingMode,
    toggleReadingMode,
    toggleSidebar,
    setSidebarOpen,
    setInspectorTab,
    setReadingFontSize,
    setReadingWidth,
    openShortcutsModal,
    closeShortcutsModal,
  }
})
