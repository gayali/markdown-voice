import {
  HF_BASE,
  PATH_MAP,
  TtsSession,
  remove as removeModel,
  stored as storedModels,
  type Progress,
  type VoiceId,
} from '@mintplex-labs/piper-tts-web'

type WorkerRequest =
  | { id: number; type: 'init'; voiceId: VoiceId }
  | { id: number; type: 'prefetch'; voiceId: VoiceId }
  | { id: number; type: 'synthesize'; voiceId: VoiceId; text: string }
  | { id: number; type: 'stored' }
  | { id: number; type: 'remove'; voiceId: VoiceId }

type WorkerResponse =
  | {
      id: number
      type: 'progress'
      phase: 'downloading' | 'initializing' | 'synthesizing'
      loadedBytes: number
      totalBytes: number
      percent: number
      label: string
    }
  | { id: number; type: 'init_done'; voiceId: string; cachedVoices: string[] }
  | { id: number; type: 'prefetch_done'; voiceId: string; cachedVoices: string[] }
  | { id: number; type: 'synthesize_done'; buffer: ArrayBuffer; mimeType: string }
  | { id: number; type: 'stored_done'; voiceIds: string[] }
  | { id: number; type: 'remove_done'; voiceIds: string[] }
  | { id: number; type: 'error'; message: string }

let session: TtsSession | null = null
let activeVoiceId: string | null = null
let activeRequestId = 0

function post(message: WorkerResponse, transfer?: Transferable[]) {
  if (transfer && transfer.length > 0) {
    self.postMessage(message, { transfer })
  } else {
    self.postMessage(message)
  }
}

function forwardProgress(progress: Progress) {
  const id = activeRequestId
  const loadedBytes = progress.loaded ?? 0
  const totalBytes = progress.total ?? 0
  const percent = totalBytes > 0 ? Math.min(99, Math.round((loadedBytes / totalBytes) * 100)) : 50
  const isModelAsset = progress.url.endsWith('.onnx') || progress.url.includes('piper-voices')
  post({
    id,
    type: 'progress',
    phase: isModelAsset ? 'downloading' : 'initializing',
    loadedBytes,
    totalBytes,
    percent,
    label: isModelAsset ? 'Downloading…' : 'Loading…',
  })
}

async function cacheFileInOpfs(fileName: string, blob: Blob): Promise<void> {
  const root = await navigator.storage.getDirectory()
  const dir = await root.getDirectoryHandle('piper', { create: true })
  const handle = await dir.getFileHandle(fileName, { create: true })
  const writable = await handle.createWritable()
  await writable.write(blob)
  await writable.close()
}

async function readFileFromOpfs(fileName: string): Promise<File | null> {
  try {
    const root = await navigator.storage.getDirectory()
    const dir = await root.getDirectoryHandle('piper', { create: true })
    const handle = await dir.getFileHandle(fileName)
    return await handle.getFile()
  } catch {
    return null
  }
}

async function removeFileFromOpfs(fileName: string): Promise<void> {
  try {
    const root = await navigator.storage.getDirectory()
    const dir = await root.getDirectoryHandle('piper', { create: true })
    await dir.removeEntry(fileName)
  } catch {
    // Ignore missing entries
  }
}

async function isCachedFileValid(fileName: string): Promise<boolean> {
  const file = await readFileFromOpfs(fileName)
  if (!file) return false
  if (fileName.endsWith('.onnx.json')) {
    try {
      const parsed = JSON.parse(await file.text()) as unknown
      return typeof parsed === 'object' && parsed !== null
    } catch {
      return false
    }
  }
  if (fileName.endsWith('.onnx')) {
    return file.size > 1_000_000
  }
  return file.size > 0
}

/**
 * Downloads model + config into OPFS, validates integrity, and awaits completion.
 * Self-heals corrupt entries (e.g. "Entry not found" text cached by piper-tts-web).
 */
async function ensureVoiceCached(voiceId: VoiceId, reportProgress = false): Promise<void> {
  const path = PATH_MAP[voiceId]
  if (!path) {
    throw new Error(`Unknown voice model: ${voiceId}`)
  }

  const urls = [`${HF_BASE}/${path}`, `${HF_BASE}/${path}.json`]
  for (const url of urls) {
    const fileName = url.split('/').at(-1)
    if (!fileName) continue
    if (await isCachedFileValid(fileName)) continue

    await removeFileFromOpfs(fileName)

    const res = await fetch(url)
    if (!res.ok) {
      throw new Error(`Failed to fetch ${fileName} (${res.status})`)
    }

    if (fileName.endsWith('.onnx.json')) {
      const text = await res.text()
      JSON.parse(text) // Throw before caching if response is not valid JSON
      await cacheFileInOpfs(fileName, new Blob([text], { type: 'application/json' }))
      continue
    }

    const total = Number(res.headers.get('Content-Length') ?? 0)
    const reader = res.body?.getReader()
    const chunks: Uint8Array<ArrayBuffer>[] = []
    let loaded = 0

    if (reader) {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        loaded += value.length
        if (reportProgress) {
          forwardProgress({ url, total, loaded })
        }
      }
    }

    const blob = reader ? new Blob(chunks) : await res.blob()
    if (blob.size <= 1_000_000) {
      throw new Error(`Downloaded ${fileName} is unexpectedly small (${blob.size} bytes)`)
    }
    await cacheFileInOpfs(fileName, blob)
  }
}

async function ensureSession(requestId: number, voiceId: VoiceId): Promise<TtsSession> {
  activeRequestId = requestId

  if (session && activeVoiceId === voiceId && session.waitReady) {
    await session.waitReady
    return session
  }

  post({
    id: requestId,
    type: 'progress',
    phase: 'initializing',
    loadedBytes: 0,
    totalBytes: 0,
    percent: 5,
    label: 'Loading…',
  })

  // Validate/heal OPFS cache before TtsSession parses the model JSON.
  await ensureVoiceCached(voiceId, true)

  // Reset piper-tts-web's static singleton so switching voices loads the new ONNX model.
  if (activeVoiceId && activeVoiceId !== voiceId) {
    TtsSession._instance = null
  }

  // Note: TtsSession.create() awaits constructor's internal init() without double-initializing.
  session = await TtsSession.create({
    voiceId,
    progress: (p) => forwardProgress(p),
  })
  activeVoiceId = voiceId
  return session
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data

  try {
    switch (msg.type) {
      case 'init': {
        await ensureSession(msg.id, msg.voiceId)
        const cachedVoices = await storedModels().catch(() => [])
        post({ id: msg.id, type: 'init_done', voiceId: msg.voiceId, cachedVoices })
        break
      }
      case 'prefetch': {
        await ensureVoiceCached(msg.voiceId)
        const cachedVoices = await storedModels().catch(() => [])
        post({ id: msg.id, type: 'prefetch_done', voiceId: msg.voiceId, cachedVoices })
        break
      }
      case 'synthesize': {
        const activeSession = await ensureSession(msg.id, msg.voiceId)
        post({
          id: msg.id,
          type: 'progress',
          phase: 'synthesizing',
          loadedBytes: 0,
          totalBytes: 0,
          percent: 60,
          label: 'Synthesizing…',
        })
        const blob = await activeSession.predict(msg.text)
        const buffer = await blob.arrayBuffer()
        post(
          {
            id: msg.id,
            type: 'synthesize_done',
            buffer,
            mimeType: blob.type || 'audio/wav',
          },
          [buffer],
        )
        break
      }
      case 'stored': {
        const voiceIds = await storedModels().catch(() => [])
        post({ id: msg.id, type: 'stored_done', voiceIds })
        break
      }
      case 'remove': {
        await removeModel(msg.voiceId)
        if (activeVoiceId === msg.voiceId) {
          session = null
          activeVoiceId = null
        }
        const voiceIds = await storedModels().catch(() => [])
        post({ id: msg.id, type: 'remove_done', voiceIds })
        break
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    post({ id: msg.id, type: 'error', message })
  }
}
