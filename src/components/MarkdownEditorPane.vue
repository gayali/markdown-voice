<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDocumentStore } from '@/stores/document'
import { useFileImport } from '@/composables/useFileImport'
import { tokenizeHighlightLines } from '@/utils/markdownParser'

const documentStore = useDocumentStore()
const { readMarkdownFile } = useFileImport()

const isDragging = ref(false)
const highlightLines = computed(() => tokenizeHighlightLines(documentStore.content))

function onInput(event: Event) {
  documentStore.updateContent((event.target as HTMLTextAreaElement).value)
}

function onDrop(event: DragEvent) {
  isDragging.value = false
  const file = event.dataTransfer?.files?.[0]
  readMarkdownFile(file)
}

function lineClass(kind: string) {
  switch (kind) {
    case 'heading':
      return 'text-light-primary dark:text-dark-primary font-bold'
    case 'fence':
      return 'text-light-tertiary dark:text-dark-tertiary'
    case 'blockquote':
      return 'text-light-secondary dark:text-dark-secondary italic'
    case 'list':
      return 'text-light-on-surface dark:text-dark-on-surface'
    case 'hr':
      return 'text-light-outline dark:text-dark-outline'
    default:
      return ''
  }
}
</script>

<template>
  <section
    class="flex flex-col border-r border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest min-h-0 overflow-hidden"
    :class="isDragging ? 'ring-2 ring-inset ring-light-primary dark:ring-dark-primary' : ''"
    @dragover.prevent="isDragging = true"
    @dragleave.prevent="isDragging = false"
    @drop.prevent="onDrop"
  >
    <div
      class="h-9 px-gutter-lg border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between bg-light-surface-container-low dark:bg-dark-surface-container-low shrink-0"
    >
      <div class="flex items-center gap-gutter-sm">
        <span
          class="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase tracking-wider"
        >
          Markdown Source
        </span>
        <span
          class="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums"
        >
          {{ documentStore.parsed.wordCount }} words · {{ documentStore.parsed.lineCount }} lines
        </span>
      </div>
    </div>

    <div class="flex-1 min-h-0 overflow-y-auto font-mono text-mono-md">
      <div class="flex min-h-full">
        <!-- Line Numbers Gutter -->
        <div
          aria-hidden="true"
          class="py-gutter-lg px-gutter-md text-right select-none text-light-on-surface-variant/60 dark:text-dark-on-surface-variant/50 border-r border-light-outline-variant/50 dark:border-dark-outline-variant/50 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest tabular-nums shrink-0"
        >
          <div v-for="n in documentStore.parsed.lineCount" :key="n">{{ n }}</div>
        </div>

        <!-- Syntax-styled Code Editor -->
        <div class="flex-1 relative min-w-0">
          <pre
            aria-hidden="true"
            class="p-gutter-lg whitespace-pre-wrap break-words text-light-on-surface dark:text-dark-on-surface pointer-events-none font-mono text-mono-md"
          ><template v-for="(line, idx) in highlightLines" :key="idx"><span
            v-if="line.kind !== 'plain'"
            :class="lineClass(line.kind)"
          >{{ line.text }}</span><template v-else>{{ line.text }}</template>{{ idx < highlightLines.length - 1 ? '\n' : '' }}</template></pre>

          <textarea
            :value="documentStore.content"
            aria-label="Markdown source editor"
            spellcheck="false"
            class="absolute inset-0 w-full h-full p-gutter-lg bg-transparent text-transparent caret-light-primary dark:caret-dark-primary resize-none border-0 focus:ring-0 font-mono text-mono-md whitespace-pre-wrap break-words overflow-hidden"
            @input="onInput"
          ></textarea>
        </div>
      </div>
    </div>
  </section>
</template>
