import type { PronunciationEntry } from '@/types/workspace'

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Applies user-defined pronunciation overrides with whole-word matching.
 * Longer terms are applied first so specific terms win over substrings.
 */
export function applyPronunciationDictionary(
  text: string,
  entries: PronunciationEntry[],
): string {
  if (!text || entries.length === 0) return text

  const sorted = [...entries]
    .filter((entry) => entry.term.trim() && entry.spokenAs.trim())
    .sort((a, b) => b.term.length - a.term.length)

  let output = text
  for (const entry of sorted) {
    const escaped = escapeRegExp(entry.term.trim())
    const startsWithWord = /^\w/.test(entry.term.trim())
    const endsWithWord = /\w$/.test(entry.term.trim())
    const pattern = `${startsWithWord ? '\\b' : ''}${escaped}${endsWithWord ? '\\b' : ''}`
    const regex = new RegExp(pattern, 'gi')
    output = output.replace(regex, () => entry.spokenAs.trim())
  }

  return output
}
