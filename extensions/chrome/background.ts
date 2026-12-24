const MENU_READ_SELECTION = 'markdown-voice-read-selection'

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {
    // Ignore on older Chromium builds
  })

  chrome.contextMenus.create({
    id: MENU_READ_SELECTION,
    title: 'Read selection with Markdown Voice',
    contexts: ['selection'],
  })
})

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_READ_SELECTION) return
  const selection = info.selectionText?.trim()
  if (!selection || !tab?.id) return

  if (tab.windowId !== undefined) {
    await chrome.sidePanel?.open({ windowId: tab.windowId }).catch(() => {})
  }

  // Slight delay gives a freshly opened side panel time to attach its message listener
  setTimeout(() => {
    chrome.runtime
      .sendMessage({
        type: 'LOAD_DOCUMENT',
        title: tab.title ? `${tab.title}.md` : 'selection.md',
        content: selection,
      })
      .catch(() => {})
  }, 350)
})
