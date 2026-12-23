import type {
  InlineNode,
  ListBlock,
  NarrationRules,
  ParsedBlock,
  ParsedMarkdown,
  PronunciationEntry,
  SpeechSegment,
} from '@/types/workspace'
import { applyPronunciationDictionary } from './pronunciation'
import { normalizeTechnicalText } from './textNormalizer'

const WORDS_PER_MINUTE_BASE = 165

function estimateDurationSec(text: string, pauseAfterMs: number): number {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  const speechSec = (words / WORDS_PER_MINUTE_BASE) * 60
  return speechSec + pauseAfterMs / 1000
}

function inlineNodesToSpeech(nodes: InlineNode[], rules: NarrationRules): string {
  const parts: string[] = []

  for (const node of nodes) {
    switch (node.type) {
      case 'text':
        parts.push(node.value)
        break
      case 'strong':
      case 'emphasis':
      case 'delete':
        parts.push(inlineNodesToSpeech(node.children, rules))
        break
      case 'inlineCode':
        parts.push(
          rules.inlineCode === 'announce' ? `code, ${node.value}, end code` : node.value,
        )
        break
      case 'link': {
        const label = inlineNodesToSpeech(node.children, rules)
        if (rules.readLinkUrls && node.url) {
          parts.push(`${label} (link: ${node.url})`)
        } else {
          parts.push(label)
        }
        break
      }
      case 'image':
        if (rules.readImageAlt && node.alt) {
          parts.push(`Image: ${node.alt}.`)
        }
        break
      case 'break':
        parts.push(' ')
        break
    }
  }

  return parts.join('')
}

function listToSpeech(list: ListBlock, rules: NarrationRules): string {
  const sep = rules.pauseAtBullets ? '. ' : ', '
  const items = list.items.map((item, idx) => {
    const prefix =
      item.checked === true
        ? 'Completed: '
        : item.checked === false
          ? 'To do: '
          : list.ordered
            ? `${list.start + idx}. `
            : ''
    const base = inlineNodesToSpeech(item.children, rules).trim()
    const nested = item.nestedLists.map((nl) => listToSpeech(nl, rules)).join(sep)
    return [prefix + base, nested].filter(Boolean).join(sep)
  })
  return items.filter(Boolean).join(sep)
}

function finalizeSpokenText(raw: string, dictionary: PronunciationEntry[]): string {
  // Apply custom dictionary first so user overrides win over default acronym expansion
  const withCustom = applyPronunciationDictionary(raw, dictionary)
  return normalizeTechnicalText(withCustom)
}

export function buildSpeechSegments(
  parsed: ParsedMarkdown,
  rules: NarrationRules,
  dictionary: PronunciationEntry[],
): SpeechSegment[] {
  const segments: SpeechSegment[] = []
  let currentHeadingId: string | null = null
  let currentSectionTitle = 'Document'

  parsed.blocks.forEach((block: ParsedBlock, blockIndex: number) => {
    let rawText = ''
    let pauseAfterMs = 250
    let skipped = false

    switch (block.type) {
      case 'heading':
        currentHeadingId = block.id
        currentSectionTitle = block.text
        rawText = inlineNodesToSpeech(block.children, rules)
        pauseAfterMs = rules.pauseAfterHeadings ? 550 : 200
        break

      case 'paragraph':
        rawText = inlineNodesToSpeech(block.children, rules)
        pauseAfterMs = 300
        break

      case 'code':
        if (rules.codeBlocks === 'skip') {
          rawText = ''
          skipped = true
          pauseAfterMs = 0
        } else if (rules.codeBlocks === 'announce') {
          const langLabel = block.lang && block.lang !== 'code' ? block.lang : 'unspecified'
          rawText = `${langLabel} code block.`
          pauseAfterMs = 400
        } else {
          const langLabel = block.lang && block.lang !== 'code' ? `${block.lang} ` : ''
          rawText = `${langLabel}code: ${block.text}`
          pauseAfterMs = 450
        }
        break

      case 'list':
        rawText = listToSpeech(block, rules)
        pauseAfterMs = rules.pauseAtBullets ? 400 : 250
        break

      case 'blockquote':
        rawText =
          'Quote: ' +
          block.paragraphs.map((p) => inlineNodesToSpeech(p, rules).trim()).join(' ')
        pauseAfterMs = 400
        break

      case 'table': {
        if (!rules.readTablesNaturally) {
          rawText = `Table with ${block.rows.length} rows.`
        } else {
          const headers = block.headers.map((h) => inlineNodesToSpeech(h, rules).trim())
          const rowDescriptions = block.rows.map((row) =>
            row
              .map((cell, cIdx) => {
                const header = headers[cIdx]
                const val = inlineNodesToSpeech(cell, rules).trim()
                return header ? `${header}: ${val}` : val
              })
              .join(', '),
          )
          rawText = `Table. ${rowDescriptions.join('. ')}.`
        }
        pauseAfterMs = 450
        break
      }

      case 'thematicBreak':
        rawText = ''
        skipped = true
        pauseAfterMs = 450
        break
    }

    const cleanRaw = rawText.trim()
    const spokenText = skipped || !cleanRaw ? '' : finalizeSpokenText(cleanRaw, dictionary)

    segments.push({
      id: `seg-${blockIndex}`,
      index: segments.length,
      blockIndex,
      blockType: block.type,
      headingId: currentHeadingId,
      sectionTitle: currentSectionTitle,
      rawText: cleanRaw,
      spokenText,
      pauseAfterMs,
      estimatedDurationSec: skipped ? 0 : estimateDurationSec(spokenText, pauseAfterMs),
      position: block.position,
      skipped: skipped || !spokenText,
    })
  })

  return segments
}

export function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export function formatRemainingLabel(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds))
  const mins = Math.floor(safe / 60)
  const secs = safe % 60
  if (mins === 0) return `${secs}s`
  return `${mins}m ${secs}s`
}
