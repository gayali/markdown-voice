<script setup lang="ts">
import type { ListBlock } from '@/types/workspace'
import InlineNodes from './InlineNodes.vue'

defineOptions({ name: 'ListBlockView' })

defineProps<{
  list: ListBlock
}>()
</script>

<template>
  <component
    :is="list.ordered ? 'ol' : 'ul'"
    :start="list.ordered ? list.start : undefined"
    class="pl-6 flex flex-col gap-gutter-xs"
    :class="list.ordered ? 'list-decimal' : 'list-disc'"
  >
    <li
      v-for="(item, iIdx) in list.items"
      :key="iIdx"
      class="text-light-on-surface dark:text-dark-on-surface"
    >
      <input
        v-if="item.checked !== null"
        type="checkbox"
        :checked="item.checked"
        disabled
        class="mr-2 rounded border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary align-middle"
      />
      <InlineNodes :nodes="item.children" />
      <ListBlockView
        v-for="(nested, nIdx) in item.nestedLists"
        :key="nIdx"
        :list="nested"
        class="mt-gutter-xs"
      />
    </li>
  </component>
</template>
