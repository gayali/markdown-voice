<script setup lang="ts">
import type { InlineNode } from '@/types/workspace'

defineOptions({ name: 'InlineNodes' })

defineProps<{
  nodes: InlineNode[]
}>()
</script>

<template>
  <template v-for="(node, idx) in nodes" :key="idx">
    <template v-if="node.type === 'text'">{{ node.value }}</template>
    <strong v-else-if="node.type === 'strong'" class="font-semibold text-light-on-surface dark:text-dark-on-surface">
      <InlineNodes :nodes="node.children" />
    </strong>
    <em v-else-if="node.type === 'emphasis'" class="italic">
      <InlineNodes :nodes="node.children" />
    </em>
    <del v-else-if="node.type === 'delete'" class="line-through opacity-75">
      <InlineNodes :nodes="node.children" />
    </del>
    <code
      v-else-if="node.type === 'inlineCode'"
      class="font-mono text-mono-sm px-1.5 py-0.5 rounded bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary"
    >{{ node.value }}</code>
    <a
      v-else-if="node.type === 'link'"
      :href="node.url"
      target="_blank"
      rel="noopener noreferrer"
      class="text-light-primary dark:text-dark-primary underline decoration-light-primary/40 dark:decoration-dark-primary/40 hover:decoration-light-primary dark:hover:decoration-dark-primary"
      @click.stop
    >
      <InlineNodes :nodes="node.children" />
    </a>
    <img
      v-else-if="node.type === 'image'"
      :src="node.url"
      :alt="node.alt"
      loading="lazy"
      class="max-w-full rounded-md border border-light-outline-variant dark:border-dark-outline-variant my-gutter-sm"
    />
    <br v-else-if="node.type === 'break'" />
  </template>
</template>
