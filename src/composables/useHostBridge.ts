import { onMounted, onUnmounted, watch } from 'vue'
import { useDocumentStore } from '@/stores/document'
import { useNotificationsStore } from '@/stores/notifications'
import { usePlayerStore } from '@/stores/player'
import { formatMegabytes, MAX_MARKDOWN_BYTES, utf8ByteLength } from '@/utils/security'

interface HostMessage {
  type: 'LOAD_DOCUMENT' | 'SET_RUNTIME_CONFIG'
  title?: string
  content?: string
  wasmBaseUrl?: string
  numThreads?: number
}

interface VsCodeApi {
  postMessage: (msg: unknown) => void
}

declare global {
  interface Window {
    acquireVsCodeApi?: () => VsCodeApi
    __MARKDOWN_VOICE_CONFIG__?: {
      wasmBaseUrl?: string
      numThreads?: number
    }
  }
  const chrome:
    | {
        runtime?: {
          id?: string
          getURL?: (path: string) => string
          onMessage?: {
            addListener: (
              cb: (
                message: unknown,
                sender: { id?: string },
              ) => void,
            ) => void
            removeListener: (
              cb: (
                message: unknown,
                sender: { id?: string },
              ) => void,
            ) => void
          }
        }
      }
    | undefined
}

function isAllowedWasmBaseUrl(url: string): boolean {
  if (url.startsWith('/') && !url.startsWith('//')) return true
  try {
    const parsed = new URL(url)
    if (
      parsed.protocol === 'chrome-extension:' ||
      parsed.protocol === 'vscode-webview:' ||
      parsed.protocol === 'https:' && parsed.hostname.endsWith('.vscode-cdn.net')
    ) {
      return true
    }
    return parsed.origin === window.location.origin
  } catch {
    return false
  }
}

export function isChromeExtensionContext(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome?.runtime?.id)
}

export function useHostBridge() {
  const documentStore = useDocumentStore()
  const playerStore = usePlayerStore()
  const notifications = useNotificationsStore()

  let vscodeApi: VsCodeApi | null = null

  function handleHostMessage(raw: unknown) {
    if (!raw || typeof raw !== 'object') return
    const msg = raw as Partial<HostMessage>

    if (msg.type === 'SET_RUNTIME_CONFIG') {
      const next: { wasmBaseUrl?: string; numThreads?: number } = {}
      if (typeof msg.wasmBaseUrl === 'string' && isAllowedWasmBaseUrl(msg.wasmBaseUrl)) {
        next.wasmBaseUrl = msg.wasmBaseUrl
      }
      if (typeof msg.numThreads === 'number' && Number.isFinite(msg.numThreads) && msg.numThreads >= 1) {
        next.numThreads = Math.min(8, Math.floor(msg.numThreads))
      }
      playerStore.configurePiperRuntime(next)
      return
    }

    if (msg.type === 'LOAD_DOCUMENT' && typeof msg.content === 'string') {
      const bytes = utf8ByteLength(msg.content)
      if (bytes > MAX_MARKDOWN_BYTES) {
        notifications.error(
          `Document is too large (${formatMegabytes(bytes)}). Max allowed is ${formatMegabytes(MAX_MARKDOWN_BYTES)}.`,
        )
        return
      }
      playerStore.stop()
      const title = typeof msg.title === 'string' && msg.title.trim() ? msg.title.trim() : 'document.md'
      documentStore.loadFile(title, msg.content)
      playerStore.jumpToBlock(0, false)
    }
  }

  function onWindowMessage(event: MessageEvent) {
    handleHostMessage(event.data)
  }

  function onChromeMessage(message: unknown, sender: { id?: string }) {
    if (!isChromeExtensionContext()) return
    if (sender.id !== chrome!.runtime!.id) return
    handleHostMessage(message)
  }

  // Apply injected host runtime config synchronously so App.onMounted sees the right WASM base URL
  if (typeof window !== 'undefined' && window.__MARKDOWN_VOICE_CONFIG__) {
    handleHostMessage({
      type: 'SET_RUNTIME_CONFIG',
      ...window.__MARKDOWN_VOICE_CONFIG__,
    })
  }

  if (isChromeExtensionContext() && chrome?.runtime?.getURL) {
    playerStore.configurePiperRuntime({
      wasmBaseUrl: chrome.runtime.getURL('wasm/'),
      numThreads: 1,
    })
  }

  onMounted(() => {
    if (isChromeExtensionContext()) {
      chrome?.runtime?.onMessage?.addListener(onChromeMessage)
    }

    if (typeof window.acquireVsCodeApi === 'function') {
      vscodeApi = window.acquireVsCodeApi()
      vscodeApi.postMessage({ type: 'READY' })
    }

    window.addEventListener('message', onWindowMessage)
  })

  onUnmounted(() => {
    window.removeEventListener('message', onWindowMessage)
    if (isChromeExtensionContext()) {
      chrome?.runtime?.onMessage?.removeListener(onChromeMessage)
    }
  })

  // Notify VS Code editor which line range is active for live highlighting
  watch(
    () => playerStore.activeBlockIndex,
    (blockIndex) => {
      if (!vscodeApi) return
      const block = documentStore.parsed.blocks[blockIndex]
      const pos = block?.position
      if (!pos) return
      vscodeApi.postMessage({
        type: 'ACTIVE_BLOCK_CHANGED',
        startLine: pos.startLine,
        endLine: pos.endLine,
      })
    },
  )
}
