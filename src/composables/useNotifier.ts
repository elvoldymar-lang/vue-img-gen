import { ref } from 'vue'

export interface Notice {
  message: string
  color: 'error' | 'success' | 'info'
  key: number
}

const notice = ref<Notice | null>(null)
let nextKey = 1

export function useNotifier() {
  function notify(message: string, color: Notice['color'] = 'info'): void {
    notice.value = { message, color, key: nextKey++ }
  }

  function notifyError(error: unknown, fallback = 'Something went wrong.'): void {
    notify(error instanceof Error ? error.message : fallback, 'error')
  }

  return { notice, notify, notifyError }
}
