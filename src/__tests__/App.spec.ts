import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import App from '../App.vue'

describe('App', () => {
  it('mounts the Markdown Voice workspace with the default sample document', () => {
    const wrapper = mount(App, {
      global: {
        plugins: [createPinia()],
      },
    })

    expect(wrapper.text()).toContain('markdown-voice-guide.md')
    expect(wrapper.text()).not.toContain('rag-reranker-eval.md')
    expect(wrapper.text()).not.toContain('code-review-prompt.md')
    expect(wrapper.text()).toContain('Turn technical Markdown into natural speech')
    expect(wrapper.text()).toContain('Preview')
    expect(wrapper.text()).toContain('Focus Mode')
    expect(wrapper.text()).toContain('Engine')
    expect(wrapper.text()).toContain('Rules')
    expect(wrapper.text()).toContain('AI Voice')
    expect(wrapper.text()).toContain('Browser Speech')
  })
})
