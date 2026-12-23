import { describe, expect, it } from 'vitest'
import { parseMarkdown, tokenizeHighlightLines } from '../markdownParser'

describe('markdownParser wrapper', () => {
  it('delegates parsing to the AST parser', () => {
    const result = parseMarkdown('# Title\n\nIntro paragraph with `code`.\n\n```ts\nconst x = 1\n```\n\n## Next')
    expect(result.headings).toHaveLength(2)
    expect(result.blocks).toHaveLength(4)
    expect(result.blocks[2]).toMatchObject({ type: 'code', lang: 'ts', text: 'const x = 1' })
  })

  it('handles empty input', () => {
    const result = parseMarkdown('')
    expect(result.blocks).toEqual([])
    expect(result.headings).toEqual([])
    expect(result.wordCount).toBe(0)
  })

  it('classifies highlight lines including lists, blockquotes, and hr', () => {
    const lines = tokenizeHighlightLines('# Heading\n```ts\n> quote\n- item\n---\nplain\n')
    expect(lines.map((l) => l.kind)).toEqual([
      'heading',
      'fence',
      'blockquote',
      'list',
      'hr',
      'plain',
      'plain',
    ])
  })
})
