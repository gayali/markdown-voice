import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { SAMPLES } from '@/data/samples'
import { parseMarkdownAst } from '@/services/markdown/astParser'
import type {
  DocumentProgress,
  DocumentRecord,
  RecentDocItem,
  SampleKey,
  SavedDocItem,
} from '@/types/workspace'

function makeId(prefix = 'doc'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000)
  if (diffSec < 60) return 'Just now'
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return 'Today'
  if (diffSec < 172800) return 'Yesterday'
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function buildSeedDocuments(): DocumentRecord[] {
  const now = Date.now()
  return [
    {
      id: 'sample-guide',
      title: SAMPLES.guide.title,
      content: SAMPLES.guide.content,
      sampleKey: 'guide',
      saved: false,
      createdAt: now,
      updatedAt: now,
    },
  ]
}

export const useDocumentStore = defineStore('document', () => {
  const documents = ref<DocumentRecord[]>(buildSeedDocuments())
  const progressByDoc = ref<Record<string, DocumentProgress>>({})

  const activeDocId = ref<string | null>('sample-guide')
  const sampleKey = ref<SampleKey | null>('guide')
  const title = ref(SAMPLES.guide.title)
  const content = ref(SAMPLES.guide.content)
  const isEmpty = ref(false)

  const parsed = computed(() => parseMarkdownAst(content.value))
  const totalBlocks = computed(() => Math.max(1, parsed.value.blocks.length))

  const activeDoc = computed(
    () => documents.value.find((doc) => doc.id === activeDocId.value) ?? null,
  )

  const recentDocs = computed<RecentDocItem[]>(() =>
    [...documents.value]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 8)
      .map((doc) => {
        const pct = progressByDoc.value[doc.id]?.progressPercent ?? 0
        const barVariant = pct >= 100 ? 'success' : pct >= 50 ? 'secondary' : 'primary'
        return {
          id: doc.id,
          title: doc.title,
          sampleKey: doc.sampleKey,
          updatedAt: formatRelativeTime(doc.updatedAt),
          progress: pct,
          saved: doc.saved,
          barVariant,
        }
      }),
  )

  const savedDocs = computed<SavedDocItem[]>(() =>
    documents.value
      .filter((doc) => doc.saved)
      .map((doc) => ({
        id: doc.id,
        title: doc.title,
        sampleKey: doc.sampleKey,
      })),
  )

  function loadDocumentById(id: string): DocumentProgress | null {
    const found = documents.value.find((doc) => doc.id === id)
    if (!found) return null
    activeDocId.value = found.id
    sampleKey.value = found.sampleKey
    title.value = found.title
    content.value = found.content
    isEmpty.value = false
    return progressByDoc.value[found.id] ?? null
  }

  function loadSample(key: SampleKey): DocumentProgress | null {
    const existing = documents.value.find((doc) => doc.sampleKey === key)
    if (existing) {
      return loadDocumentById(existing.id)
    }
    const sample = SAMPLES[key]
    const now = Date.now()
    const doc: DocumentRecord = {
      id: `sample-${key}`,
      title: sample.title,
      content: sample.content,
      sampleKey: key,
      saved: false,
      createdAt: now,
      updatedAt: now,
    }
    documents.value.unshift(doc)
    activeDocId.value = doc.id
    sampleKey.value = key
    title.value = doc.title
    content.value = doc.content
    isEmpty.value = false
    return null
  }

  function loadFile(fileName: string, fileContent: string) {
    const now = Date.now()
    const doc: DocumentRecord = {
      id: makeId('doc'),
      title: fileName,
      content: fileContent,
      sampleKey: null,
      saved: false,
      createdAt: now,
      updatedAt: now,
    }
    documents.value.unshift(doc)
    activeDocId.value = doc.id
    sampleKey.value = null
    title.value = doc.title
    content.value = doc.content
    isEmpty.value = false
  }

  function updateContent(nextContent: string) {
    content.value = nextContent
    if (isEmpty.value && nextContent.trim().length > 0) {
      isEmpty.value = false
    }

    const now = Date.now()
    if (!activeDocId.value) {
      const doc: DocumentRecord = {
        id: makeId('doc'),
        title: title.value || 'Untitled.md',
        content: nextContent,
        sampleKey: null,
        saved: false,
        createdAt: now,
        updatedAt: now,
      }
      documents.value.unshift(doc)
      activeDocId.value = doc.id
      return
    }

    const existing = documents.value.find((doc) => doc.id === activeDocId.value)
    if (existing) {
      existing.content = nextContent
      existing.updatedAt = now
    }
  }

  function renameActiveDocument(nextTitle: string) {
    const clean = nextTitle.trim()
    if (!clean) return
    title.value = clean
    const existing = activeDoc.value
    if (existing) {
      existing.title = clean
      existing.updatedAt = Date.now()
    }
  }

  function toggleSaveDocument(id: string) {
    const target = documents.value.find((doc) => doc.id === id)
    if (!target) return
    target.saved = !target.saved
    target.updatedAt = Date.now()
  }

  function removeDocument(id: string) {
    documents.value = documents.value.filter((doc) => doc.id !== id)
    delete progressByDoc.value[id]
    if (activeDocId.value === id) {
      const next = documents.value[0]
      if (next) {
        loadDocumentById(next.id)
      } else {
        clearDocument()
      }
    }
  }

  function recordProgress(blockIndex: number, segmentIndex: number, progressPercent: number) {
    if (!activeDocId.value || isEmpty.value) return
    progressByDoc.value[activeDocId.value] = {
      docId: activeDocId.value,
      blockIndex,
      segmentIndex,
      progressPercent: Math.min(100, Math.max(0, Math.round(progressPercent))),
      updatedAt: Date.now(),
    }
  }

  function clearDocument() {
    activeDocId.value = null
    sampleKey.value = null
    title.value = 'Untitled.md'
    content.value = ''
    isEmpty.value = true
  }

  return {
    documents,
    progressByDoc,
    activeDocId,
    activeDoc,
    sampleKey,
    title,
    content,
    isEmpty,
    recentDocs,
    savedDocs,
    parsed,
    totalBlocks,
    loadDocumentById,
    loadSample,
    loadFile,
    updateContent,
    renameActiveDocument,
    toggleSaveDocument,
    removeDocument,
    recordProgress,
    clearDocument,
  }
})
