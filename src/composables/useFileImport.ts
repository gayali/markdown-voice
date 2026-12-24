import { useDocumentStore } from '@/stores/document'
import { useNotificationsStore } from '@/stores/notifications'
import { usePlayerStore } from '@/stores/player'
import {
  formatMegabytes,
  MAX_MARKDOWN_BYTES,
  WARN_MARKDOWN_BYTES,
} from '@/utils/security'

export function useFileImport() {
  const documentStore = useDocumentStore()
  const playerStore = usePlayerStore()
  const notifications = useNotificationsStore()

  function readMarkdownFile(file: File | undefined) {
    if (!file) return

    if (file.size > MAX_MARKDOWN_BYTES) {
      notifications.error(
        `File is too large (${formatMegabytes(file.size)}). Maximum allowed size is ${formatMegabytes(MAX_MARKDOWN_BYTES)}.`,
      )
      return
    }

    if (file.size > WARN_MARKDOWN_BYTES) {
      notifications.warning(
        `Large file (${formatMegabytes(file.size)}). Editing or previewing may feel slower.`,
      )
    }

    const reader = new FileReader()
    reader.onload = () => {
      documentStore.loadFile(file.name, String(reader.result ?? ''))
      playerStore.jumpToBlock(0)
    }
    reader.onerror = () => {
      notifications.error(`Failed to read "${file.name}".`)
    }
    reader.readAsText(file)
  }

  function handleFileInputChange(event: Event) {
    const input = event.target as HTMLInputElement
    const file = input.files?.[0]
    readMarkdownFile(file)
    // Reset so selecting the same file again still triggers change
    input.value = ''
  }

  return {
    readMarkdownFile,
    handleFileInputChange,
  }
}
