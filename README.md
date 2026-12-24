# Markdown Voice

### In-Memory Markdown Speech

Live demo: [mvoice.gauravgayali.com](https://mvoice.gauravgayali.com) · VS Code Extension: [Markdown Voice on Marketplace](https://marketplace.visualstudio.com/items?itemName=gayal
i.markdown-voice)

Turn technical Markdown into natural speech directly inside your browser — no backend server, no account, and no document uploads.

Paste a document, upload or drag-and-drop a `.md` file, pick a voice, and press **Play**. Your Markdown documents live purely in memory while you work.

---

## VS Code Extension

Read Markdown files and selections aloud directly from the VS Code sidebar with live edit sync and active-line highlighting.

![Markdown Voice VS Code Extension](public/mvoice_demo.gif)

Install from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=gayali.markdown-voice).

---

## Features

- **Two Speech Engines**
  - **AI Voice _(default)_** — Local neural TTS powered by [Piper](https://github.com/Mintplex-Labs/piper-tts-web) and ONNX Runtime Web (`onnxruntime-web@1.18.0`), running inside a Web Worker so synthesis never blocks the UI. Voice models are cached in browser OPFS with integrity checks and prefetched asynchronously on page load.
    - `Amy (US, Female)` _(default)_
    - `Lessac (US)`
    - `Alan (UK, Male)`
    - `Ryan (US, Male)`
  - **Browser Speech** — Uses the browser's built-in Web Speech API with dynamic voice/language discovery and sentence-level chunking for instant playback without model downloads.
- **Full GFM Markdown Support** — AST-based parsing (`unified`, `remark-parse`, `remark-gfm`) with safe Vue template rendering for headings (`H1`–`H6`), paragraphs, **bold**, _italic_, ~~strikethrough~~, inline code, fenced code blocks, links, images with alt text, nested/ordered/unordered/task lists, blockquotes, tables, and horizontal rules.
- **Narration Rules & Pronunciation Dictionary**
  - Code blocks: **Read literally** _(default)_, **Announce language**, or **Skip**.
  - Inline code: **Normal** or **Announce**.
  - Toggles for pauses after headings, pauses on bullets, reading link URLs, image alt text, and tables.
  - Deterministic normalization for technical text (e.g., `API`, `JWT`, `WASM`, `user_id`, `claimNextJob`).
  - Custom **Pronunciation** dictionary with live preview, add/remove, and JSON import/export (pre-seeded with `ONNX` and `kubectl`).
- **Focused Developer Workspace**
  - **Editor**, **Split**, and **Preview** modes with a pinned header, sidebars, and bottom player — only the active content pane scrolls.
  - **Focus Mode** hides side panels and adds font size (`A-` / `A` / `A+`) and width (`Narrow` / `Optimal` / `Wide`) controls.
  - Light and Dark theme toggle (dark by default).
  - Click any rendered block to jump playback there; double-click the document title to rename it.
  - Comes with a self-documenting sample (`markdown-voice-guide.md`) demonstrating every supported Markdown format.
- **Unified Playback Engine**
  - Explicit state machine (`IDLE`, `LOADING`, `PLAYING`, `PAUSED`, `COMPLETED`, `ERROR`, `CANCELLED`).
  - Lookahead prefetching (up to 2 upcoming segments), bounded audio cache, retries with backoff, ±10s seeking, speed (`0.75x`–`2x`), volume, and mute controls.

---

## Keyboard Shortcuts

| Action                        | Key       |
| ----------------------------- | --------- |
| Play / Pause                  | `Space`   |
| Next / Previous Block         | `J` / `K` |
| Forward 10s / Next            | `L`       |
| Mute / Unmute                 | `M`       |
| Toggle Focus Mode             | `R`       |
| Toggle Sidebar                | `[`       |
| Show Shortcuts Modal          | `?`       |
| Close Modal / Exit Focus Mode | `Esc`     |

---

## Tech Stack

- **Vue 3** (`<script setup>`, Composition API) + **TypeScript**
- **Pinia** for state management
- **Vite 8** + **Tailwind CSS v4** (`@tailwindcss/vite`, `@tailwindcss/forms`)
- **Lucide Icons** (`lucide-vue-next`)
- **Markdown AST:** `unified`, `remark-parse`, `remark-gfm`, `mdast-util-to-string`
- **Local Neural TTS:** `@mintplex-labs/piper-tts-web` + `onnxruntime-web@1.18.0` (Web Worker + OPFS cache)
- **Testing & Quality:** Vitest, `@vue/test-utils`, `vue-tsc`, ESLint, Oxlint, Prettier

---

## Getting Started

### Prerequisites

- **Node.js** `^22.18.0 || >=24.12.0`
- A modern Chromium-based browser (Chrome, Edge, Brave) or Firefox with WebAssembly and OPFS support.

### Install & Run

```sh
npm install
npm run dev
```

### Available Scripts

| Command              | Description                                             |
| -------------------- | ------------------------------------------------------- |
| `npm run dev`        | Start Vite dev server with hot reload                   |
| `npm run build`      | Run `type-check` and `build-only` in parallel           |
| `npm run build-only` | Build production bundle into `dist/`                    |
| `npm run preview`    | Preview the production build locally                    |
| `npm run type-check` | Type-check with `vue-tsc --build`                       |
| `npm run test:unit`  | Run Vitest unit tests (`npx vitest run` for single run) |
| `npm run lint`       | Run Oxlint and ESLint with auto-fix                     |
| `npm run format`     | Format `src/` with Prettier                             |

---

## Project Structure

```text
src/
├── assets/                  # Tailwind v4 theme tokens & base styles
├── components/
│   ├── inspector/           # EnginePanel & RulesPanel (right sidebar)
│   ├── AudioPlayer.vue      # Fixed bottom player, seeker & transport controls
│   ├── EmptyState.vue       # Paste / upload / sample starter screen
│   ├── InlineNodes.vue      # Safe recursive inline AST renderer
│   ├── LeftSidebar.vue      # Document list, shortcuts & GitHub link
│   ├── ListBlockView.vue    # Nested, ordered, unordered & task list renderer
│   ├── MarkdownEditorPane.vue
│   ├── MarkdownPreviewPane.vue
│   ├── ReadingModeBar.vue   # Focus Mode toolbar
│   ├── RightInspector.vue
│   ├── ShortcutsModal.vue
│   ├── ToastContainer.vue
│   └── WorkspaceHeader.vue
├── composables/
│   ├── useFileImport.ts
│   └── useKeyboardShortcuts.ts
├── data/
│   └── samples.ts           # Built-in sample documents
├── services/
│   ├── markdown/            # AST parser, normalizer, pronunciation, speech transform
│   └── tts/                 # Provider interface, Native & Piper adapters, worker, playback engine
├── stores/                  # Pinia stores (document, workspace, player, notifications)
├── types/                   # Shared TypeScript definitions
└── utils/                   # Markdown editor highlight helper & parser wrapper
```

---

## Browser & Deployment Notes

- **Privacy & Storage:** Documents and settings remain in memory during the session — nothing is uploaded to an application server or saved to `localStorage`/IndexedDB. Only downloaded AI voice model weights (`.onnx` and `.onnx.json`) are cached in browser OPFS so they are not re-downloaded on subsequent visits.
- **Cross-Origin Isolation (`COOP` / `COEP`):** `vite.config.ts` sets `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless` for dev and preview servers so multi-threaded WASM (`SharedArrayBuffer`) works while keeping external fonts accessible. For production hosting, configure the same headers on your static host if you want multi-threaded WASM; otherwise ONNX Runtime falls back to single-threaded WASM.
- **Model Assets & ONNX Version:** `onnxruntime-web` is pinned to **`1.18.0`** to match `@mintplex-labs/piper-tts-web@1.0.5`'s runtime loader. Model weights are fetched on demand from HuggingFace (`diffusionstudio/piper-voices`) and validated in OPFS before initialization.
- **Build Warnings:** Vite externalizes Node built-ins (`path`, `crypto`, `fs`) referenced by the Emscripten glue code inside `@mintplex-labs/piper-tts-web`; this is expected for browser builds.

---

## Licensing Notice

- `@mintplex-labs/piper-tts-web` and `onnxruntime-web` are published under the **MIT** license.
- The browser phonemizer compiles **`espeak-ng`** to WebAssembly, which carries **GPLv3** obligations.
- Individual Piper voice datasets carry their own model card terms (see the respective model folders on HuggingFace `rhasspy/piper-voices`).
