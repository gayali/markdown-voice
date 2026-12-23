export type SampleKey = 'guide' | 'research' | 'prompt'

export type ViewMode = 'editor' | 'split' | 'preview'

export type InspectorTab = 'engine' | 'rules'

export type EngineType = 'native' | 'piper'

export type ReadingFontSize = 'sm' | 'md' | 'lg'

export type ReadingWidth = 'narrow' | 'medium' | 'wide'

export type CodeBlockRule = 'announce' | 'skip' | 'literal'

export type InlineCodeRule = 'normal' | 'announce'

export interface DocSample {
  key: SampleKey
  title: string
  content: string
}

export interface DocumentRecord {
  id: string
  title: string
  content: string
  sampleKey: SampleKey | null
  saved: boolean
  createdAt: number
  updatedAt: number
}

export interface DocumentProgress {
  docId: string
  blockIndex: number
  segmentIndex: number
  progressPercent: number
  updatedAt: number
}

export interface RecentDocItem {
  id: string
  title: string
  sampleKey: SampleKey | null
  updatedAt: string
  progress: number
  saved: boolean
  barVariant: 'primary' | 'secondary' | 'success'
}

export interface SavedDocItem {
  id: string
  title: string
  sampleKey: SampleKey | null
}

export interface SourcePosition {
  startLine: number
  startColumn: number
  startOffset: number
  endLine: number
  endColumn: number
  endOffset: number
}

export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'emphasis'; children: InlineNode[] }
  | { type: 'delete'; children: InlineNode[] }
  | { type: 'inlineCode'; value: string }
  | { type: 'link'; url: string; children: InlineNode[] }
  | { type: 'image'; url: string; alt: string }
  | { type: 'break' }

export interface ListItemNode {
  checked: boolean | null
  children: InlineNode[]
  nestedLists: ListBlock[]
}

export interface HeadingBlock {
  type: 'heading'
  level: 1 | 2 | 3 | 4 | 5 | 6
  id: string
  text: string
  children: InlineNode[]
  position: SourcePosition | null
}

export interface ParagraphBlock {
  type: 'paragraph'
  text: string
  children: InlineNode[]
  position: SourcePosition | null
}

export interface CodeBlock {
  type: 'code'
  lang: string
  text: string
  position: SourcePosition | null
}

export interface ListBlock {
  type: 'list'
  ordered: boolean
  start: number
  items: ListItemNode[]
  position: SourcePosition | null
}

export interface BlockquoteBlock {
  type: 'blockquote'
  text: string
  paragraphs: InlineNode[][]
  position: SourcePosition | null
}

export interface TableBlock {
  type: 'table'
  headers: InlineNode[][]
  rows: InlineNode[][][]
  position: SourcePosition | null
}

export interface ThematicBreakBlock {
  type: 'thematicBreak'
  position: SourcePosition | null
}

export type ParsedBlock =
  | HeadingBlock
  | ParagraphBlock
  | CodeBlock
  | ListBlock
  | BlockquoteBlock
  | TableBlock
  | ThematicBreakBlock

export interface OutlineHeading {
  id: string
  level: 1 | 2 | 3 | 4 | 5 | 6
  text: string
  blockIndex: number
}

export interface ParsedMarkdown {
  blocks: ParsedBlock[]
  headings: OutlineHeading[]
  wordCount: number
  lineCount: number
}

export interface SpeechSegment {
  id: string
  index: number
  blockIndex: number
  blockType: ParsedBlock['type']
  headingId: string | null
  sectionTitle: string
  rawText: string
  spokenText: string
  pauseAfterMs: number
  estimatedDurationSec: number
  position: SourcePosition | null
  skipped: boolean
}

export interface HighlightLine {
  kind: 'heading' | 'fence' | 'blockquote' | 'list' | 'hr' | 'plain'
  text: string
}

export interface NarrationRules {
  codeBlocks: CodeBlockRule
  inlineCode: InlineCodeRule
  pauseAfterHeadings: boolean
  pauseAtBullets: boolean
  readLinkUrls: boolean
  readImageAlt: boolean
  readTablesNaturally: boolean
}

export interface PronunciationEntry {
  term: string
  spokenAs: string
}

export interface WorkspacePreferences {
  viewMode: ViewMode
  isDark: boolean
  sidebarOpen: boolean
  readingFontSize: ReadingFontSize
  readingWidth: ReadingWidth
  engine: EngineType
  nativeVoice: string
  nativeLang: string
  piperVoice: string
  speed: number
  volume: number
  isMuted: boolean
  narrationRules: NarrationRules
  pronunciationList: PronunciationEntry[]
}
