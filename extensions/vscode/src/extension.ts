import * as vscode from 'vscode'
import * as path from 'node:path'
import { buildWebviewHtml } from './webviewHtml'

const activeBlockDecoration = vscode.window.createTextEditorDecorationType({
  isWholeLine: true,
  backgroundColor: new vscode.ThemeColor('editor.rangeHighlightBackground'),
  borderWidth: '0 0 0 2px',
  borderStyle: 'solid',
  borderColor: new vscode.ThemeColor('editorCursor.foreground'),
})

class MarkdownVoiceSidebarProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'markdownVoice.sidebar'
  private view?: vscode.WebviewView
  private trackedEditor?: vscode.TextEditor
  private pendingDoc?: { title: string; content: string }

  constructor(private readonly context: vscode.ExtensionContext) {}

  resolveWebviewView(webviewView: vscode.WebviewView) {
    this.view = webviewView
    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.context.extensionUri, this.context.globalStorageUri],
    }

    const wasmUri = webviewView.webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, 'media', 'wasm'),
    )
    const wasmBaseUrl = `${wasmUri.toString().replace(/\/?$/, '/')}`
    webviewView.webview.html = buildWebviewHtml(
      webviewView.webview,
      this.context.extensionUri,
      wasmBaseUrl,
    )

    webviewView.webview.onDidReceiveMessage(
      (msg: { type?: string; startLine?: number; endLine?: number }) => {
        if (msg.type === 'READY') {
          if (this.pendingDoc) {
            this.postDocument(this.pendingDoc.title, this.pendingDoc.content)
            this.pendingDoc = undefined
          } else {
            this.syncFromEditor(vscode.window.activeTextEditor)
          }
          return
        }

        if (msg.type === 'ACTIVE_BLOCK_CHANGED' && this.trackedEditor) {
          if (typeof msg.startLine === 'number' && typeof msg.endLine === 'number') {
            const start = Math.max(0, msg.startLine - 1)
            const end = Math.max(start, msg.endLine - 1)
            const lastLine = Math.min(end, Math.max(0, this.trackedEditor.document.lineCount - 1))
            const range = new vscode.Range(
              new vscode.Position(start, 0),
              this.trackedEditor.document.lineAt(lastLine).range.end,
            )
            this.trackedEditor.setDecorations(activeBlockDecoration, [range])
            this.trackedEditor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport)
          }
        }
      },
      undefined,
      this.context.subscriptions,
    )

    webviewView.onDidDispose(() => {
      this.clearDecoration()
      this.view = undefined
    })
  }

  public clearDecoration() {
    if (this.trackedEditor) {
      this.trackedEditor.setDecorations(activeBlockDecoration, [])
    }
  }

  public getTrackedEditor(): vscode.TextEditor | undefined {
    return this.trackedEditor
  }

  public postDocument(title: string, content: string) {
    if (!this.view) {
      this.pendingDoc = { title, content }
      return
    }
    void this.view.webview.postMessage({
      type: 'LOAD_DOCUMENT',
      title,
      content,
    })
  }

  public syncFromEditor(editor: vscode.TextEditor | undefined) {
    if (!editor) return
    this.trackedEditor = editor
    this.postDocument(path.basename(editor.document.fileName), editor.document.getText())
  }
}

export function activate(context: vscode.ExtensionContext) {
  const provider = new MarkdownVoiceSidebarProvider(context)
  let syncTimer: ReturnType<typeof setTimeout> | undefined

  const viewReg = vscode.window.registerWebviewViewProvider(
    MarkdownVoiceSidebarProvider.viewType,
    provider,
    {
      webviewOptions: {
        retainContextWhenHidden: true,
      },
    },
  )

  const openCmd = vscode.commands.registerCommand('markdownVoice.open', async () => {
    const editor = vscode.window.activeTextEditor
    await vscode.commands.executeCommand('markdownVoice.sidebar.focus')
    if (editor) {
      provider.syncFromEditor(editor)
    } else {
      void vscode.window.showInformationMessage('Open a Markdown file to read it with Markdown Voice.')
    }
  })

  const selectionCmd = vscode.commands.registerCommand('markdownVoice.readSelection', async () => {
    const editor = vscode.window.activeTextEditor
    if (!editor || editor.selection.isEmpty) {
      void vscode.window.showInformationMessage('Select text first to read it with Markdown Voice.')
      return
    }
    const selectedText = editor.document.getText(editor.selection)
    await vscode.commands.executeCommand('markdownVoice.sidebar.focus')
    provider.postDocument(`${path.basename(editor.document.fileName)} (Selection)`, selectedText)
  })

  const activeEditorSub = vscode.window.onDidChangeActiveTextEditor((editor) => {
    if (!editor) return
    if (editor.document.languageId !== 'markdown' && !editor.document.isUntitled) return
    provider.syncFromEditor(editor)
  })

  const changeSub = vscode.workspace.onDidChangeTextDocument((event) => {
    const tracked = provider.getTrackedEditor()
    if (!tracked || event.document !== tracked.document) return
    if (syncTimer) clearTimeout(syncTimer)
    syncTimer = setTimeout(() => {
      provider.syncFromEditor(tracked)
    }, 300)
  })

  context.subscriptions.push(
    viewReg,
    openCmd,
    selectionCmd,
    activeEditorSub,
    changeSub,
    activeBlockDecoration,
  )
}

export function deactivate() {
  activeBlockDecoration.dispose()
}
