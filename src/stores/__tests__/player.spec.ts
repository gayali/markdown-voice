import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useDocumentStore } from '../document'
import { usePlayerStore } from '../player'

describe('usePlayerStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('clamps block navigation within document bounds', () => {
    const doc = useDocumentStore()
    const player = usePlayerStore()

    player.stop()
    expect(player.isPlaying).toBe(false)
    expect(player.activeBlockIndex).toBe(0)

    player.prevPara()
    expect(player.activeBlockIndex).toBe(0)

    player.jumpToBlock(999)
    expect(player.activeBlockIndex).toBe(doc.parsed.blocks.length - 1)
  })

  it('switches between native and piper engines', () => {
    const player = usePlayerStore()
    expect(player.engine).toBe('piper')
    expect(player.engineSidebarLabel).toBe('AI Voice')
    expect(player.piperVoice).toBe('en_US-amy-medium')
    expect(player.engineBadgeText).toBe('Amy (US, Female)')

    player.setEngine('native')
    expect(player.engine).toBe('native')
    expect(player.engineSidebarLabel).toBe('Browser Speech')
  })

  it('adds, updates, and removes pronunciation entries', () => {
    const player = usePlayerStore()
    const initialCount = player.pronunciationList.length

    expect(player.addPronunciation('   ', 'blank')).toBe(false)
    expect(player.pronunciationList).toHaveLength(initialCount)

    expect(player.addPronunciation('gRPC', 'gee-ar-pee-see')).toBe(true)
    expect(player.pronunciationList).toHaveLength(initialCount + 1)

    const idx = player.pronunciationList.length - 1
    expect(player.updatePronunciation(idx, 'gRPC', 'G R P C')).toBe(true)
    expect(player.pronunciationList[idx]?.spokenAs).toBe('G R P C')

    player.removePronunciation(idx)
    expect(player.pronunciationList).toHaveLength(initialCount)
  })
})
