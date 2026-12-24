import * as vscode from 'vscode'
import * as fs from 'node:fs'
import * as path from 'node:path'
import * as crypto from 'node:crypto'

export function buildWebviewHtml(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
  wasmBaseUrl: string,
): string {
  const mediaRoot = path.join(extensionUri.fsPath, 'media')
  const indexPath = path.join(mediaRoot, 'index.html')
  const nonce = crypto.randomBytes(16).toString('base64')

  const csp = [
    "default-src 'none'",
    `style-src ${webview.cspSource} 'unsafe-inline'`,
    `script-src 'nonce-${nonce}' 'wasm-unsafe-eval' ${webview.cspSource}`,
    `worker-src 'self' blob: ${webview.cspSource}`,
    'media-src blob: data:',
    `img-src ${webview.cspSource} data: https:`,
    `connect-src blob: https://huggingface.co https://*.huggingface.co https://*.hf.co https://*.xethub.hf.co ${webview.cspSource}`,
    `font-src ${webview.cspSource} data:`,
  ].join('; ')

  let html = fs.readFileSync(indexPath, 'utf8')

  // Rewrite relative asset URLs (./assets/..., ./favicon.ico) to webview URIs
  html = html.replace(/(src|href)="\.?\/?([^"]+)"/g, (match: string, attr: string, relPath: string) => {
    if (
      relPath.startsWith('http://') ||
      relPath.startsWith('https://') ||
      relPath.startsWith('data:') ||
      relPath.startsWith('#')
    ) {
      return match
    }
    const resourceUri = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', relPath))
    return `${attr}="${resourceUri.toString()}"`
  })

  // Inject nonce on script tags
  html = html.replace(/<script\b/g, `<script nonce="${nonce}"`)

  const configScript = `<script nonce="${nonce}">window.__MARKDOWN_VOICE_CONFIG__=${JSON.stringify({
    wasmBaseUrl,
    numThreads: 1,
  })};</script>`

  return html.replace(
    '</head>',
    `<meta http-equiv="Content-Security-Policy" content="${csp}" />\n${configScript}\n</head>`,
  )
}
