/**
 * Extracts selected text, a GitHub README body, or the main readable article text
 * from the active tab and returns it as Markdown-friendly plain text.
 */
export function extractPageContent(): { title: string; content: string } {
  const selection = window.getSelection()?.toString().trim()
  const title = document.title?.trim() || 'page.md'

  if (selection) {
    return { title: `${title} (Selection).md`, content: selection }
  }

  const candidates = [
    document.querySelector('article.markdown-body'),
    document.querySelector('[data-testid="readme"]'),
    document.querySelector('article'),
    document.querySelector('main'),
    document.body,
  ]

  const target = candidates.find((el) => el && el.textContent && el.textContent.trim().length > 0)
  const content = (target?.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim()

  return { title: `${title}.md`, content }
}
