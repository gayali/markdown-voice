import { ref } from 'vue'
import { defineStore } from 'pinia'

export type ToastLevel = 'info' | 'success' | 'warning' | 'error'

export interface ToastMessage {
  id: number
  level: ToastLevel
  message: string
}

export const useNotificationsStore = defineStore('notifications', () => {
  const toasts = ref<ToastMessage[]>([])
  let nextId = 1

  function push(level: ToastLevel, message: string, durationMs = 4500) {
    const id = nextId++
    toasts.value.push({ id, level, message })
    if (durationMs > 0) {
      setTimeout(() => dismiss(id), durationMs)
    }
    return id
  }

  function dismiss(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  return {
    toasts,
    push,
    dismiss,
    info: (msg: string) => push('info', msg),
    success: (msg: string) => push('success', msg, 3000),
    warning: (msg: string) => push('warning', msg, 5500),
    error: (msg: string) => push('error', msg, 7000),
  }
})
