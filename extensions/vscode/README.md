# Markdown Voice

Read Markdown files and selections aloud directly from the **VS Code sidebar** — using instant **Native** system speech or local **AI Voice** (Piper neural TTS running via WebAssembly, no backend required).

Live web app: [mvoice.gauravgayali.com](https://mvoice.gauravgayali.com) · Source: [github.com/gayali/markdown-voice](https://github.com/gayali/markdown-voice)

---

## Preview

![Markdown Voice in VS Code](https://raw.githubusercontent.com/gayali/markdown-voice/main/extensions/vscode/resources/preview.gif)

---

## Features

- **Activity Bar Sidebar Panel** — Click the waveform icon on the left Activity Bar to open compact playback controls, voice selection, and narration rules.
- **One-Click Speaker Button** — Open any `.md` file and click the speaker icon in the top-right editor bar to start reading.
- **Read Selection** — Highlight any text → right-click → **Markdown Voice: Read Selection**.
- **Live Sync & Highlighting** — Automatically tracks edits in the open Markdown (or untitled) file and highlights the currently spoken block inside your editor.
- **Two Speech Engines**
  - **NATIVE _(default)_** — Zero-download browser/system Web Speech API (prefers an English female voice when available).
  - **AI Voice** — Local Piper neural voices (`Amy (US, Female)`, `Lessac (US)`, `Alan (UK, Male)`, `Ryan (US, Male)`) downloaded on demand and cached in browser storage.
- **Configurable Narration Rules**
  - Code blocks: **Read literally**, **Announce language**, or **Skip**.
  - Inline code: **Normal** or **Announce**.
  - Toggles for pauses after headings, pauses on bullets, link URLs, image alt text, and tables.
  - Custom **Pronunciation** dictionary with JSON import/export.
- **Persistent Playback** — Audio keeps playing even when you switch to Explorer, Search, or another editor tab (`retainContextWhenHidden`).

---

## Usage

1. Open any `.md` file (or a new untitled file).
2. Click the **Markdown Voice** waveform icon in the left Activity Bar — or click the speaker icon in the editor title bar.
3. Choose **NATIVE** or **AI Voice** under **VOICE**, tune **RULES** if desired, and press **Play**.

---

## Commands

| Command                             | Description                                  |
| ----------------------------------- | -------------------------------------------- |
| `Markdown Voice: Read Current File` | Focus the sidebar and load the active file   |
| `Markdown Voice: Read Selection`    | Focus the sidebar and read the selected text |

---

## Privacy & Licensing

- Your Markdown files are processed **locally** in memory — nothing is uploaded to any server.
- AI voice models are fetched on demand from HuggingFace (`diffusionstudio/piper-voices`) and cached locally.
- Code is licensed under **MIT**; the bundled `espeak-ng` WebAssembly phonemizer carries **GPLv3** obligations. See `LICENSE` for details.
