<script setup lang="ts">
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-vue-next'
import { useNotificationsStore, type ToastLevel } from '@/stores/notifications'

const notifications = useNotificationsStore()

function containerClass(level: ToastLevel) {
  switch (level) {
    case 'error':
      return 'border-light-error/50 dark:border-dark-error/50 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
    case 'success':
      return 'border-light-success/40 dark:border-dark-success/40 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface'
    case 'warning':
      return 'border-light-tertiary/40 dark:border-dark-tertiary/40 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface'
    default:
      return 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface'
  }
}
</script>

<template>
  <div
    aria-live="polite"
    class="fixed top-16 right-gutter-lg z-50 flex flex-col gap-gutter-sm max-w-sm w-full pointer-events-none"
  >
    <div
      v-for="toast in notifications.toasts"
      :key="toast.id"
      role="status"
      class="pointer-events-auto flex items-start gap-gutter-sm p-gutter-md rounded-md border shadow-md font-body text-body-sm"
      :class="containerClass(toast.level)"
    >
      <AlertCircle v-if="toast.level === 'error' || toast.level === 'warning'" class="w-4 h-4 shrink-0 mt-0.5" />
      <CheckCircle2 v-else-if="toast.level === 'success'" class="w-4 h-4 shrink-0 mt-0.5 text-light-success dark:text-dark-success" />
      <Info v-else class="w-4 h-4 shrink-0 mt-0.5 text-light-primary dark:text-dark-primary" />
      <span class="flex-1 break-words">{{ toast.message }}</span>
      <button
        type="button"
        aria-label="Dismiss notification"
        class="shrink-0 opacity-70 hover:opacity-100"
        @click="notifications.dismiss(toast.id)"
      >
        <X class="w-3.5 h-3.5" />
      </button>
    </div>
  </div>
</template>
