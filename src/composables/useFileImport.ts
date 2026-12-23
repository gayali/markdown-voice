import { useDocumentStore } from '@/stores/document'
import { usePlayerStore } from '@/stores/player'

export function useFileImport() {
  const documentStore = useDocumentStore()
  const playerStore = usePlayerStore()

  function readMarkdownFile(file: File | undefined) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      documentStore.loadFile(file.name, String(reader.result ?? ''))
      playerStore.jumpToBlock(0)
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
