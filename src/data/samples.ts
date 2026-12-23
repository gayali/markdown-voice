import type { DocSample, SampleKey } from '@/types/workspace'

export const SAMPLES: Record<SampleKey, DocSample> = {
  guide: {
    key: 'guide',
    title: 'markdown-voice-guide.md',
    content: `# Markdown Voice

Turn technical Markdown into natural speech right inside your browser. Paste a document, upload a \`.md\` file, or drag and drop one into the workspace, then press **Play** to listen.

> Everything stays in memory while you work — no backend server, no account, and no document uploads.

![Markdown Voice waveform illustration](/waveform-preview.svg)

## Text Formatting & Links

This preview supports **bold emphasis**, *italic notes*, ***combined styles***, ~~deprecated text~~, and \`inline code\`. You can also click [Markdown Guide](https://www.markdownguide.org/) to review standard syntax without interrupting playback.

Technical terms like API, JWT, WASM, \`user_id\`, and \`claimNextJob\` are automatically normalized for clearer pronunciation. Custom terms such as ONNX and kubectl can be edited anytime in the **Rules** tab.

## Key Features

### Workspace & Navigation

- Switch between **Editor**, **Split**, and **Preview** views from the top bar
  - Use the editor to write or edit Markdown live
  - Click any block in Preview to jump playback straight there
- Toggle **Focus Mode** to hide side panels and adjust font size or reading width
- Press \`?\` to view keyboard shortcuts:
  - \`Space\` to play or pause
  - \`J\` and \`K\` to move between blocks

### Quick Start Checklist

1. Choose **AI Voice** or **Browser Speech** in the **Engine** tab.
2. Pick your preferred voice and playback speed from the bottom player.
3. Tune **Rules** for code blocks, pauses, links, images, and tables.

### Try It Out

- [x] Load this sample guide and inspect every Markdown format
- [x] Toggle Dark or Light theme from the header
- [ ] Switch to **Split** view and edit a sentence while listening
- [ ] Add a custom term in the **Pronunciation** dictionary

## Speech Engines

| Engine | Best For | Offline Ready | Setup |
| --- | --- | --- | --- |
| AI Voice | Natural neural narration | Yes, once cached | Auto-loads on page load |
| Browser Speech | Instant system voices | Depends on OS | Zero download |

## Code Block Example

Under **Rules**, code blocks can be read literally, announced by language, or skipped completely.

\`\`\`typescript
interface SpeechOptions {
  engine: 'ai' | 'browser'
  speed: number
  readCodeBlocks: boolean
}

export function describeSetup(opts: SpeechOptions): string {
  return \`Speaking via \${opts.engine} at \${opts.speed}x speed\`
}
\`\`\`

---

#### Ready to Listen

Clear this document or upload your own \`.md\` file to hear your notes, RFCs, prompts, and technical guides read aloud.`,
  },
  research: {
    key: 'research',
    title: 'rag-reranker-eval.md',
    content: `# Hybrid Retrieval & Cross-Encoder Reranking

## Introduction
Dense vector search alone struggles on exact symbol names, error codes, and CLI flags. Combining BM25 lexical scoring with a local cross-encoder reranker improves top-5 recall by 24%.

## Benchmark Methodology
We evaluated 1,200 developer queries across internal RFCs and API reference docs, measuring MRR@10 and p95 end-to-end latency.

## Key Findings
Reciprocal Rank Fusion (RRF) provides a strong baseline, while reranking the top 25 candidates on CPU takes 38ms with INT8 quantization.

## Conclusion
Deploy hybrid retrieval with INT8 cross-encoder reranking as the default pipeline for technical documentation search.`,
  },
  prompt: {
    key: 'prompt',
    title: 'code-review-prompt.md',
    content: `# Principal Systems Engineer — Code Review Prompt

## Role & Objective
You are a principal systems engineer reviewing a pull request for correctness, concurrency safety, and API ergonomics.

## Review Checklist
Check for unbounded memory growth, missing error propagation, race conditions on shared state, and unnecessary allocations in hot paths.

## Output Format
Group findings by severity: Critical, Warning, and Suggestion. Reference exact line numbers and propose minimal diffs.`,
  },
}
