import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const PREFIX = '\0bmd-css:'
// trailing marker keeps Vite's CSS pipeline (`/\.css(?:$|\?)/`) away from our virtual modules
const SUFFIX = '.bmdraw'

/** `import css from './x.css?inline'` ⇒ the stylesheet as a (minified) string, for the Shadow DOM */
export function rawAssets(): {
  name: string
  enforce: 'pre'
  resolveId: (id: string, importer?: string) => string | null
  load: (id: string) => { code: string; moduleType: 'js' } | null
} {
  return {
    name: 'bmd:css-inline',
    enforce: 'pre',
    resolveId(id, importer) {
      if (!id.endsWith('.css?inline') || !importer) return null
      return PREFIX + resolve(dirname(importer.replace(/^\0/, '')), id.slice(0, -'?inline'.length)) + SUFFIX
    },
    load(id) {
      if (!id.startsWith(PREFIX)) return null
      const css = minifyCss(readFileSync(id.slice(PREFIX.length, -SUFFIX.length), 'utf8'))
      return { code: `export default ${JSON.stringify(css)}`, moduleType: 'js' }
    },
  }
}

/** whitespace / comment minifier — enough for our hand-written CSS */
export function minifyCss(css: string): string {
  return (
    css
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ')
      // ':' is left alone: '.a :where(b)' (descendant) must not become '.a:where(b)'
      .replace(/\s*([{};,>~])\s*/g, '$1')
      .replace(/([{;]\s*[-\w]+)\s*:\s*/g, '$1:')
      .replace(/;}/g, '}')
      .trim()
  )
}
