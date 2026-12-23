import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import { toString as mdastToString } from 'mdast-util-to-string'
import type {
  Blockquote,
  Code,
  Heading,
  List,
  ListItem,
  Node,
  Paragraph,
  PhrasingContent,
  Root,
  RootContent,
  Table,
  ThematicBreak,
} from 'mdast'
import type {
  BlockquoteBlock,
  CodeBlock,
  HeadingBlock,
  InlineNode,
  ListBlock,
  ListItemNode,
  OutlineHeading,
  ParagraphBlock,
  ParsedBlock,
  ParsedMarkdown,
  SourcePosition,
  TableBlock,
  ThematicBreakBlock,
} from '@/types/workspace'

const processor = unified().use(remarkParse).use(remarkGfm)

function extractPosition(node: Node): SourcePosition | null {
  const pos = node.position
  if (!pos || pos.start.offset === undefined || pos.end.offset === undefined) {
    return null
  }
  return {
    startLine: pos.start.line,
    startColumn: pos.start.column,
    startOffset: pos.start.offset,
    endLine: pos.end.line,
    endColumn: pos.end.column,
    endOffset: pos.end.offset,
  }
}

function mapPhrasingContent(nodes: PhrasingContent[]): InlineNode[] {
  const out: InlineNode[] = []

  for (const node of nodes) {
    switch (node.type) {
      case 'text':
        out.push({ type: 'text', value: node.value })
        break
      case 'strong':
        out.push({ type: 'strong', children: mapPhrasingContent(node.children) })
        break
      case 'emphasis':
        out.push({ type: 'emphasis', children: mapPhrasingContent(node.children) })
        break
      case 'delete':
        out.push({ type: 'delete', children: mapPhrasingContent(node.children) })
        break
      case 'inlineCode':
        out.push({ type: 'inlineCode', value: node.value })
        break
      case 'link':
        out.push({
          type: 'link',
          url: node.url,
          children: mapPhrasingContent(node.children),
        })
        break
      case 'image':
        out.push({
          type: 'image',
          url: node.url,
          alt: node.alt ?? '',
        })
        break
      case 'break':
        out.push({ type: 'break' })
        break
      default: {
        const fallback = mdastToString(node)
        if (fallback) out.push({ type: 'text', value: fallback })
      }
    }
  }

  return out
}

function mapList(list: List): ListBlock {
  const items: ListItemNode[] = list.children.map((item: ListItem) => {
    const inlineParts: InlineNode[] = []
    const nestedLists: ListBlock[] = []

    for (const child of item.children) {
      if (child.type === 'paragraph') {
        if (inlineParts.length > 0) {
          inlineParts.push({ type: 'break' })
        }
        inlineParts.push(...mapPhrasingContent(child.children))
      } else if (child.type === 'list') {
        nestedLists.push(mapList(child))
      } else {
        const text = mdastToString(child)
        if (text) {
          inlineParts.push({ type: 'text', value: text })
        }
      }
    }

    return {
      checked: typeof item.checked === 'boolean' ? item.checked : null,
      children: inlineParts,
      nestedLists,
    }
  })

  return {
    type: 'list',
    ordered: Boolean(list.ordered),
    start: list.start ?? 1,
    items,
    position: extractPosition(list),
  }
}

function mapBlockquote(node: Blockquote): BlockquoteBlock {
  const paragraphs: InlineNode[][] = []
  for (const child of node.children) {
    if (child.type === 'paragraph') {
      paragraphs.push(mapPhrasingContent(child.children))
    } else {
      const text = mdastToString(child)
      if (text) paragraphs.push([{ type: 'text', value: text }])
    }
  }
  return {
    type: 'blockquote',
    text: mdastToString(node).trim(),
    paragraphs,
    position: extractPosition(node),
  }
}

function mapTable(node: Table): TableBlock {
  const [headerRow, ...bodyRows] = node.children
  const headers: InlineNode[][] = headerRow
    ? headerRow.children.map((cell) => mapPhrasingContent(cell.children))
    : []
  const rows: InlineNode[][][] = bodyRows.map((row) =>
    row.children.map((cell) => mapPhrasingContent(cell.children)),
  )

  return {
    type: 'table',
    headers,
    rows,
    position: extractPosition(node),
  }
}

function mapRootNode(node: RootContent, headings: OutlineHeading[], blockIndex: number): ParsedBlock | null {
  switch (node.type) {
    case 'heading': {
      const h = node as Heading
      const id = `sec-${headings.length}`
      const text = mdastToString(h).trim()
      const level = Math.min(6, Math.max(1, h.depth)) as 1 | 2 | 3 | 4 | 5 | 6
      headings.push({ id, level, text, blockIndex })
      const block: HeadingBlock = {
        type: 'heading',
        level,
        id,
        text,
        children: mapPhrasingContent(h.children),
        position: extractPosition(h),
      }
      return block
    }
    case 'paragraph': {
      const p = node as Paragraph
      const block: ParagraphBlock = {
        type: 'paragraph',
        text: mdastToString(p).trim(),
        children: mapPhrasingContent(p.children),
        position: extractPosition(p),
      }
      return block
    }
    case 'code': {
      const c = node as Code
      const block: CodeBlock = {
        type: 'code',
        lang: c.lang?.trim() || 'code',
        text: c.value,
        position: extractPosition(c),
      }
      return block
    }
    case 'list':
      return mapList(node as List)
    case 'blockquote':
      return mapBlockquote(node as Blockquote)
    case 'table':
      return mapTable(node as Table)
    case 'thematicBreak': {
      const block: ThematicBreakBlock = {
        type: 'thematicBreak',
        position: extractPosition(node as ThematicBreak),
      }
      return block
    }
    default:
      return null
  }
}

export function parseMarkdownAst(mdText: string): ParsedMarkdown {
  const tree = processor.parse(mdText) as Root
  const blocks: ParsedBlock[] = []
  const headings: OutlineHeading[] = []

  for (const child of tree.children) {
    const mapped = mapRootNode(child, headings, blocks.length)
    if (mapped) {
      blocks.push(mapped)
    }
  }

  const trimmed = mdText.trim()
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0
  const lineCount = mdText.split('\n').length

  return {
    blocks,
    headings,
    wordCount,
    lineCount,
  }
}

export function flattenInlineText(nodes: InlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
        case 'inlineCode':
          return node.value
        case 'image':
          return node.alt
        case 'break':
          return ' '
        case 'strong':
        case 'emphasis':
        case 'delete':
        case 'link':
          return flattenInlineText(node.children)
      }
    })
    .join('')
}
