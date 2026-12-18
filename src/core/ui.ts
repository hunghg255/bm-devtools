import { debounce, h, on } from './dom'
import { icon, type IconName } from './icons'

export function iconButton(opts: {
  icon: IconName | (string & {})
  title: string
  onClick?: (e: MouseEvent) => void
  disabled?: boolean
  pressed?: boolean
  class?: string
}): HTMLButtonElement {
  const btn = h(
    'button',
    {
      type: 'button',
      class: `bmd-icon-btn ${opts.class ?? ''}`,
      title: opts.title,
      'aria-label': opts.title,
      disabled: opts.disabled,
      'aria-pressed': opts.pressed === undefined ? undefined : String(opts.pressed),
    },
    icon(opts.icon),
  )
  if (opts.onClick) btn.addEventListener('click', opts.onClick)
  return btn
}

export const setPressed = (btn: HTMLElement, pressed: boolean): void => {
  btn.setAttribute('aria-pressed', String(pressed))
}

export const divider = (): HTMLSpanElement => h('span', { class: 'bmd-divider', 'aria-hidden': 'true' })
export const spacer = (): HTMLSpanElement => h('span', { class: 'bmd-spacer' })

export interface SearchBox {
  el: HTMLLabelElement
  input: HTMLInputElement
  value: string
  set(value: string): void
}

/** search field with icon + clear button; Escape clears. `onChange` is debounced. */
export function searchBox(opts: {
  placeholder: string
  onChange: (value: string) => void
  delay?: number
}): SearchBox {
  const input = h('input', {
    type: 'search',
    class: 'bmd-search-input',
    placeholder: opts.placeholder,
    spellcheck: 'false',
  })
  const clearBtn = h(
    'button',
    { type: 'button', class: 'bmd-search-clear', title: 'Clear', 'aria-label': 'Clear' },
    icon('x', 12),
  )
  const el = h('label', { class: 'bmd-search' }, icon('search', 13), input, clearBtn)
  const emit = debounce(() => opts.onChange(input.value.trim()), opts.delay ?? 120)
  const sync = () => el.toggleAttribute('data-filled', input.value !== '')
  on(input, 'input', () => {
    sync()
    emit()
  })
  on(input, 'keydown', (e) => {
    if (e.key === 'Escape' && input.value) {
      e.stopPropagation()
      api.set('')
    }
  })
  on(clearBtn, 'click', (e) => {
    e.preventDefault()
    api.set('')
    input.focus()
  })
  const api: SearchBox = {
    el,
    input,
    get value() {
      return input.value.trim()
    },
    set(value) {
      input.value = value
      sync()
      opts.onChange(value.trim())
    },
  }
  return api
}

export interface Segmented<T extends string> {
  el: HTMLDivElement
  value: T
  set(value: T): void
  setCount(value: T, count: number | null): void
}

export function segmented<T extends string>(opts: {
  items: Array<{ value: T; label: string }>
  value: T
  onChange: (value: T) => void
  label: string
}): Segmented<T> {
  let current = opts.value
  const buttons = new Map<T, HTMLButtonElement>()
  const counts = new Map<T, HTMLSpanElement>()
  const el = h('div', { class: 'bmd-segmented', role: 'radiogroup', 'aria-label': opts.label })
  for (const item of opts.items) {
    const count = h('span', { class: 'bmd-seg-count', hidden: true })
    const btn = h(
      'button',
      { type: 'button', role: 'radio', class: 'bmd-seg', 'data-value': item.value },
      item.label,
      count,
    )
    on(btn, 'click', () => {
      api.set(item.value)
      opts.onChange(item.value)
    })
    buttons.set(item.value, btn)
    counts.set(item.value, count)
    el.append(btn)
  }
  const api: Segmented<T> = {
    el,
    get value() {
      return current
    },
    set(value) {
      current = value
      for (const [v, b] of buttons) b.setAttribute('aria-checked', String(v === value))
    },
    setCount(value, count) {
      const c = counts.get(value)
      if (!c) return
      c.hidden = !count
      c.textContent = count ? (count > 999 ? '999+' : String(count)) : ''
    },
  }
  api.set(current)
  return api
}

export const emptyState = (iconName: IconName, title: string, hint?: string): HTMLDivElement =>
  h(
    'div',
    { class: 'bmd-empty' },
    h('div', { class: 'bmd-empty-icon' }, icon(iconName, 22)),
    h('div', { class: 'bmd-empty-title' }, title),
    hint ? h('div', { class: 'bmd-empty-hint' }, hint) : null,
  )

export const chip = (text: string, tone: 'ok' | 'warn' | 'error' | 'neutral' = 'neutral'): HTMLSpanElement =>
  h('span', { class: `bmd-chip bmd-chip-${tone}` }, text)

/* ------------------------------------------------------------------------------------------------ split view */

export interface SplitView {
  el: HTMLDivElement
  main: HTMLDivElement
  detail: HTMLDivElement
  readonly isOpen: boolean
  readonly isSide: boolean
  open(): void
  close(): void
  destroy(): void
}

/**
 * Master / detail: side by side when there is room (≥ `breakpoint` px), otherwise the detail slides over the list.
 * Measured on the element itself (not the viewport), so it adapts inside drawers and modals too.
 */
export function splitView(opts: { breakpoint?: number; onClose?: () => void } = {}): SplitView {
  const main = h('div', { class: 'bmd-split-main' })
  const detail = h('div', { class: 'bmd-split-detail', hidden: true })
  const el = h('div', { class: 'bmd-split' }, main, detail)
  let open = false
  const breakpoint = opts.breakpoint ?? 720
  const ro = new ResizeObserver(([entry]) => {
    const side = (entry?.contentRect.width ?? 0) >= breakpoint
    el.toggleAttribute('data-side', side)
  })
  ro.observe(el)
  return {
    el,
    main,
    detail,
    get isOpen() {
      return open
    },
    get isSide() {
      return el.hasAttribute('data-side')
    },
    open() {
      open = true
      detail.hidden = false
      el.toggleAttribute('data-open', true)
    },
    close() {
      if (!open) return
      open = false
      detail.hidden = true
      el.toggleAttribute('data-open', false)
      opts.onClose?.()
    },
    destroy() {
      ro.disconnect()
    },
  }
}

/** header row for a detail pane: back/close button + title + actions */
export function paneHeader(opts: {
  title: Node | string
  onClose: () => void
  actions?: Node[]
}): HTMLDivElement {
  return h(
    'div',
    { class: 'bmd-pane-header' },
    iconButton({ icon: 'x', title: 'Close', onClick: opts.onClose, class: 'bmd-pane-close' }),
    h('div', { class: 'bmd-pane-title' }, opts.title),
    ...(opts.actions ?? []),
  )
}

/** collapsible section */
export function section(
  title: string,
  body: Node,
  opts: { open?: boolean; actions?: Node[] } = {},
): HTMLDetailsElement {
  const summary = h(
    'summary',
    { class: 'bmd-section-title' },
    icon('chevronRight', 12),
    h('span', null, title),
  )
  if (opts.actions?.length) {
    const actions = h('span', { class: 'bmd-section-actions' }, ...opts.actions)
    on(actions, 'click', (e) => e.preventDefault())
    summary.append(actions)
  }
  return h(
    'details',
    { class: 'bmd-section', open: opts.open ?? true },
    summary,
    h('div', { class: 'bmd-section-body' }, body),
  )
}

/** two-column key/value table */
export function kvTable(rows: Array<[string, string | Node]>, empty = 'None'): HTMLElement {
  if (rows.length === 0) return h('div', { class: 'bmd-muted bmd-pad' }, empty)
  return h(
    'table',
    { class: 'bmd-kv' },
    h(
      'tbody',
      null,
      rows.map(([k, v]) => h('tr', null, h('th', null, k), h('td', null, v))),
    ),
  )
}
