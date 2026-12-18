import { formatBytes, h } from './dom'

/** called when a DOM node preview is clicked (Elements tool reveals it) */
export type NodeHandler = (node: Node) => void

const MAX_STR = 10_000
const MAX_ITEMS = 500
const PREVIEW_PROPS = 5
/** classes shown in an element label (`div.card.highlight…`) */
const MAX_CLASSES = 2

export const isPrimitive = (v: unknown): boolean =>
  v === null || (typeof v !== 'object' && typeof v !== 'function')

const span = (cls: string, text: string) => h('span', { class: cls }, text)
const cut = (s: string, n = MAX_STR) => (s.length > n ? `${s.slice(0, n)}…` : s)

/** coloured primitive; strings are quoted unless `raw` */
export function primitive(v: unknown, raw = false): HTMLSpanElement {
  switch (typeof v) {
    case 'string':
      return raw ? span('bmd-v-raw', cut(v)) : span('bmd-v-str', `"${cut(v)}"`)
    case 'number':
      return span('bmd-v-num', Object.is(v, -0) ? '-0' : String(v))
    case 'bigint':
      return span('bmd-v-num', `${v}n`)
    case 'boolean':
      return span('bmd-v-bool', String(v))
    case 'symbol':
      return span('bmd-v-sym', String(v))
    default:
      return span('bmd-v-null', String(v))
  }
}

const tag = (v: object): string => Object.prototype.toString.call(v).slice(8, -1)

function ctorName(v: object): string {
  try {
    const p = Object.getPrototypeOf(v)
    if (p === null) return 'Object'
    return (typeof p.constructor === 'function' && p.constructor.name) || tag(v)
  } catch {
    return tag(v)
  }
}

export function nodeLabel(n: Node): string {
  if (n instanceof Element) {
    // utility-class pages (Tailwind…) put dozens of classes on one element — keep the label short
    const list = typeof n.className === 'string' ? n.className.trim().split(/\s+/).filter(Boolean) : []
    const cls = list.length
      ? `.${list.slice(0, MAX_CLASSES).join('.')}${list.length > MAX_CLASSES ? '…' : ''}`
      : ''
    return cut(`${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}${cls}`, 60)
  }
  if (n instanceof Text) return `"${cut(n.data, 40)}"`
  return n.nodeName.toLowerCase()
}

const fnLabel = (f: Function): string => {
  const src = Function.prototype.toString.call(f)
  const async = src.startsWith('async') ? 'async ' : ''
  if (/^class\b/.test(src)) return `class ${f.name}`
  const params = /\(([^)]*)\)/.exec(src)?.[1] ?? ''
  return `${async}ƒ ${f.name}(${params.replace(/\s+/g, ' ')})`
}

/** one-line description of an object (no children) */
function shortLabel(v: object): string {
  if (typeof v === 'function') return fnLabel(v)
  if (Array.isArray(v)) return `Array(${v.length})`
  if (v instanceof Error) return `${v.name}: ${v.message}`
  if (v instanceof Date) return Number.isNaN(+v) ? 'Invalid Date' : v.toISOString()
  if (v instanceof RegExp) return String(v)
  if (v instanceof Map || v instanceof Set) return `${ctorName(v)}(${v.size})`
  if (typeof Node !== 'undefined' && v instanceof Node) return nodeLabel(v)
  if (ArrayBuffer.isView(v))
    return `${ctorName(v)}(${(v as unknown as ArrayLike<unknown>).length ?? (v as DataView).byteLength})`
  if (tag(v) === 'Promise') return 'Promise'
  return ctorName(v)
}

/** compact preview: `{id: 1, user: {…}}`, `(3) [1, 2, 3]` */
export function preview(v: unknown, onNode?: NodeHandler): Node {
  if (isPrimitive(v)) return primitive(v)
  const o = v as object
  if (typeof Node !== 'undefined' && o instanceof Node) {
    const link = span('bmd-v-node', `<${nodeLabel(o)}>`)
    if (onNode) {
      link.classList.add('bmd-v-link')
      link.addEventListener('click', (e) => {
        e.stopPropagation()
        onNode(o)
      })
    }
    return link
  }
  if (typeof o === 'function' || o instanceof Error || o instanceof Date || o instanceof RegExp) {
    return span(o instanceof Error ? 'bmd-v-err' : 'bmd-v-obj', shortLabel(o))
  }
  const out = h('span', { class: 'bmd-v-obj' })
  const nested = (x: unknown) =>
    isPrimitive(x) ? primitive(x) : span('bmd-v-dim', Array.isArray(x) ? `Array(${x.length})` : '{…}')
  const list = (items: Array<[string | null, unknown]>, total: number, open: string, close: string) => {
    out.append(open)
    items.slice(0, PREVIEW_PROPS).forEach(([k, x], i) => {
      if (i) out.append(', ')
      if (k !== null) out.append(span('bmd-v-key', k), ': ')
      out.append(nested(x))
    })
    if (total > PREVIEW_PROPS) out.append(', …')
    out.append(close)
  }
  try {
    if (Array.isArray(o)) {
      out.append(span('bmd-v-dim', `(${o.length}) `))
      list(
        o.slice(0, PREVIEW_PROPS).map((x) => [null, x]),
        o.length,
        '[',
        ']',
      )
    } else if (o instanceof Map) {
      out.append(`${shortLabel(o)} `)
      list(
        [...o].slice(0, PREVIEW_PROPS).map(([k, x]) => [String(k), x]),
        o.size,
        '{',
        '}',
      )
    } else if (o instanceof Set) {
      out.append(`${shortLabel(o)} `)
      list(
        [...o].slice(0, PREVIEW_PROPS).map((x) => [null, x]),
        o.size,
        '{',
        '}',
      )
    } else {
      const name = ctorName(o)
      if (name !== 'Object') out.append(`${name} `)
      const keys = Object.keys(o)
      list(
        keys.slice(0, PREVIEW_PROPS).map((k) => [k, safeGet(o, k)]),
        keys.length,
        '{',
        '}',
      )
    }
  } catch {
    out.append(shortLabel(o))
  }
  return out
}

function safeGet(o: object, k: PropertyKey): unknown {
  try {
    return (o as Record<PropertyKey, unknown>)[k]
  } catch (e) {
    return e
  }
}

type Entry = { key: Node | string; value: unknown; dim?: boolean; getter?: () => unknown }

function entries(v: object): Entry[] {
  const out: Entry[] = []
  if (v instanceof Map) {
    let i = 0
    for (const [k, x] of v) {
      if (i++ >= MAX_ITEMS) break
      const key = h('span', null, preview(k), ' => ')
      out.push({ key, value: x })
    }
  } else if (v instanceof Set) {
    let i = 0
    for (const x of v) {
      if (i >= MAX_ITEMS) break
      out.push({ key: String(i++), value: x })
    }
  }
  const isArr = Array.isArray(v) || ArrayBuffer.isView(v)
  let keys: PropertyKey[] = []
  try {
    keys = Reflect.ownKeys(v)
  } catch {
    keys = []
  }
  let count = 0
  for (const k of keys) {
    if (isArr && k === 'length') continue
    if (count++ >= MAX_ITEMS) {
      out.push({ key: '…', value: `${keys.length - MAX_ITEMS} more`, dim: true })
      break
    }
    const d = Object.getOwnPropertyDescriptor(v, k)
    const name = typeof k === 'symbol' ? `[${String(k)}]` : String(k)
    if (d && !('value' in d) && d.get)
      out.push({ key: name, value: undefined, dim: !d.enumerable, getter: () => d.get!.call(v) })
    else out.push({ key: name, value: d?.value, dim: !!d && !d.enumerable })
  }
  if (isArr && 'length' in v) out.push({ key: 'length', value: (v as { length: number }).length, dim: true })
  let proto: object | null = null
  try {
    proto = Object.getPrototypeOf(v)
  } catch {
    proto = null
  }
  if (proto) out.push({ key: '[[Prototype]]', value: proto, dim: true })
  return out
}

/**
 * Expandable inspector for any value. Children are built lazily on first expand.
 * `expanded` opens the first level (console.dir).
 */
export function inspect(
  v: unknown,
  opts: { label?: Node | string; onNode?: NodeHandler; expanded?: boolean } = {},
): HTMLElement {
  if (isPrimitive(v)) return h('span', null, opts.label ?? '', primitive(v))
  const o = v as object
  const head = h(
    'div',
    { class: 'bmd-ov-head' },
    h('span', { class: 'bmd-ov-arrow' }),
    opts.label ?? '',
    preview(o, opts.onNode),
  )
  const root = h('div', { class: 'bmd-ov' }, head)
  let body: HTMLDivElement | undefined
  const toggle = () => {
    if (!body) {
      body = h('div', { class: 'bmd-ov-body' })
      for (const e of entries(o)) {
        const key = h('span', { class: e.dim ? 'bmd-v-key bmd-v-dim' : 'bmd-v-key' }, e.key)
        const label = h('span', null, key, ': ')
        if (e.getter) {
          const lazy = span('bmd-v-dim bmd-v-link', '(…)')
          const row = h('div', { class: 'bmd-ov-row' }, label, lazy)
          lazy.addEventListener('click', (ev) => {
            ev.stopPropagation()
            let val: unknown
            try {
              val = e.getter!()
            } catch (err) {
              val = err
            }
            row.replaceWith(inspect(val, { label, onNode: opts.onNode }))
          })
          body.append(row)
        } else if (isPrimitive(e.value))
          body.append(h('div', { class: 'bmd-ov-row' }, label, primitive(e.value)))
        else body.append(inspect(e.value, { label, onNode: opts.onNode }))
      }
      root.append(body)
    } else body.hidden = !body.hidden
    root.toggleAttribute('data-open', !body.hidden)
  }
  head.addEventListener('click', (e) => {
    if (window.getSelection()?.toString()) return
    e.stopPropagation()
    toggle()
  })
  if (opts.expanded) toggle()
  return root
}

/** plain-text rendering, used for filtering and copying */
export function toText(v: unknown): string {
  if (typeof v === 'string') return v
  if (isPrimitive(v)) return String(v)
  if (v instanceof Error) return v.stack ?? `${v.name}: ${v.message}`
  try {
    return typeof v === 'function' || (typeof Node !== 'undefined' && v instanceof Node)
      ? shortLabel(v as object)
      : (JSON.stringify(v, null, 0) ?? shortLabel(v as object))
  } catch {
    return shortLabel(v as object)
  }
}

const MAX_BODY = 200_000
export const truncate = (s: string): string =>
  s.length > MAX_BODY ? `${s.slice(0, MAX_BODY)}\n… (${formatBytes(s.length - MAX_BODY)} more)` : s

/** JSON ⇒ expandable tree, anything else ⇒ plain text */
export function jsonOrText(text: string): HTMLElement {
  try {
    const json: unknown = JSON.parse(text)
    if (json && typeof json === 'object')
      return h('div', { class: 'bmd-json' }, inspect(json, { expanded: true }))
  } catch {
    // not JSON
  }
  return h('pre', { class: 'bmd-pre' }, truncate(text))
}
