export const MAX_MARKDOWN_BYTES = 5 * 1024 * 1024 // 5 MB
export const WARN_MARKDOWN_BYTES = 1 * 1024 * 1024 // 1 MB

export const MAX_DICT_BYTES = 256 * 1024 // 256 KB
export const MAX_DICT_ENTRIES = 500
export const MAX_DICT_TERM_LENGTH = 100

const SAFE_LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])
const SAFE_IMAGE_PROTOCOLS = new Set(['http:', 'https:'])

function isRelativeUrl(url: string): boolean {
  return (
    url.startsWith('/') ||
    url.startsWith('./') ||
    url.startsWith('../') ||
    url.startsWith('#') ||
    (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url) && !url.startsWith('//'))
  )
}

/**
 * Returns a safe href string or null if the protocol is disallowed
 * (blocks javascript:, vbscript:, data:, etc.).
 */
export function sanitizeLinkUrl(rawUrl: string): string | null {
  const url = rawUrl.trim()
  if (!url) return null
  if (isRelativeUrl(url)) return url

  try {
    const parsed = new URL(url)
    return SAFE_LINK_PROTOCOLS.has(parsed.protocol) ? url : null
  } catch {
    return null
  }
}

/**
 * Returns a safe image src string or null if the protocol is disallowed.
 */
export function sanitizeImageUrl(rawUrl: string): string | null {
  const url = rawUrl.trim()
  if (!url) return null
  if (isRelativeUrl(url)) return url

  try {
    const parsed = new URL(url)
    return SAFE_IMAGE_PROTOCOLS.has(parsed.protocol) ? url : null
  } catch {
    return null
  }
}

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).byteLength
}

export function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
