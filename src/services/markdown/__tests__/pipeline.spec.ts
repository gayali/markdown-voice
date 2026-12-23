import { describe, expect, it } from 'vitest'
import { parseMarkdownAst } from '@/services/markdown/astParser'
import { applyPronunciationDictionary } from '@/services/markdown/pronunciation'
import { buildSpeechSegments } from '@/services/markdown/speechTransform'
import { normalizeTechnicalText, splitIntoSpeechChunks } from '@/services/markdown/textNormalizer'
import type { NarrationRules } from '@/types/workspace'

const defaultRules: NarrationRules = {
  codeBlocks: 'announce',
  inlineCode: 'normal',
  pauseAfterHeadings: true,
  pauseAtBullets: true,
  readLinkUrls: false,
  readImageAlt: true,
  readTablesNaturally: true,
}

describe('markdown AST pipeline', () => {
  it('parses all major GFM constructs with source positions', () => {
    const md = [
      '# Architecture Overview',
      '',
      'Read **bold**, *italic*, ~~old~~, `code`, [docs](https://example.com), and ![diagram](/a.png).',
      '',
      '- Item one',
      '- [x] Completed task',
      '  - Nested item',
      '',
      '> A thoughtful quote',
      '',
      '| Service | Latency |',
      '| --- | --- |',
      '| API | 12ms |',
      '',
      '---',
      '',
      '```typescript',
      'export const ok = true',
      '```',
    ].join('\n')

    const parsed = parseMarkdownAst(md)
    const types = parsed.blocks.map((b) => b.type)

    expect(types).toEqual([
      'heading',
      'paragraph',
      'list',
      'blockquote',
      'table',
      'thematicBreak',
      'code',
    ])
    expect(parsed.headings[0]?.text).toBe('Architecture Overview')
    expect(parsed.blocks[0]?.position?.startLine).toBe(1)
    expect(parsed.blocks[6]?.position?.startLine).toBe(17)
  })

  it('normalizes technical identifiers and acronyms deterministically', () => {
    expect(normalizeTechnicalText('Check API and JWT for user_id in claimNextJob')).toBe(
      'Check A P I and J W T for user id in claim Next Job',
    )
  })

  it('applies pronunciation dictionary whole-word overrides first', () => {
    const result = applyPronunciationDictionary('Use kubectl with ONNX and ONNXRuntime', [
      { term: 'ONNX', spokenAs: 'on-ex' },
      { term: 'kubectl', spokenAs: 'cube-control' },
    ])
    expect(result).toBe('Use cube-control with on-ex and ONNXRuntime')
  })

  it('respects code block modes (skip, announce, literal)', () => {
    const parsed = parseMarkdownAst('```python\nprint("hi")\n```')

    const skipped = buildSpeechSegments(parsed, { ...defaultRules, codeBlocks: 'skip' }, [])
    expect(skipped[0]?.skipped).toBe(true)

    const announced = buildSpeechSegments(parsed, { ...defaultRules, codeBlocks: 'announce' }, [])
    expect(announced[0]?.skipped).toBe(false)
    expect(announced[0]?.spokenText).toContain('python code block')

    const literal = buildSpeechSegments(parsed, { ...defaultRules, codeBlocks: 'literal' }, [])
    expect(literal[0]?.spokenText).toContain('print')
  })

  it('splits long text into sentence-friendly speech chunks', () => {
    const longText = Array.from({ length: 10 }, (_, i) => `Sentence number ${i + 1} explains a detail.`).join(' ')
    const chunks = splitIntoSpeechChunks(longText, 120)
    expect(chunks.length).toBeGreaterThan(2)
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(120)
    }
  })

  it('handles large technical Markdown documents quickly', () => {
    const section = [
      '## Section Heading',
      'We evaluate API throughput using JWT auth and `user_id` indexes across worker nodes.',
      '- Check queue depth',
      '- Verify retries',
      '',
    ].join('\n')
    const largeMd = '# Large RFC\n\n' + section.repeat(80)

    const parsed = parseMarkdownAst(largeMd)
    const segments = buildSpeechSegments(parsed, defaultRules, [])
    expect(parsed.headings.length).toBe(81)
    expect(segments.length).toBeGreaterThan(200)
  })
})
