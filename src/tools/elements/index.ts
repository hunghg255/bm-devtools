import { h, on } from '../../core/dom'
import { nodeLabel } from '../../core/inspect'
import {
  divider,
  emptyState,
  iconButton,
  kvTable,
  paneHeader,
  searchBox,
  section,
  setPressed,
  spacer,
  splitView,
} from '../../core/ui'
import type { ElementsApi, ToolDefinition } from '../../types'
import { computedStyle, inlineStyle, matchedRules, relevantComputed, type MatchedRule } from './css-store'
import css from './elements.css?inline'
import { Highlighter } from './highlight'
import { domTree, type DomTree } from './tree'

const NO_STYLE = new Set(['script', 'style', 'meta', 'title', 'link', 'head', 'base', 'template'])

/** nearest element for a node (text ⇒ parent, shadow root ⇒ host) */
function elementOf(node: Node | undefined): Element | undefined {
  if (!node) return undefined
  if (node instanceof Element) return node
  return node.parentElement ?? (node instanceof ShadowRoot ? node.host : undefined)
}

/** CSS value with colour swatches */
function valueNode(value: string): HTMLSpanElement {
  const out = h('span')
  let last = 0
  for (const m of value.matchAll(/#[0-9a-f]{3,8}\b|(?:rgba?|hsla?|oklch|oklab|color-mix)\([^)]*\)/gi)) {
    out.append(
      value.slice(last, m.index),
      h('span', { class: 'bmd-swatch', style: `background:${m[0]}` }),
      m[0],
    )
    last = (m.index ?? 0) + m[0].length
  }
  out.append(value.slice(last))
  return out
}

const round = (v: number) => Math.round(v * 100) / 100
const fmt = (v: number) => (v ? String(round(v)) : '–')

const layer = (name: string, [t, rr, bb, l]: number[], inner: Node) =>
  h(
    'div',
    { class: `bmd-bm bmd-bm-${name}` },
    h('span', { class: 'bmd-bm-label' }, name),
    h('div', null, fmt(t!)),
    h('div', { class: 'bmd-bm-mid' }, h('span', null, fmt(l!)), inner, h('span', null, fmt(rr!))),
    h('div', null, fmt(bb!)),
  )

function boxModel(el: Element): HTMLElement {
  const s = getComputedStyle(el)
  const get = (p: string, suffix = '') =>
    ['top', 'right', 'bottom', 'left'].map(
      (d) => Number.parseFloat(s.getPropertyValue(`${p}-${d}${suffix}`)) || 0,
    )
  const m = get('margin')
  const b = get('border', '-width')
  const p = get('padding')
  const r = el.getBoundingClientRect()
  const w = r.width - b[1]! - b[3]! - p[1]! - p[3]!
  const hh = r.height - b[0]! - b[2]! - p[0]! - p[2]!
  const content = h('div', { class: 'bmd-bm-content' }, `${round(w)} × ${round(hh)}`)
  return h(
    'div',
    { class: 'bmd-bm-wrap' },
    layer('margin', m, layer('border', b, layer('padding', p, content))),
  )
}

export const elementsTool: ToolDefinition<ElementsApi> = {
  name: 'elements',
  title: 'Elements',
  icon: 'code',
  mount(el, ctx) {
    ctx.addStyle(css)
    const prefs = ctx.prefs<{ showAllComputed: boolean }>({ showAllComputed: false })
    // overlay mode: the highlight stays under the panel (the panel z-index is 2147483000 by default)
    const hl = new Highlighter(ctx.inline ? undefined : 2147482999)
    const isOwn = (n: Node) => ctx.isOwnElement(n) || hl.host.contains(n) || n === hl.host

    /* ---------------------------------------------------------------- layout */
    const split = splitView({ onClose: () => hl.hide() })
    const treeWrap = h('div', { class: 'bmd-el-tree' })
    const crumbsEl = h('nav', { class: 'bmd-crumbs', 'aria-label': 'Ancestors' })
    split.main.append(treeWrap, crumbsEl)

    const inspectBtn = iconButton({
      icon: 'inspect',
      title: 'Select an element in the page',
      pressed: false,
      onClick: () => api.inspect(),
    })
    const detailBtn = iconButton({ icon: 'chevronLeft', title: 'Show details', onClick: () => openDetail() })
    const copyBtn = iconButton({ icon: 'copy', title: 'Copy outerHTML', onClick: () => copyNode() })
    const logBtn = iconButton({ icon: 'terminal', title: 'Log to console', onClick: () => logNode() })
    const deleteBtn = iconButton({ icon: 'trash', title: 'Delete node', onClick: () => deleteNode() })
    el.append(
      h(
        'div',
        { class: 'bmd-toolbar', role: 'toolbar' },
        inspectBtn,
        divider(),
        copyBtn,
        logBtn,
        deleteBtn,
        spacer(),
        detailBtn,
      ),
      split.el,
    )

    /* ---------------------------------------------------------------- state */
    let tree: DomTree | undefined
    let current: Node | undefined
    let stopPicking: (() => void) | undefined
    let computedFilter = ''
    const history: Node[] = []
    /** tab visible — hover / selection only highlight while it is */
    let active = false

    const ensureTree = () => {
      if (tree) return tree
      tree = domTree({
        root: document.documentElement,
        ignore: isOwn,
        onSelect: (n) => setNode(n),
        onHover: (n) => active && (n ? hl.show(elementOf(n)) : hl.hide()),
      })
      treeWrap.append(tree.el)
      return tree
    }

    function setNode(node: Node) {
      if (node === current) return
      current = node
      renderCrumbs()
      updateButtons()
      // $0…$4 in the console prompt, like Chrome
      history.unshift(node)
      history.length = Math.min(history.length, 5)
      const consoleApi = ctx.devtools.get('console')
      history.forEach((n, i) => consoleApi?.setGlobal(`$${i}`, n))
      if (split.isSide) split.open()
      if (split.isOpen) renderDetail()
      if (active) hl.flash(elementOf(node))
    }

    function updateButtons() {
      const n = current
      copyBtn.disabled = !n
      logBtn.disabled = !n
      deleteBtn.disabled = !n || n === document.documentElement || n === document.body || n === document.head
      detailBtn.disabled = !elementOf(n)
      detailBtn.hidden = split.isSide
    }

    function renderCrumbs() {
      crumbsEl.replaceChildren()
      const chain: Node[] = []
      for (
        let n: Node | null | undefined = current;
        n && n !== document;
        n = n instanceof ShadowRoot ? n.host : n.parentNode
      ) {
        chain.unshift(n)
      }
      for (const n of chain) {
        const btn = h(
          'button',
          { type: 'button', class: 'bmd-crumb', 'aria-current': n === current ? 'true' : undefined },
          n instanceof Element ? nodeLabel(n) : n instanceof ShadowRoot ? '#shadow-root' : '#text',
        )
        on(btn, 'click', () => api.select(n))
        crumbsEl.append(btn)
      }
      crumbsEl.scrollLeft = crumbsEl.scrollWidth
    }

    /* ---------------------------------------------------------------- detail pane */
    function openDetail() {
      if (!elementOf(current)) return
      split.open()
      renderDetail()
    }

    function renderDetail() {
      const target = elementOf(current)
      split.detail.replaceChildren()
      if (!target) return void split.detail.append(emptyState('code', 'No element selected'))
      const body = h('div', { class: 'bmd-pane-body' })
      split.detail.append(
        paneHeader({
          title: h('span', { class: 'bmd-mono' }, nodeLabel(target)),
          onClose: () => split.close(),
          actions: [iconButton({ icon: 'refresh', title: 'Refresh', onClick: () => renderDetail() })],
        }),
        body,
      )
      body.append(
        section(
          'Attributes',
          kvTable(
            Array.from(target.attributes).map((a) => [a.name, a.value]),
            'No attributes',
          ),
        ),
      )
      if (NO_STYLE.has(target.tagName.toLowerCase())) return

      const rules: MatchedRule[] = matchedRules(target)
      if (target instanceof HTMLElement) rules.unshift(inlineStyle(target))
      const rulesEl = h('div', { class: 'bmd-rules' })
      for (const r of rules) {
        const decls = Object.entries(r.style)
        if (r.selector === 'element.style' && !decls.length) continue
        rulesEl.append(
          h(
            'div',
            { class: 'bmd-rule' },
            h('div', null, r.selector, h('span', { class: 'bmd-muted' }, ' {')),
            decls.map(([k, v]) =>
              h('div', { class: 'bmd-decl' }, h('span', { class: 'bmd-prop' }, k), ': ', valueNode(v), ';'),
            ),
            h('div', { class: 'bmd-muted' }, '}'),
          ),
        )
      }
      if (rulesEl.childElementCount) body.append(section('Styles', rulesEl))

      const all = computedStyle(target)
      const computedBody = h('div')
      const renderComputed = () => {
        const base = prefs.get('showAllComputed') ? all : relevantComputed(all, rules)
        const q = computedFilter.toLowerCase()
        computedBody.replaceChildren(
          kvTable(
            Object.entries(base)
              .filter(([k, v]) => !q || k.includes(q) || v.toLowerCase().includes(q))
              .map(([k, v]) => [k, valueNode(v)]),
            'No matching properties',
          ),
        )
      }
      const filter = searchBox({
        placeholder: 'Filter',
        onChange: (v) => {
          computedFilter = v
          renderComputed()
        },
      })
      const allBtn = iconButton({
        icon: 'braces',
        title: 'Show all properties',
        pressed: prefs.get('showAllComputed'),
        onClick: () => {
          prefs.set('showAllComputed', !prefs.get('showAllComputed'))
          setPressed(allBtn, prefs.get('showAllComputed'))
          renderComputed()
        },
      })
      renderComputed()
      body.append(
        section(
          'Computed',
          h(
            'div',
            null,
            boxModel(target),
            h('div', { class: 'bmd-computed-tools' }, filter.el, allBtn),
            computedBody,
          ),
        ),
      )
    }

    // live-update the detail when the selected element's attributes change
    const attrObserver = new MutationObserver(() => {
      if (split.isOpen) renderDetail()
    })

    /* ---------------------------------------------------------------- actions */
    function copyNode() {
      if (current) void ctx.copy(current instanceof Element ? current.outerHTML : (current.textContent ?? ''))
    }
    function logNode() {
      const consoleApi = ctx.devtools.get('console')
      if (!current || !consoleApi) return
      consoleApi.log(current)
      ctx.devtools.select('console')
    }
    function deleteNode() {
      const n = current
      if (!n || deleteBtn.disabled) return
      const parent = n.parentNode
      parent?.removeChild(n)
      if (parent) api.select(parent)
    }

    /* ---------------------------------------------------------------- api */
    const api: ElementsApi = {
      select(node) {
        ensureTree().select(node)
        setNode(node)
        attrObserver.disconnect()
        const target = elementOf(node)
        if (target) attrObserver.observe(target, { attributes: true })
      },
      inspect(enabled = !stopPicking) {
        setPressed(inspectBtn, enabled)
        stopPicking?.()
        stopPicking = undefined
        if (!enabled) return
        stopPicking = hl.pick(
          isOwn,
          (picked) => {
            stopPicking = undefined
            setPressed(inspectBtn, false)
            ctx.devtools.show('elements')
            api.select(picked)
          },
          () => {
            stopPicking = undefined
            setPressed(inspectBtn, false)
            if (!ctx.inline) ctx.devtools.show()
          },
        )
        // overlay mode: get out of the way so the page can be clicked
        if (!ctx.inline) ctx.devtools.hide()
      },
    }

    // entering side-by-side layout ⇒ show the detail pane straight away
    const ro = new ResizeObserver(() => {
      if (split.isSide && !split.isOpen && elementOf(current)) openDetail()
      updateButtons()
    })
    ro.observe(split.el)

    return {
      api,
      onShow() {
        ensureTree().observe(true)
        // first open: select <body> quietly (no highlight flash)
        if (!current) api.select(document.body)
        active = true
      },
      onHide() {
        active = false
        tree?.observe(false)
        if (!stopPicking) hl.hide()
      },
      destroy() {
        stopPicking?.()
        hl.destroy()
        tree?.destroy()
        attrObserver.disconnect()
        ro.disconnect()
        split.destroy()
      },
    }
  },
}
