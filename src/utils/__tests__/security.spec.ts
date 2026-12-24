import { describe, expect, it } from 'vitest'
import { sanitizeImageUrl, sanitizeLinkUrl } from '../security'

describe('security URL sanitizers', () => {
  it('allows safe link protocols and relative URLs', () => {
    expect(sanitizeLinkUrl('https://example.com')).toBe('https://example.com')
    expect(sanitizeLinkUrl('http://example.com/path')).toBe('http://example.com/path')
    expect(sanitizeLinkUrl('mailto:test@example.com')).toBe('mailto:test@example.com')
    expect(sanitizeLinkUrl('#section')).toBe('#section')
    expect(sanitizeLinkUrl('/docs/readme.md')).toBe('/docs/readme.md')
  })

  it('blocks javascript:, vbscript:, and data: link URLs', () => {
    expect(sanitizeLinkUrl('javascript:alert(1)')).toBeNull()
    expect(sanitizeLinkUrl('JAVASCRIPT:alert(1)')).toBeNull()
    expect(sanitizeLinkUrl('vbscript:msgbox(1)')).toBeNull()
    expect(sanitizeLinkUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
  })

  it('allows safe image protocols and blocks dangerous ones', () => {
    expect(sanitizeImageUrl('https://example.com/a.png')).toBe('https://example.com/a.png')
    expect(sanitizeImageUrl('/waveform-preview.svg')).toBe('/waveform-preview.svg')
    expect(sanitizeImageUrl('javascript:alert(1)')).toBeNull()
    expect(sanitizeImageUrl('data:image/svg+xml,<svg/>')).toBeNull()
  })
})
