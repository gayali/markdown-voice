<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useDocumentStore } from '@/stores/document'
import { usePlayerStore } from '@/stores/player'
import { useWorkspaceStore } from '@/stores/workspace'
import InlineNodes from './InlineNodes.vue'
import ListBlockView from './ListBlockView.vue'

const documentStore = useDocumentStore()
const workspaceStore = useWorkspaceStore()
const playerStore = usePlayerStore()

const scrollContainer = ref<HTMLElement | null>(null)
const userScrolling = ref(false)
let userScrollTimer: ReturnType<typeof setTimeout> | null = null

const articleWidthClass = computed(() => {
  if (!workspaceStore.readingMode) return 'max-w-prose'
  if (workspaceStore.readingWidth === 'narrow') return 'max-w-xl'
  if (workspaceStore.readingWidth === 'wide') return 'max-w-4xl'
  return 'max-w-prose'
})

const paragraphSizeClass = computed(() => {
  if (!workspaceStore.readingMode) return 'text-body-lg'
  if (workspaceStore.readingFontSize === 'sm') return 'text-body-md'
  if (workspaceStore.readingFontSize === 'lg') return 'text-[18px] leading-[30px]'
  return 'text-body-lg'
})

function blockWrapperClass(idx: number) {
  return idx === playerStore.activeBlockIndex
    ? 'bg-light-primary/10 dark:bg-dark-primary/10 border-l-2 border-light-primary dark:border-dark-primary pl-gutter-md -ml-gutter-md rounded-r'
    : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low rounded transition-colors duration-state-change'
}

function headingClass(level: 1 | 2 | 3 | 4 | 5 | 6) {
  if (level === 1) return 'font-headline text-headline-lg text-light-on-surface dark:text-dark-on-surface'
  if (level === 2) return 'font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface pt-gutter-sm'
  if (level === 3) return 'font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface'
  return 'font-title text-title-md font-semibold text-light-on-surface dark:text-dark-on-surface'
}

function onUserScroll() {
  userScrolling.value = true
  if (userScrollTimer) clearTimeout(userScrollTimer)
  userScrollTimer = setTimeout(() => {
    userScrolling.value = false
  }, 4000)
}

watch(
  () => playerStore.activeBlockIndex,
  async (idx) => {
    if (!playerStore.isPlaying || userScrolling.value) return
    await nextTick()
    const el = scrollContainer.value?.querySelector(`[data-block-idx="${idx}"]`)
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  },
)
</script>

<template>
  <section class="flex flex-col bg-light-surface dark:bg-dark-surface min-h-0 overflow-hidden">
    <div
      v-show="!workspaceStore.readingMode"
      class="h-10 px-gutter-xl border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between bg-light-surface-container-low dark:bg-dark-surface-container-low shrink-0"
    >
      <div class="flex items-center gap-gutter-md">
        <span
          class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider"
        >
          Preview
        </span>
      </div>
      <div class="flex items-center gap-gutter-md">
        <span class="font-mono text-mono-sm text-light-primary dark:text-dark-primary tabular-nums">
          {{ playerStore.isPlaying ? 'Speaking' : 'Selected' }} ¶ {{ playerStore.activeBlockIndex + 1 }}
        </span>
      </div>
    </div>

    <div
      ref="scrollContainer"
      class="flex-1 min-h-0 overflow-y-auto p-gutter-xl"
      @wheel.passive="onUserScroll"
      @touchmove.passive="onUserScroll"
    >
      <article class="mx-auto flex flex-col gap-gutter-lg" :class="articleWidthClass">
        <template v-for="(block, idx) in documentStore.parsed.blocks" :key="idx">
          <!-- Headings -->
          <component
            :is="`h${block.level}`"
            v-if="block.type === 'heading'"
            :id="block.id"
            :data-block-idx="idx"
            class="cursor-pointer"
            :class="[headingClass(block.level), blockWrapperClass(idx)]"
            @click="playerStore.jumpToBlock(idx, true)"
          >
            <InlineNodes :nodes="block.children" />
          </component>

          <!-- Code Blocks -->
          <div
            v-else-if="block.type === 'code'"
            :data-block-idx="idx"
            class="cursor-pointer rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest overflow-hidden"
            :class="
              idx === playerStore.activeBlockIndex
                ? 'ring-2 ring-light-primary dark:ring-dark-primary'
                : ''
            "
            @click="playerStore.jumpToBlock(idx, true)"
          >
            <div
              class="px-gutter-md py-gutter-xs border-b border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between"
            >
              <span
                class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                {{ block.lang }}
              </span>
              <span
                class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant"
              >
                Code block
              </span>
            </div>
            <pre
              class="p-gutter-md font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface overflow-x-auto"
            >{{ block.text }}</pre>
          </div>

          <!-- Lists (Ordered, Unordered, Nested, Task) -->
          <div
            v-else-if="block.type === 'list'"
            :data-block-idx="idx"
            class="cursor-pointer font-body py-gutter-xs"
            :class="[paragraphSizeClass, blockWrapperClass(idx)]"
            @click="playerStore.jumpToBlock(idx, true)"
          >
            <ListBlockView :list="block" />
          </div>

          <!-- Blockquotes -->
          <blockquote
            v-else-if="block.type === 'blockquote'"
            :data-block-idx="idx"
            class="cursor-pointer border-l-2 border-light-outline dark:border-dark-outline pl-gutter-md italic text-light-on-surface-variant dark:text-dark-on-surface-variant flex flex-col gap-gutter-xs py-gutter-xs"
            :class="[paragraphSizeClass, blockWrapperClass(idx)]"
            @click="playerStore.jumpToBlock(idx, true)"
          >
            <p v-for="(para, pIdx) in block.paragraphs" :key="pIdx">
              <InlineNodes :nodes="para" />
            </p>
          </blockquote>

          <!-- Tables -->
          <div
            v-else-if="block.type === 'table'"
            :data-block-idx="idx"
            class="cursor-pointer overflow-x-auto rounded-md border border-light-outline-variant dark:border-dark-outline-variant"
            :class="
              idx === playerStore.activeBlockIndex
                ? 'ring-2 ring-light-primary dark:ring-dark-primary'
                : ''
            "
            @click="playerStore.jumpToBlock(idx, true)"
          >
            <table class="w-full text-left border-collapse font-body text-body-sm">
              <thead
                class="bg-light-surface-container-low dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant"
              >
                <tr>
                  <th
                    v-for="(header, hIdx) in block.headers"
                    :key="hIdx"
                    class="px-gutter-md py-gutter-sm font-title font-semibold text-light-on-surface dark:text-dark-on-surface"
                  >
                    <InlineNodes :nodes="header" />
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(row, rIdx) in block.rows"
                  :key="rIdx"
                  class="border-b last:border-b-0 border-light-outline-variant/60 dark:border-dark-outline-variant/60"
                >
                  <td
                    v-for="(cell, cIdx) in row"
                    :key="cIdx"
                    class="px-gutter-md py-gutter-sm text-light-on-surface dark:text-dark-on-surface"
                  >
                    <InlineNodes :nodes="cell" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Horizontal Rules -->
          <hr
            v-else-if="block.type === 'thematicBreak'"
            :data-block-idx="idx"
            class="border-light-outline-variant dark:border-dark-outline-variant my-gutter-sm"
          />

          <!-- Paragraphs -->
          <p
            v-else
            :data-block-idx="idx"
            class="cursor-pointer font-body text-light-on-surface dark:text-dark-on-surface text-pretty py-gutter-xs"
            :class="[paragraphSizeClass, blockWrapperClass(idx)]"
            @click="playerStore.jumpToBlock(idx, true)"
          >
            <span
              v-if="idx === playerStore.activeBlockIndex && playerStore.isPlaying"
              class="inline-flex items-center gap-1 mr-2 px-1.5 py-0.5 rounded bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container font-label text-label-sm align-middle"
            >
              Speaking
            </span>
            <InlineNodes :nodes="block.children" />
          </p>
        </template>
      </article>
    </div>
  </section>
</template>
