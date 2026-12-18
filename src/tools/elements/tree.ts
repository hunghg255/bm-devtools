import { h, on } from '../../core/dom'

interface Item {
  node: Node
  el: HTMLDivElement
  row: HTMLDivElement
  kids?: HTMLDivElement
  close?: HTMLDivElement
  expanded: boolean
}

export interface DomTree {
  el: HTMLDivElement
  /** reveal + select */
  select(node: Node): void
  /** start / stop following DOM mutations */
  observe(on: boolean): void
  destroy(): void
}

const INLINE_TEXT = 80

const t = (cls: string, text: string) => h('span', { class: cls }, text)
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)}…` : s)

function openTag(e: Element): Array<Node | string> {
  const out: Array<Node | string> = [t('bmd-tag', `<${e.tagName.toLowerCase()}`)]
  for (const a of Array.from(e.attributes)) {
    out.push(t('bmd-attr', ` ${a.name}`))
    if (a.value) out.push('="', t('bmd-str', cut(a.value, 120)), '"')
  }
  out.push(t('bmd-tag', '>'))
  return out
}
const closeTag = (e: Element) => t('bmd-tag', `</${e.tagName.toLowerCase()}>`)

function onlyShortText(el: Element): string | undefined {
  if (el.childNodes.length !== 1 || el.shadowRoot) return undefined
  const c = el.firstChild
  return c instanceof Text && c.data.length <= INLINE_TEXT && !c.data.includes('\n') ? c.data : undefined
}

/** Lazy, live DOM tree: children are built on first expand and re-synced on mutation. */
export function domTree(opts: {
  root: Element
  ignore(node: Node): boolean
  onSelect(node: Node): void
  onHover(node: Node | undefined): void
}): DomTree {
  const items = new WeakMap<Node, Item>()
  const el = h('div', { class: 'bmd-tree', role: 'tree' })
  let selected: Item | undefined

  const children = (n: Node): Node[] => {
    const out: Node[] = []
    if (n instanceof Element && n.shadowRoot) out.push(n.shadowRoot)
    for (const c of Array.from(n.childNodes)) {
      if (opts.ignore(c)) continue
      if (c instanceof Text ? c.data.trim() : c instanceof Element || c instanceof Comment) out.push(c)
    }
    return out
  }

  const renderRow = (item: Item) => {
    const n = item.node
    const parts: Array<Node | string> = []
    const expandable = children(n).length > 0 && !(n instanceof Element && onlyShortText(n) !== undefined)
    parts.push(h('span', { class: 'bmd-tn-arrow', 'data-visible': expandable ? '' : undefined }))
    if (n instanceof Element) {
      parts.push(...openTag(n))
      const text = onlyShortText(n)
      if (text !== undefined) parts.push(t('bmd-tn-text', text), closeTag(n))
      else if (!item.expanded && expandable) parts.push(t('bmd-muted', '…'), closeTag(n))
      else if (!expandable) parts.push(closeTag(n))
    } else if (n instanceof ShadowRoot) parts.push(t('bmd-muted', `#shadow-root (${n.mode})`))
    else if (n instanceof Comment) parts.push(t('bmd-muted', `<!-- ${cut(n.data.trim(), 120)} -->`))
    else parts.push(t('bmd-tn-text', `"${cut((n as Text).data.trim(), 300)}"`))
    item.row.replaceChildren(...parts)
    item.row.setAttribute('aria-expanded', String(item.expanded))
    return expandable
  }

  const itemFor = (n: Node, depth: number): Item => {
    let item = items.get(n)
    if (!item) {
      const row = h('div', {
        class: 'bmd-tn-row',
        role: 'treeitem',
        style: `padding-left:${depth * 14 + 4}px`,
      })
      item = { node: n, el: h('div', { class: 'bmd-tn' }, row), row, expanded: false }
      items.set(n, item)
      ;(row as HTMLDivElement & { bmdItem?: Item }).bmdItem = item
      renderRow(item)
    }
    return item
  }

  const depthOf = (item: Item) => Number.parseInt(item.row.style.paddingLeft, 10) / 14

  const sync = (item: Item) => {
    const expandable = renderRow(item)
    if (!item.expanded || !expandable) {
      if (item.kids) item.kids.hidden = true
      if (item.close) item.close.hidden = true
      return
    }
    const depth = Math.round(depthOf(item))
    item.kids ??= item.el.appendChild(h('div', { role: 'group' }))
    if (!item.close && item.node instanceof Element) {
      item.close = item.el.appendChild(
        h(
          'div',
          { class: 'bmd-tn-row bmd-tn-close', style: item.row.getAttribute('style') ?? '' },
          closeTag(item.node),
        ),
      )
    }
    item.kids.hidden = false
    if (item.close) item.close.hidden = false
    item.kids.replaceChildren(...children(item.node).map((c) => itemFor(c, depth + 1).el))
  }

  const toggle = (item: Item, open = !item.expanded) => {
    item.expanded = open
    sync(item)
  }

  const choose = (item: Item) => {
    selected?.row.removeAttribute('data-selected')
    selected = item
    item.row.setAttribute('data-selected', '')
  }

  on(el, 'click', (e) => {
    const row = (e.target as Element).closest('.bmd-tn-row') as (HTMLElement & { bmdItem?: Item }) | null
    const item = row?.bmdItem
    if (!item) return
    if ((e.target as Element).classList.contains('bmd-tn-arrow')) return toggle(item)
    choose(item)
    opts.onSelect(item.node)
  })
  on(el, 'dblclick', (e) => {
    const item = ((e.target as Element).closest('.bmd-tn-row') as (HTMLElement & { bmdItem?: Item }) | null)
      ?.bmdItem
    if (item) toggle(item)
  })
  on(el, 'mouseover', (e) => {
    const item = ((e.target as Element).closest('.bmd-tn-row') as (HTMLElement & { bmdItem?: Item }) | null)
      ?.bmdItem
    opts.onHover(item?.node)
  })
  on(el, 'mouseleave', () => opts.onHover(undefined))

  const rootItem = itemFor(opts.root, 0)
  el.append(rootItem.el)
  toggle(rootItem, true)
  const body = opts.root.ownerDocument.body
  if (body) toggle(itemFor(body, 1), true)

  // live updates, batched per frame
  const dirty = new Set<Node>()
  let frame = 0
  const flush = () => {
    frame = 0
    for (const n of dirty) {
      const item = items.get(n)
      if (item) sync(item)
    }
    dirty.clear()
  }
  const mo = new MutationObserver((records) => {
    for (const r of records) {
      if (opts.ignore(r.target)) continue
      dirty.add(r.type === 'characterData' && r.target.parentNode ? r.target.parentNode : r.target)
    }
    if (dirty.size && !frame) frame = requestAnimationFrame(flush)
  })

  return {
    el,
    select(node) {
      // expand every ancestor, top-down
      const chain: Node[] = []
      for (
        let n: Node | null = node;
        n && n !== opts.root;
        n = n instanceof ShadowRoot ? n.host : n.parentNode
      )
        chain.unshift(n)
      let parent = rootItem
      if (!parent.expanded) toggle(parent, true)
      for (const n of chain) {
        const item = items.get(n)
        if (!item) break
        if (n !== node && !item.expanded) toggle(item, true)
        parent = item
      }
      const target = items.get(node) ?? parent
      choose(target)
      target.row.scrollIntoView?.({ block: 'nearest' })
    },
    observe(enabled) {
      if (!enabled) return mo.disconnect()
      mo.observe(opts.root, { childList: true, subtree: true, attributes: true, characterData: true })
      // catch up on anything that changed while hidden
      const walk = (item: Item) => {
        sync(item)
        if (item.expanded)
          for (const c of children(item.node)) {
            const ci = items.get(c)
            if (ci) walk(ci)
          }
      }
      walk(rootItem)
    },
    destroy() {
      mo.disconnect()
      cancelAnimationFrame(frame)
    },
  }
}
