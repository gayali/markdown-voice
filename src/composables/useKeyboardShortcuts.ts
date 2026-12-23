import { onMounted, onUnmounted } from 'vue'
import { usePlayerStore } from '@/stores/player'
import { useWorkspaceStore } from '@/stores/workspace'

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  const tag = target.tagName.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable
}

export function useKeyboardShortcuts() {
  const playerStore = usePlayerStore()
  const workspaceStore = useWorkspaceStore()

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      if (workspaceStore.shortcutsModalOpen) {
        workspaceStore.closeShortcutsModal()
      } else if (workspaceStore.readingMode) {
        workspaceStore.setReadingMode(false)
      }
      return
    }

    if (isEditableTarget(event.target)) return
    if (event.metaKey || event.ctrlKey || event.altKey) return

    if (event.code === 'Space') {
      event.preventDefault()
      playerStore.togglePlayPause()
      return
    }

    switch (event.key) {
      case 'j':
      case 'J':
        playerStore.nextPara()
        break
      case 'k':
      case 'K':
        playerStore.prevPara()
        break
      case 'l':
      case 'L':
        playerStore.seekBySeconds(10)
        break
      case 'm':
      case 'M':
        playerStore.toggleMute()
        break
      case 'r':
      case 'R':
        workspaceStore.toggleReadingMode()
        break
      case '[':
        workspaceStore.toggleSidebar()
        break
      case '?':
        if (workspaceStore.shortcutsModalOpen) {
          workspaceStore.closeShortcutsModal()
        } else {
          workspaceStore.openShortcutsModal()
        }
        break
    }
  }

  onMounted(() => window.addEventListener('keydown', onKeyDown))
  onUnmounted(() => window.removeEventListener('keydown', onKeyDown))
}
