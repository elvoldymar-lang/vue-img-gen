import { ref } from 'vue'

import { useNotifier } from '@/composables/useNotifier'
import { useEditorStore } from '@/stores/editor'

const pendingLoads = ref(0)

export function useImageFileLoader() {
  const store = useEditorStore()
  const { notify, notifyError } = useNotifier()

  async function load(file: File): Promise<void> {
    pendingLoads.value++
    try {
      const applied = await store.loadFile(file)
      if (applied) {
        notify(`Loaded "${file.name}" (${store.source?.width} × ${store.source?.height} px)`, 'success')
      }
    } catch (error) {
      notifyError(error, 'The image could not be loaded.')
    } finally {
      pendingLoads.value--
    }
  }

  return { pendingLoads, load }
}
