// <script src="bm-devtools.iife.js"></script> ⇒ window.bmDevtools.createDevtools()
// Add `data-auto` to the script tag to create it immediately: <script src="…" data-auto></script>
import { createDevtools } from './index'

export * from './index'

const script = typeof document !== 'undefined' ? (document.currentScript as HTMLScriptElement | null) : null
if (script?.hasAttribute('data-auto')) {
  const open = script.getAttribute('data-open')
  createDevtools({ open: open !== null && open !== 'false' })
}
