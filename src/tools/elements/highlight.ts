import { h, on } from '../../core/dom'
import { nodeLabel } from '../../core/inspect'

const CSS = `
:host{all:initial}
.box{position:fixed;pointer-events:none}
.m{background:rgba(246,178,107,.55)}.b{background:rgba(255,229,153,.6)}.p{background:rgba(147,196,125,.55)}.c{background:rgba(111,168,220,.6)}
.tip{position:fixed;pointer-events:none;padding:3px 7px;border-radius:5px;background:#1b1f27;color:#fff;font:11px/1.5 ui-monospace,Menlo,Consolas,monospace;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.tip b{color:#e0a3ff;font-weight:500}.tip i{color:#9aa1ad;font-style:normal;margin-left:6px}`

const px = (v: string) => Number.parseFloat(v) || 0

/** Box-model overlay (margin / border / padding / content) + element-picking mode. */
export class Highlighter {
  readonly host: HTMLDivElement = h('div', { 'data-bm-devtools-overlay': '' })
  #boxes = ['m', 'b', 'p', 'c'].map((c) => h('div', { class: `box ${c}` }))
  #tip = h('div', { class: 'tip' })
  #target: Element | undefined
  #frame = 0
  #offScroll: (() => void) | undefined
  #picking: (() => void) | undefined

  #flashTimer = 0

  /** `z`: stacking order — keep it below the devtools panel in overlay mode */
  constructor(z = 2147483646) {
    const root = this.host.attachShadow({ mode: 'open' })
    root.append(h('style', null, CSS), ...this.#boxes, this.#tip)
    this.host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:' + z
  }

  show(el: Element | undefined): void {
    clearTimeout(this.#flashTimer)
    this.#target = el
    if (!el || !el.isConnected) return this.hide()
    if (!this.host.isConnected) document.documentElement.appendChild(this.host)
    this.#offScroll ??= on(window, 'scroll', () => this.#queue(), true)
    this.#draw()
  }

  /** highlight briefly (selection from the tree, the picker or the API) */
  flash(el: Element | undefined, ms = 1200): void {
    this.show(el)
    this.#flashTimer = window.setTimeout(() => this.hide(), ms)
  }

  hide(): void {
    clearTimeout(this.#flashTimer)
    this.#target = undefined
    this.host.remove()
    this.#offScroll?.()
    this.#offScroll = undefined
  }

  /** start picking: hover highlights, click picks, Esc cancels. Returns stop(). */
  pick(isOwn: (n: Node) => boolean, onPick: (el: Element) => void, onCancel: () => void): () => void {
    this.#picking?.()
    const targetOf = (e: Event) => {
      const t = e.composedPath()[0]
      return t instanceof Element && !isOwn(t) ? t : undefined
    }
    const block = (e: Event) => {
      if (!targetOf(e)) return
      e.preventDefault()
      e.stopPropagation()
    }
    const offs = [
      on(document, 'pointermove', (e) => this.show(targetOf(e)), true),
      on(document, 'pointerdown', block, true),
      on(document, 'mousedown', block, true),
      on(document, 'mouseup', block, true),
      on(
        document,
        'click',
        (e) => {
          const t = targetOf(e)
          if (!t) return
          block(e)
          stop()
          onPick(t)
        },
        true,
      ),
      on(
        document,
        'keydown',
        (e: KeyboardEvent) => {
          if (e.key !== 'Escape') return
          stop()
          onCancel()
        },
        true,
      ),
    ]
    const stop = () => {
      for (const off of offs) off()
      this.#picking = undefined
      this.hide()
    }
    this.#picking = stop
    return stop
  }

  destroy(): void {
    this.#picking?.()
    this.hide()
  }

  #queue() {
    if (this.#frame) return
    this.#frame = requestAnimationFrame(() => {
      this.#frame = 0
      this.#draw()
    })
  }

  #draw() {
    const el = this.#target
    if (!el) return
    const r = el.getBoundingClientRect()
    const s = getComputedStyle(el)
    const m = [px(s.marginTop), px(s.marginRight), px(s.marginBottom), px(s.marginLeft)]
    const b = [px(s.borderTopWidth), px(s.borderRightWidth), px(s.borderBottomWidth), px(s.borderLeftWidth)]
    const p = [px(s.paddingTop), px(s.paddingRight), px(s.paddingBottom), px(s.paddingLeft)]
    const rects = [
      [r.left - m[3]!, r.top - m[0]!, r.width + m[1]! + m[3]!, r.height + m[0]! + m[2]!],
      [r.left, r.top, r.width, r.height],
      [r.left + b[3]!, r.top + b[0]!, r.width - b[1]! - b[3]!, r.height - b[0]! - b[2]!],
      [
        r.left + b[3]! + p[3]!,
        r.top + b[0]! + p[0]!,
        r.width - b[1]! - b[3]! - p[1]! - p[3]!,
        r.height - b[0]! - b[2]! - p[0]! - p[2]!,
      ],
    ]
    this.#boxes.forEach((box, i) => {
      const [x, y, w, hh] = rects[i]!
      box.style.cssText = `left:${x}px;top:${y}px;width:${Math.max(0, w!)}px;height:${Math.max(0, hh!)}px`
    })
    this.#tip.replaceChildren(
      h('b', null, nodeLabel(el)),
      h('i', null, `${Math.round(r.width * 100) / 100} × ${Math.round(r.height * 100) / 100}`),
    )
    const below = r.bottom + m[2]! + 30 < innerHeight
    const top = below ? r.bottom + m[2]! + 6 : Math.max(4, r.top - m[0]! - 28)
    this.#tip.style.cssText = `left:${Math.max(4, Math.min(r.left, innerWidth - 260))}px;top:${top}px`
  }
}
