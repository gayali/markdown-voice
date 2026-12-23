import type { HighlightLine } from '@/types/workspace'
export { parseMarkdownAst as parseMarkdown, flattenInlineText } from '@/services/markdown/astParser'

export function tokenizeHighlightLines(mdText: string): HighlightLine[] {
  return mdText.split('\n').map((line) => {
    if (/^#{1,6}\s/.test(line)) {
      return { kind: 'heading', text: line }
    }
    if (/^```/.test(line)) {
      return { kind: 'fence', text: line }
    }
    if (/^\s*>/.test(line)) {
      return { kind: 'blockquote', text: line }
    }
    if (/^\s*([-*+]|\d+\.)\s/.test(line)) {
      return { kind: 'list', text: line }
    }
    if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) {
      return { kind: 'hr', text: line }
    }
    return { kind: 'plain', text: line || ' ' }
  })
}
