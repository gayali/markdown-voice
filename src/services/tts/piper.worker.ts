import type { InferenceSession } from 'onnxruntime-web'
import { PIPER_HF_BASE as HF_BASE, PIPER_PATH_MAP as PATH_MAP } from './modelCatalog'

type VoiceId = string
interface Progress {
  url: string
  total: number
  loaded: number
}

interface PiperModelConfig {
  audio: { sample_rate: number }
  espeak: { voice: string }
  inference: {
    noise_scale: number
    length_scale: number
    noise_w: number
  }
  phoneme_id_map: Record<string, number[]>
  num_speakers: number
}

interface PiperRuntimeConfig {
  wasmBaseUrl: string
  numThreads: number
  ortWasmBinary?: ArrayBuffer
  phonemizeWasmBinary?: ArrayBuffer
  phonemizeDataBinary?: ArrayBuffer
}

type WorkerRequest =
  | { id: number; type: 'configure'; config: Partial<PiperRuntimeConfig> }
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

interface PhonemizeModule {
  callMain: (args: string[]) => void
}

type CreatePhonemizeFn = (options: {
  print: (data: string) => void
  printErr: (message: string) => void
  locateFile: (url: string) => string
  wasmBinary?: ArrayBuffer
  getPreloadedPackage?: (name: string, size: number) => ArrayBuffer | undefined
}) => Promise<PhonemizeModule>

function getDefaultWasmBaseUrl(): string {
  try {
    return new URL('/wasm/', self.location.href).href
  } catch {
    return '/wasm/'
  }
}

let runtimeConfig: PiperRuntimeConfig = {
  wasmBaseUrl: getDefaultWasmBaseUrl(),
  numThreads: globalThis.crossOriginIsolated
    ? Math.max(1, Math.min(4, navigator.hardwareConcurrency || 1))
    : 1,
}

let ortModule: typeof import('onnxruntime-web') | null = null
let ortSession: InferenceSession | null = null
let modelConfig: PiperModelConfig | null = null
let createPiperPhonemize: CreatePhonemizeFn | null = null
let activeVoiceId: string | null = null
let activeRequestId = 0

function normalizeBaseUrl(url: string): string {
  return url.endsWith('/') ? url : `${url}/`
}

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

function pcm2wav(buffer: Float32Array, numChannels: number, sampleRate: number): ArrayBuffer {
  const bufferLength = buffer.length
  const headerLength = 44
  const view = new DataView(new ArrayBuffer(bufferLength * numChannels * 2 + headerLength))
  view.setUint32(0, 1179011410, true) // RIFF
  view.setUint32(4, view.buffer.byteLength - 8, true)
  view.setUint32(8, 1163280727, true) // WAVE
  view.setUint32(12, 544501094, true) // fmt
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, numChannels * 2 * sampleRate, true)
  view.setUint16(32, numChannels * 2, true)
  view.setUint16(34, 16, true)
  view.setUint32(36, 1635017060, true) // data
  view.setUint32(40, 2 * bufferLength, true)
  let p = headerLength
  for (let i = 0; i < bufferLength; i++) {
    const v = buffer[i] ?? 0
    if (v >= 1) view.setInt16(p, 32767, true)
    else if (v <= -1) view.setInt16(p, -32768, true)
    else view.setInt16(p, (v * 32768) | 0, true)
    p += 2
  }
  return view.buffer
}

function splitIntoChunks(text: string, maxLength = 180): string[] {
  const trimmed = text.trim()
  if (!trimmed) return []
  if (trimmed.length <= maxLength) return [trimmed]
  const sentences = trimmed.match(/[^.!?…\n]+[.!?…]*\s*/g) ?? [trimmed]
  const chunks: string[] = []
  let current = ''
  const pushCurrent = () => {
    const c = current.trim()
    if (c) chunks.push(c)
    current = ''
  }
  for (const sentence of sentences) {
    if ((current + sentence).length > maxLength) pushCurrent()
    if (sentence.length > maxLength) {
      let piece = ''
      for (const word of sentence.split(/\s+/)) {
        if ((piece + ' ' + word).trim().length > maxLength) {
          const p = piece.trim()
          if (p) chunks.push(p)
          piece = word
        } else {
          piece = piece ? `${piece} ${word}` : word
        }
      }
      current = piece
    } else {
      current += sentence
    }
  }
  pushCurrent()
  return chunks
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

async function listCachedVoices(): Promise<string[]> {
  try {
    const root = await navigator.storage.getDirectory()
    const dir = await root.getDirectoryHandle('piper', { create: true })
    const result: string[] = []
    for await (const [name] of (dir as unknown as AsyncIterable<[string, FileSystemHandle]>)) {
      if (name.endsWith('.onnx')) {
        const key = name.split('.')[0]
        if (key && key in PATH_MAP) result.push(key)
      }
    }
    return result
  } catch {
    return []
  }
}

async function removeCachedVoice(voiceId: VoiceId): Promise<void> {
  const path = PATH_MAP[voiceId]
  if (!path) return
  const modelName = path.split('/').at(-1)
  if (!modelName) return
  await Promise.all([
    removeFileFromOpfs(modelName),
    removeFileFromOpfs(`${modelName}.json`),
  ])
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

    let res: Response
    try {
      res = await fetch(url)
    } catch (err) {
      throw new Error(`Failed to fetch ${fileName}: ${err instanceof Error ? err.message : String(err)}`)
    }
    if (!res.ok) {
      throw new Error(`Failed to fetch ${fileName} (${res.status})`)
    }

    if (fileName.endsWith('.onnx.json')) {
      const text = await res.text()
      JSON.parse(text)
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

let ortWasmBlobUrl: string | null = null

async function ensureRuntimeLoaded(): Promise<void> {
  if (!createPiperPhonemize) {
    const mod = await import('@diffusionstudio/piper-wasm/build/piper_phonemize.js' as string)
    createPiperPhonemize = (mod.default ?? mod.createPiperPhonemize) as CreatePhonemizeFn
  }

  if (!ortModule) {
    const loaded = await import('onnxruntime-web/wasm')
    ortModule = (loaded.default ?? loaded) as typeof import('onnxruntime-web')
  }

  if (ortModule.env?.wasm) {
    const base = normalizeBaseUrl(runtimeConfig.wasmBaseUrl)
    const threaded = runtimeConfig.numThreads > 1 && !runtimeConfig.ortWasmBinary
    ortModule.env.wasm.numThreads = threaded ? runtimeConfig.numThreads : 1
    ortModule.env.wasm.simd = true
    ortModule.env.wasm.proxy = false
    if (runtimeConfig.ortWasmBinary) {
      if (!ortWasmBlobUrl) {
        ortWasmBlobUrl = URL.createObjectURL(
          new Blob([runtimeConfig.ortWasmBinary.slice(0)], { type: 'application/wasm' }),
        )
      }
      ortModule.env.wasm.wasmPaths = {
        'ort-wasm.wasm': ortWasmBlobUrl,
        'ort-wasm-simd.wasm': ortWasmBlobUrl,
        'ort-wasm-threaded.wasm': ortWasmBlobUrl,
        'ort-wasm-simd-threaded.wasm': ortWasmBlobUrl,
      }
    } else {
      ortModule.env.wasm.wasmPaths = {
        'ort-wasm.wasm': `${base}ort-wasm-simd.wasm`,
        'ort-wasm-simd.wasm': `${base}ort-wasm-simd.wasm`,
        'ort-wasm-threaded.wasm': `${base}${threaded ? 'ort-wasm-simd-threaded.wasm' : 'ort-wasm-simd.wasm'}`,
        'ort-wasm-simd-threaded.wasm': `${base}${threaded ? 'ort-wasm-simd-threaded.wasm' : 'ort-wasm-simd.wasm'}`,
      }
    }
  }
}

async function ensureSession(requestId: number, voiceId: VoiceId): Promise<InferenceSession> {
  activeRequestId = requestId

  if (ortSession && modelConfig && activeVoiceId === voiceId) {
    return ortSession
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

  await ensureVoiceCached(voiceId, true)
  await ensureRuntimeLoaded()

  const path = PATH_MAP[voiceId]
  const modelName = path?.split('/').at(-1)
  if (!modelName || !ortModule) {
    throw new Error(`Unable to load voice "${voiceId}"`)
  }

  const configFile = await readFileFromOpfs(`${modelName}.json`)
  const modelFile = await readFileFromOpfs(modelName)
  if (!configFile || !modelFile) {
    throw new Error(`Cached assets missing for "${voiceId}"`)
  }

  modelConfig = JSON.parse(await configFile.text()) as PiperModelConfig
  ortSession = await ortModule.InferenceSession.create(await modelFile.arrayBuffer(), {
    executionProviders: ['wasm'],
  })
  activeVoiceId = voiceId
  return ortSession
}

async function predictChunk(text: string): Promise<Float32Array> {
  if (!createPiperPhonemize || !ortModule || !ortSession || !modelConfig) {
    throw new Error('Piper runtime not initialized.')
  }

  const base = normalizeBaseUrl(runtimeConfig.wasmBaseUrl)
  const input = JSON.stringify([{ text: text.trim() }])

  const phonemeIds = await new Promise<number[]>((resolve, reject) => {
    void createPiperPhonemize!({
      print: (data) => {
        try {
          resolve((JSON.parse(data) as { phoneme_ids: number[] }).phoneme_ids)
        } catch (err) {
          reject(err)
        }
      },
      printErr: (message) => {
        if (message && message.toLowerCase().includes('error')) {
          reject(new Error(message))
        }
      },
      locateFile: (url) => {
        if (url.endsWith('.wasm')) return `${base}piper_phonemize.wasm`
        if (url.endsWith('.data')) return `${base}piper_phonemize.data`
        return url
      },
      ...(runtimeConfig.phonemizeWasmBinary
        ? { wasmBinary: runtimeConfig.phonemizeWasmBinary.slice(0) }
        : {}),
      ...(runtimeConfig.phonemizeDataBinary
        ? {
            getPreloadedPackage: (name: string) =>
              name.endsWith('.data') ? runtimeConfig.phonemizeDataBinary!.slice(0) : undefined,
          }
        : {}),
    })
      .then((module) => {
        module.callMain([
          '-l',
          modelConfig!.espeak.voice,
          '--input',
          input,
          '--espeak_data',
          '/espeak-ng-data',
        ])
      })
      .catch(reject)
  })

  const speakerId = 0
  const { noise_scale, length_scale, noise_w } = modelConfig.inference
  const feeds: Record<string, import('onnxruntime-web').Tensor> = {
    input: new ortModule.Tensor(
      'int64',
      BigInt64Array.from(phonemeIds.map((id) => BigInt(id))),
      [1, phonemeIds.length],
    ),
    input_lengths: new ortModule.Tensor('int64', BigInt64Array.from([BigInt(phonemeIds.length)]), [
      1,
    ]),
    scales: new ortModule.Tensor('float32', Float32Array.from([noise_scale, length_scale, noise_w]), [
      3,
    ]),
  }

  if (modelConfig.num_speakers > 1) {
    feeds.sid = new ortModule.Tensor('int64', BigInt64Array.from([BigInt(speakerId)]), [1])
  }

  const output = await ortSession.run(feeds)
  const audioTensor = output.output
  if (!audioTensor) {
    throw new Error('ONNX session returned no audio output.')
  }
  return audioTensor.data as Float32Array
}

async function synthesizeText(text: string): Promise<ArrayBuffer> {
  const chunks = splitIntoChunks(text)
  if (chunks.length === 0) throw new Error('No text to synthesize.')

  const pcms: Float32Array[] = []
  for (const chunk of chunks) {
    pcms.push(await predictChunk(chunk))
  }

  const totalLength = pcms.reduce((sum, pcm) => sum + pcm.length, 0)
  const merged = new Float32Array(totalLength)
  let offset = 0
  for (const pcm of pcms) {
    merged.set(pcm, offset)
    offset += pcm.length
  }

  const sampleRate = modelConfig?.audio.sample_rate ?? 22050
  return pcm2wav(merged, 1, sampleRate)
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data

  try {
    switch (msg.type) {
      case 'configure': {
        runtimeConfig = {
          wasmBaseUrl: msg.config.wasmBaseUrl
            ? normalizeBaseUrl(msg.config.wasmBaseUrl)
            : runtimeConfig.wasmBaseUrl,
          numThreads:
            typeof msg.config.numThreads === 'number' && msg.config.numThreads >= 1
              ? Math.floor(msg.config.numThreads)
              : runtimeConfig.numThreads,
          ortWasmBinary: msg.config.ortWasmBinary ?? runtimeConfig.ortWasmBinary,
          phonemizeWasmBinary: msg.config.phonemizeWasmBinary ?? runtimeConfig.phonemizeWasmBinary,
          phonemizeDataBinary: msg.config.phonemizeDataBinary ?? runtimeConfig.phonemizeDataBinary,
        }
        break
      }
      case 'init': {
        await ensureSession(msg.id, msg.voiceId)
        const cachedVoices = await listCachedVoices()
        post({ id: msg.id, type: 'init_done', voiceId: msg.voiceId, cachedVoices })
        break
      }
      case 'prefetch': {
        await ensureVoiceCached(msg.voiceId)
        const cachedVoices = await listCachedVoices()
        post({ id: msg.id, type: 'prefetch_done', voiceId: msg.voiceId, cachedVoices })
        break
      }
      case 'synthesize': {
        await ensureSession(msg.id, msg.voiceId)
        post({
          id: msg.id,
          type: 'progress',
          phase: 'synthesizing',
          loadedBytes: 0,
          totalBytes: 0,
          percent: 60,
          label: 'Synthesizing…',
        })
        const buffer = await synthesizeText(msg.text)
        post(
          {
            id: msg.id,
            type: 'synthesize_done',
            buffer,
            mimeType: 'audio/wav',
          },
          [buffer],
        )
        break
      }
      case 'stored': {
        const voiceIds = await listCachedVoices()
        post({ id: msg.id, type: 'stored_done', voiceIds })
        break
      }
      case 'remove': {
        await removeCachedVoice(msg.voiceId)
        if (activeVoiceId === msg.voiceId) {
          ortSession = null
          modelConfig = null
          activeVoiceId = null
        }
        const voiceIds = await listCachedVoices()
        post({ id: msg.id, type: 'remove_done', voiceIds })
        break
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    post({ id: msg.id, type: 'error', message })
  }
}
