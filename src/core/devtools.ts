import baseCss from '../styles/devtools.css?inline'
import type {
  BuiltinToolName,
  Devtools,
  DevtoolsEvents,
  DevtoolsOptions,
  Dock,
  NotifyTone,
  ResolvedTheme,
  SettingsSection,
  ThemeMode,
  ToolContext,
  ToolDefinition,
  ToolInstance,
} from '../types'
import { BUILTIN_TOOLS } from '../tools'
import { copyText, h, on } from './dom'
import { Emitter } from './emitter'
import { icon } from './icons'
import { clearAllPrefs, Prefs } from './prefs'
import { iconButton, setPressed } from './ui'

const DEFAULT_TOOLS: BuiltinToolName[] = ['console', 'elements', 'network', 'storage']
const THEME_ORDER: ThemeMode[] = ['system', 'light', 'dark']
const THEME_ICON = { system: 'monitor', light: 'sun', dark: 'moon' } as const
const LAUNCHER_SIZE = 44
const MARGIN = 16

interface ShellPrefs extends Record<string, unknown> {
  theme: ThemeMode
  dock: Dock
  sizeBottom: number
  sizeRight: number
  launcherX: number | null
  launcherY: number | null
}

interface MountedTool {
  def: ToolDefinition<any>
  el: HTMLDivElement
  tab: HTMLButtonElement
  badge: HTMLSpanElement
  badgeValue: number | null
  badgeTone: 'error' | 'warn' | 'neutral'
  instance: ToolInstance<any> | void
  cleanups: Array<() => void>
}

let current: DevtoolsImpl | undefined

/** the instance created by `createDevtools()`, if any */
export const getDevtools = (): Devtools | undefined => current

/**
 * Create the devtools (one per page). Call it early so console output and network requests are captured from the start.
 *
 * ```ts
 * const devtools = createDevtools()                       // floating launcher + bottom panel
 * const devtools = createDevtools({ container, inline: true }) // fill an element (drawer, modal…)
 * ```
 */
export function createDevtools(options: DevtoolsOptions = {}): Devtools {
  if (current) {
    console.warn('[bm-devtools] already created — call destroy() on the existing instance first')
    return current
  }
  current = new DevtoolsImpl(options)
  return current
}

class DevtoolsImpl implements Devtools {
  readonly version: string = __VERSION__
  readonly #inline: boolean
  readonly #prefs: Prefs<ShellPrefs>
  readonly #events = new Emitter<DevtoolsEvents>()
  readonly #tools = new Map<string, MountedTool>()
  readonly #settings: SettingsSection[] = []
  readonly #cleanups: Array<() => void> = []
  readonly #themeListeners = new Set<(t: ResolvedTheme) => void>()

  readonly #host: HTMLElement
  readonly #shadow: ShadowRoot
  readonly #root: HTMLDivElement
  readonly #panel: HTMLDivElement
  readonly #tabs: HTMLDivElement
  readonly #body: HTMLDivElement
  readonly #toasts: HTMLDivElement
  readonly #launcher: HTMLButtonElement | undefined
  readonly #launcherDot: HTMLSpanElement
  readonly #themeBtn: HTMLButtonElement
  readonly #settingsBtn: HTMLButtonElement
  readonly #dockBtn: HTMLButtonElement | undefined
  #sheet: HTMLDivElement | undefined

  #visible = false
  #selected: string | undefined
  #theme: ResolvedTheme = 'light'
  #destroyed = false
  readonly #media = window.matchMedia?.('(prefers-color-scheme: dark)')

  constructor(opts: DevtoolsOptions) {
    this.#inline = !!(opts.inline && opts.container)
    this.#prefs = new Prefs<ShellPrefs>('shell', {
      theme: 'system',
      dock: 'bottom',
      sizeBottom: 50,
      sizeRight: 40,
      launcherX: null,
      launcherY: null,
    })
    if (opts.theme) this.#prefs.set('theme', opts.theme)
    if (opts.dock) this.#prefs.set('dock', opts.dock)

    // ---------------------------------------------------------------- host + shadow root
    this.#host = h('div', { id: 'bm-devtools', class: '__chobitsu-hide__', 'data-bm-devtools': '' })
    if (this.#inline) {
      this.#host.style.cssText = 'display:block;width:100%;height:100%'
      opts.container!.appendChild(this.#host)
    } else {
      ;(opts.container ?? document.documentElement).appendChild(this.#host)
    }
    this.#shadow = this.#host.attachShadow({ mode: 'open' })
    this.addStyle(baseCss)

    // ---------------------------------------------------------------- DOM
    this.#tabs = h('div', { class: 'bmd-tabs', role: 'tablist', 'aria-label': 'Tools' })
    this.#body = h('div', { class: 'bmd-body' })
    this.#toasts = h('div', { class: 'bmd-toasts', role: 'status', 'aria-live': 'polite' })

    this.#themeBtn = iconButton({ icon: 'monitor', title: 'Theme', onClick: () => this.#cycleTheme() })
    this.#settingsBtn = iconButton({
      icon: 'settings',
      title: 'Settings',
      pressed: false,
      onClick: () => this.#toggleSettings(),
    })
    const actions = h('div', { class: 'bmd-header-actions' }, this.#themeBtn, this.#settingsBtn)
    if (!this.#inline) {
      this.#dockBtn = iconButton({
        icon: 'dockRight',
        title: 'Dock to right',
        onClick: () => this.#toggleDock(),
      })
      actions.append(this.#dockBtn, iconButton({ icon: 'x', title: 'Close', onClick: () => this.hide() }))
    }

    const header = h(
      'div',
      { class: 'bmd-header' },
      h('div', { class: 'bmd-brand' }, icon('logo', 14)),
      this.#tabs,
      actions,
    )
    this.#panel = h(
      'div',
      { class: 'bmd-panel', role: 'dialog', 'aria-label': 'Developer tools' },
      this.#inline ? null : this.#createResizer(),
      header,
      this.#body,
      this.#toasts,
    )

    this.#launcherDot = h('span', { class: 'bmd-launcher-dot', hidden: true })
    if (!this.#inline && opts.launcher !== false) this.#launcher = this.#createLauncher()

    this.#root = h('div', { class: 'bmd-root' }, this.#panel, this.#launcher)
    if (this.#inline) this.#root.toggleAttribute('data-inline', true)
    if (opts.accent) this.#root.style.setProperty('--bmd-accent', opts.accent)
    if (opts.zIndex !== undefined) this.#root.style.setProperty('--bmd-z', String(opts.zIndex))
    this.#shadow.appendChild(this.#root)

    // ---------------------------------------------------------------- state
    this.#applyTheme()
    this.#applyDock()
    this.#cleanups.push(this.#prefs.watch('theme', () => this.#applyTheme()))
    if (this.#media) this.#cleanups.push(on(this.#media, 'change', () => this.#applyTheme()))
    this.#cleanups.push(on(this.#root, 'keydown', (e) => this.#onKeydown(e)))
    if (opts.hotkey) this.#cleanups.push(bindHotkey(opts.hotkey, () => this.toggle()))

    for (const tool of opts.tools ?? DEFAULT_TOOLS) this.add(tool)
    const first =
      opts.defaultTool && this.#tools.has(opts.defaultTool)
        ? opts.defaultTool
        : this.#tools.keys().next().value
    if (first) this.select(first)

    if (this.#inline || opts.open) this.show()
  }

  /* ================================================================ public API */

  get visible(): boolean {
    return this.#visible
  }

  get theme(): ResolvedTheme {
    return this.#theme
  }

  get selected(): string | undefined {
    return this.#selected
  }

  show(tool?: string): Devtools {
    if (tool) this.select(tool)
    if (this.#visible) return this
    this.#visible = true
    this.#root.toggleAttribute('data-open', true)
    const t = this.#selected ? this.#tools.get(this.#selected) : undefined
    t?.instance?.onShow?.()
    this.#events.emit('show')
    return this
  }

  hide(): Devtools {
    if (!this.#visible || this.#inline) return this
    this.#visible = false
    this.#root.toggleAttribute('data-open', false)
    const t = this.#selected ? this.#tools.get(this.#selected) : undefined
    t?.instance?.onHide?.()
    this.#events.emit('hide')
    return this
  }

  toggle(): Devtools {
    return this.#visible ? this.hide() : this.show()
  }

  select(name: string): Devtools {
    const next = this.#tools.get(name)
    if (!next) {
      console.warn(`[bm-devtools] unknown tool "${name}"`)
      return this
    }
    this.#closeSettings()
    const previous = this.#selected
    if (previous === name) return this
    const prev = previous ? this.#tools.get(previous) : undefined
    if (prev) {
      prev.el.hidden = true
      prev.tab.setAttribute('aria-selected', 'false')
      prev.tab.tabIndex = -1
      if (this.#visible) prev.instance?.onHide?.()
    }
    this.#selected = name
    next.el.hidden = false
    next.tab.setAttribute('aria-selected', 'true')
    next.tab.tabIndex = 0
    next.tab.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    if (this.#visible) next.instance?.onShow?.()
    this.#events.emit('select', name, previous)
    return this
  }

  add(tool: ToolDefinition<any> | BuiltinToolName): Devtools {
    const def = typeof tool === 'string' ? BUILTIN_TOOLS[tool] : tool
    if (!def) {
      console.warn(`[bm-devtools] unknown built-in tool "${String(tool)}"`)
      return this
    }
    if (this.#tools.has(def.name)) {
      console.warn(`[bm-devtools] tool "${def.name}" already exists`)
      return this
    }
    const badge = h('span', { class: 'bmd-badge', hidden: true })
    const title = def.title ?? def.name
    const tab = h(
      'button',
      {
        type: 'button',
        role: 'tab',
        class: 'bmd-tab',
        'aria-selected': 'false',
        tabindex: '-1',
        title,
        'data-tool': def.name,
      },
      icon(def.icon ?? 'code', 15),
      h('span', { class: 'bmd-tab-label' }, title),
      badge,
    )
    on(tab, 'click', () => this.select(def.name))
    const el = h('div', { class: 'bmd-tool', role: 'tabpanel', 'data-tool': def.name, hidden: true })
    this.#tabs.append(tab)
    this.#body.append(el)

    const mounted: MountedTool = {
      def,
      el,
      tab,
      badge,
      badgeValue: null,
      badgeTone: 'neutral',
      instance: undefined,
      cleanups: [],
    }
    this.#tools.set(def.name, mounted)
    try {
      mounted.instance = def.mount(el, this.#context(mounted))
    } catch (err) {
      console.error(`[bm-devtools] failed to mount tool "${def.name}"`, err)
    }
    if (!this.#selected) this.select(def.name)
    return this
  }

  remove(name: string): Devtools {
    const t = this.#tools.get(name)
    if (!t) return this
    for (const fn of t.cleanups) fn()
    try {
      t.instance?.destroy?.()
    } catch (err) {
      console.error(err)
    }
    t.tab.remove()
    t.el.remove()
    this.#tools.delete(name)
    this.#syncLauncherDot()
    if (this.#selected === name) {
      this.#selected = undefined
      const next = this.#tools.keys().next().value
      if (next) this.select(next)
    }
    return this
  }

  get(name: string): any {
    return this.#tools.get(name)?.instance?.api
  }

  setTheme(theme: ThemeMode): Devtools {
    this.#prefs.set('theme', theme)
    return this
  }

  notify(message: string, tone: NotifyTone = 'success'): void {
    const toast = h(
      'div',
      { class: 'bmd-toast', 'data-tone': tone },
      icon(tone === 'success' ? 'check' : tone === 'error' ? 'alert' : 'info', 14),
      message,
    )
    this.#toasts.append(toast)
    setTimeout(() => {
      toast.toggleAttribute('data-leaving', true)
      setTimeout(() => toast.remove(), 220)
    }, 1600)
  }

  on<K extends keyof DevtoolsEvents>(event: K, handler: (...args: DevtoolsEvents[K]) => void): () => void {
    return this.#events.on(event, handler)
  }

  destroy(): void {
    if (this.#destroyed) return
    this.#destroyed = true
    for (const name of [...this.#tools.keys()].reverse()) this.remove(name)
    for (const fn of this.#cleanups) fn()
    this.#themeListeners.clear()
    this.#host.remove()
    this.#events.emit('destroy')
    this.#events.removeAll()
    if (current === this) current = undefined
  }

  /** used by tools: add a stylesheet to the shadow root */
  addStyle(css: string): () => void {
    const el = h('style', null, css)
    this.#shadow.insertBefore(el, this.#root ?? null)
    return () => el.remove()
  }

  /* ================================================================ tool context */

  #context(tool: MountedTool): ToolContext {
    const theme = () => this.#theme
    const inline = this.#inline
    const themeListeners = this.#themeListeners
    return {
      devtools: this,
      get theme() {
        return theme()
      },
      inline,
      onThemeChange(cb) {
        themeListeners.add(cb)
        const off = () => themeListeners.delete(cb)
        tool.cleanups.push(off)
        return off
      },
      notify: (message, tone) => this.notify(message, tone),
      copy: async (text, message = 'Copied to clipboard') => {
        await copyText(text)
        this.notify(message)
      },
      prefs: (defaults) => new Prefs(`tool:${tool.def.name}`, defaults),
      addSettings: (section) => {
        this.#settings.push(section)
        const off = () => {
          const i = this.#settings.indexOf(section)
          if (i >= 0) this.#settings.splice(i, 1)
        }
        tool.cleanups.push(off)
        return off
      },
      setBadge: (value, tone = 'neutral') => {
        tool.badgeValue = value
        tool.badgeTone = tone
        tool.badge.hidden = !value
        tool.badge.textContent = value ? (value > 99 ? '99+' : String(value)) : ''
        tool.badge.dataset.tone = tone
        this.#syncLauncherDot()
      },
      addStyle: (css) => {
        const off = this.addStyle(css)
        tool.cleanups.push(off)
        return off
      },
      isOwnElement: (node) => isInside(node, this.#host),
    }
  }

  /* ================================================================ theme & dock */

  #applyTheme(): void {
    const mode = this.#prefs.get('theme')
    const theme: ResolvedTheme = mode === 'system' ? (this.#media?.matches ? 'dark' : 'light') : mode
    this.#themeBtn.replaceChildren(icon(THEME_ICON[mode]))
    this.#themeBtn.title = `Theme: ${mode}`
    if (theme === this.#theme && this.#root.dataset.theme) return
    this.#theme = theme
    this.#root.dataset.theme = theme
    for (const cb of this.#themeListeners) cb(theme)
    this.#events.emit('theme', theme)
  }

  #cycleTheme(): void {
    const mode = this.#prefs.get('theme')
    this.#prefs.set('theme', THEME_ORDER[(THEME_ORDER.indexOf(mode) + 1) % THEME_ORDER.length]!)
  }

  #applyDock(): void {
    if (this.#inline) return
    const dock = this.#prefs.get('dock')
    this.#root.dataset.dock = dock
    this.#root.style.setProperty(
      '--bmd-size',
      `${dock === 'bottom' ? this.#prefs.get('sizeBottom') : this.#prefs.get('sizeRight')}%`,
    )
    if (this.#dockBtn) {
      this.#dockBtn.replaceChildren(icon(dock === 'bottom' ? 'dockRight' : 'dockBottom'))
      this.#dockBtn.title = dock === 'bottom' ? 'Dock to right' : 'Dock to bottom'
      this.#dockBtn.setAttribute('aria-label', this.#dockBtn.title)
    }
  }

  #toggleDock(): void {
    this.#prefs.set('dock', this.#prefs.get('dock') === 'bottom' ? 'right' : 'bottom')
    this.#applyDock()
  }

  #createResizer(): HTMLDivElement {
    const resizer = h('div', { class: 'bmd-resizer', 'aria-hidden': 'true' })
    on(resizer, 'pointerdown', (e) => {
      e.preventDefault()
      resizer.setPointerCapture(e.pointerId)
      this.#root.toggleAttribute('data-resizing', true)
      const dock = this.#prefs.get('dock')
      const move = (ev: PointerEvent) => {
        const pct =
          dock === 'bottom'
            ? ((window.innerHeight - ev.clientY) / window.innerHeight) * 100
            : ((window.innerWidth - ev.clientX) / window.innerWidth) * 100
        const size = Math.round(Math.min(100, Math.max(20, pct)) * 10) / 10
        this.#prefs.set(dock === 'bottom' ? 'sizeBottom' : 'sizeRight', size)
        this.#root.style.setProperty('--bmd-size', `${size}%`)
      }
      const up = () => {
        this.#root.toggleAttribute('data-resizing', false)
        resizer.removeEventListener('pointermove', move)
        resizer.removeEventListener('pointerup', up)
        resizer.removeEventListener('pointercancel', up)
      }
      resizer.addEventListener('pointermove', move)
      resizer.addEventListener('pointerup', up)
      resizer.addEventListener('pointercancel', up)
    })
    return resizer
  }

  /* ================================================================ launcher */

  #createLauncher(): HTMLButtonElement {
    const btn = h(
      'button',
      { type: 'button', class: 'bmd-launcher', title: 'Open DevTools', 'aria-label': 'Open DevTools' },
      icon('logo', 20),
      this.#launcherDot,
    )
    const place = (x: number, y: number) => {
      const cx = Math.min(Math.max(0, x), window.innerWidth - LAUNCHER_SIZE)
      const cy = Math.min(Math.max(0, y), window.innerHeight - LAUNCHER_SIZE)
      btn.style.left = `${cx}px`
      btn.style.top = `${cy}px`
      return [cx, cy] as const
    }
    const restore = () =>
      place(
        this.#prefs.get('launcherX') ?? window.innerWidth - LAUNCHER_SIZE - MARGIN,
        this.#prefs.get('launcherY') ?? window.innerHeight - LAUNCHER_SIZE - MARGIN - 48,
      )
    restore()
    this.#cleanups.push(on(window, 'resize', restore))

    let start: { x: number; y: number; left: number; top: number } | undefined
    let moved = false
    on(btn, 'pointerdown', (e) => {
      if (e.button !== 0) return
      btn.setPointerCapture(e.pointerId)
      start = { x: e.clientX, y: e.clientY, left: btn.offsetLeft, top: btn.offsetTop }
      moved = false
    })
    on(btn, 'pointermove', (e) => {
      if (!start) return
      const dx = e.clientX - start.x
      const dy = e.clientY - start.y
      if (!moved && Math.hypot(dx, dy) < 4) return
      moved = true
      btn.toggleAttribute('data-dragging', true)
      place(start.left + dx, start.top + dy)
    })
    const end = () => {
      if (!start) return
      start = undefined
      btn.toggleAttribute('data-dragging', false)
      if (moved) {
        this.#prefs.set('launcherX', btn.offsetLeft)
        this.#prefs.set('launcherY', btn.offsetTop)
      }
    }
    on(btn, 'pointerup', end)
    on(btn, 'pointercancel', end)
    on(btn, 'click', () => {
      if (!moved) this.toggle()
    })
    return btn
  }

  #syncLauncherDot(): void {
    let errors = 0
    for (const t of this.#tools.values()) if (t.badgeTone === 'error' && t.badgeValue) errors += t.badgeValue
    this.#launcherDot.hidden = errors === 0
    this.#launcherDot.textContent = errors > 99 ? '99+' : String(errors)
  }

  /* ================================================================ settings */

  #toggleSettings(): void {
    if (this.#sheet) this.#closeSettings()
    else this.#openSettings()
  }

  #closeSettings(): void {
    this.#sheet?.remove()
    this.#sheet = undefined
    setPressed(this.#settingsBtn, false)
  }

  #openSettings(): void {
    const appearance: SettingsSection = {
      title: 'Appearance',
      items: [
        {
          type: 'select',
          label: 'Theme',
          options: [
            { value: 'system', label: 'System' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ],
          get: () => this.#prefs.get('theme'),
          set: (v) => this.setTheme(v as ThemeMode),
        },
      ],
    }
    if (!this.#inline) {
      appearance.items.push({
        type: 'select',
        label: 'Dock',
        options: [
          { value: 'bottom', label: 'Bottom' },
          { value: 'right', label: 'Right' },
        ],
        get: () => this.#prefs.get('dock'),
        set: (v) => {
          this.#prefs.set('dock', v as Dock)
          this.#applyDock()
        },
      })
    }
    const reset: SettingsSection = {
      title: 'Reset',
      items: [
        {
          type: 'button',
          label: 'Restore defaults',
          description: 'Clears every saved bm-devtools preference and reloads the page',
          action: 'Reset & reload',
          tone: 'danger',
          onClick: () => {
            clearAllPrefs()
            location.reload()
          },
        },
      ],
    }

    const inner = h('div', { class: 'bmd-settings-inner' })
    for (const s of [appearance, ...this.#settings, reset]) inner.append(renderSection(s))
    inner.append(h('div', { class: 'bmd-about' }, `bm-devtools v${this.version}`))

    this.#sheet = h(
      'div',
      { class: 'bmd-sheet', role: 'region', 'aria-label': 'Settings' },
      h(
        'div',
        { class: 'bmd-pane-header' },
        h('div', { class: 'bmd-pane-title' }, icon('settings', 15), 'Settings'),
        iconButton({ icon: 'x', title: 'Close settings', onClick: () => this.#closeSettings() }),
      ),
      h('div', { class: 'bmd-settings' }, inner),
    )
    this.#body.append(this.#sheet)
    setPressed(this.#settingsBtn, true)
  }

  #onKeydown(e: KeyboardEvent): void {
    if (e.key === 'Escape' && this.#sheet) {
      e.stopPropagation()
      this.#closeSettings()
      return
    }
    // ←/→ between tabs (WAI-ARIA tabs pattern)
    const target = e.composedPath()[0] as HTMLElement | undefined
    if (target?.getAttribute?.('role') !== 'tab' || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    const names = [...this.#tools.keys()]
    const i = names.indexOf(this.#selected ?? '')
    const next = names[(i + (e.key === 'ArrowRight' ? 1 : -1) + names.length) % names.length]
    if (next) {
      this.select(next)
      this.#tools.get(next)?.tab.focus()
    }
  }
}

/* ================================================================== helpers */

function renderSection(section: SettingsSection): HTMLElement {
  const card = h('div', { class: 'bmd-settings-card' })
  for (const item of section.items) {
    const text = h(
      'div',
      { class: 'bmd-setting-text' },
      h('div', { class: 'bmd-setting-label' }, item.label),
      item.description ? h('div', { class: 'bmd-setting-desc' }, item.description) : null,
    )
    let control: HTMLElement
    if (item.type === 'switch') {
      const input = h('input', {
        type: 'checkbox',
        class: 'bmd-switch',
        role: 'switch',
        'aria-label': item.label,
      })
      input.checked = item.get()
      on(input, 'change', () => item.set(input.checked))
      control = input
      const row = h('label', { class: 'bmd-setting' }, text, control)
      card.append(row)
      continue
    }
    if (item.type === 'select') {
      const select = h(
        'select',
        { class: 'bmd-select', 'aria-label': item.label },
        item.options.map((o) => h('option', { value: o.value }, o.label)),
      )
      select.value = item.get()
      on(select, 'change', () => item.set(select.value))
      control = select
    } else {
      control = h('button', { type: 'button', class: 'bmd-btn', 'data-tone': item.tone }, item.action)
      on(control, 'click', () => item.onClick())
    }
    card.append(h('div', { class: 'bmd-setting' }, text, control))
  }
  return h('section', { class: 'bmd-settings-group' }, h('h3', null, section.title), card)
}

function isInside(node: Node | null, host: HTMLElement): boolean {
  let n: Node | null = node
  while (n) {
    if (n === host) return true
    n = n.parentNode ?? (n instanceof ShadowRoot ? n.host : null)
  }
  return false
}

const IS_MAC =
  typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent)

/** `'ctrl+shift+d'`, `'mod+k'`, `'alt+\`'` */
export function bindHotkey(combo: string, handler: () => void): () => void {
  const parts = combo
    .toLowerCase()
    .split('+')
    .map((p) => p.trim())
  const key = parts.pop() ?? ''
  const want = {
    ctrl: parts.includes('ctrl') || (!IS_MAC && parts.includes('mod')),
    meta: parts.includes('meta') || parts.includes('cmd') || (IS_MAC && parts.includes('mod')),
    shift: parts.includes('shift'),
    alt: parts.includes('alt') || parts.includes('option'),
  }
  return on(
    window,
    'keydown',
    (e: KeyboardEvent) => {
      const pressed = e.key.toLowerCase()
      const codeKey = e.code.startsWith('Key')
        ? e.code.slice(3).toLowerCase()
        : e.code === 'Backquote'
          ? '`'
          : pressed
      if (
        (pressed === key || codeKey === key) &&
        e.ctrlKey === want.ctrl &&
        e.metaKey === want.meta &&
        e.shiftKey === want.shift &&
        e.altKey === want.alt
      ) {
        e.preventDefault()
        handler()
      }
    },
    true,
  )
}
