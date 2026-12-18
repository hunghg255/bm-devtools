import type { Prefs } from './core/prefs'

export type ThemeMode = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'
export type Dock = 'bottom' | 'right'
export type BuiltinToolName = 'console' | 'elements' | 'network' | 'storage'

export interface DevtoolsOptions {
  /**
   * Where to render. Omitted ⇒ a fixed overlay on top of the page (with a floating launcher button).
   * With `inline: true` the panel fills this element instead (put it in a drawer, a modal, a split pane…).
   */
  container?: HTMLElement
  /** render inside `container`, filling it — no launcher, no dock / close buttons. Default `false` */
  inline?: boolean
  /** built-in tools by name and/or custom tools from `defineTool()`. Default: all four built-ins */
  tools?: Array<BuiltinToolName | ToolDefinition<any>>
  /** tool selected first. Default: the first one */
  defaultTool?: string
  /** colour scheme. Default `'system'` (persisted when changed from the UI) */
  theme?: ThemeMode
  /** accent colour (any CSS colour). Default blue */
  accent?: string
  /** overlay mode: open the panel right away. Default `false` (`true` when `inline`) */
  open?: boolean
  /** overlay mode: show the floating launcher button. Default `true` */
  launcher?: boolean
  /** overlay mode: where the panel sits. Default `'bottom'` (persisted) */
  dock?: Dock
  /** keyboard shortcut toggling the panel, e.g. `'ctrl+shift+d'`, `'mod+\`'` (`mod` = ⌘ on macOS, Ctrl elsewhere). Default: none */
  hotkey?: string
  /** overlay mode z-index. Default `2147483000` */
  zIndex?: number
}

export interface DevtoolsEvents {
  show: []
  hide: []
  /** `(name, previous)` */
  select: [name: string, previous: string | undefined]
  theme: [theme: ResolvedTheme]
  destroy: []
}

export interface Devtools {
  readonly version: string
  readonly visible: boolean
  readonly theme: ResolvedTheme
  /** open the panel (and optionally switch to a tool) */
  show(tool?: string): Devtools
  hide(): Devtools
  toggle(): Devtools
  /** switch tool without changing visibility */
  select(tool: string): Devtools
  /** name of the selected tool */
  readonly selected: string | undefined
  /** register a tool at runtime */
  add(tool: ToolDefinition<any> | BuiltinToolName): Devtools
  remove(name: string): Devtools
  /** the API a tool exposes, e.g. `get('console')?.log('hi')` */
  get<K extends keyof BuiltinToolApis>(name: K): BuiltinToolApis[K] | undefined
  get<T = unknown>(name: string): T | undefined
  setTheme(theme: ThemeMode): Devtools
  /** transient message at the top of the panel */
  notify(message: string, tone?: NotifyTone): void
  on<K extends keyof DevtoolsEvents>(event: K, handler: (...args: DevtoolsEvents[K]) => void): () => void
  /** remove everything and restore patched globals (console, EventTarget…) */
  destroy(): void
}

export type NotifyTone = 'success' | 'error' | 'info'

/* ------------------------------------------------------------------------------------------------ tools */

export interface ToolContext {
  readonly devtools: Devtools
  readonly theme: ResolvedTheme
  /** rendered inside a host element (`inline: true`) rather than as an overlay */
  readonly inline: boolean
  onThemeChange(cb: (theme: ResolvedTheme) => void): () => void
  notify(message: string, tone?: NotifyTone): void
  /** copy to clipboard + toast */
  copy(text: string, message?: string): Promise<void>
  /** persisted preferences, namespaced by tool */
  prefs<T extends Record<string, unknown>>(defaults: T): Prefs<T>
  /** contribute a section to the Settings sheet; returns remover */
  addSettings(section: SettingsSection): () => void
  /** number shown on the tool's tab (null hides it) */
  setBadge(value: number | null, tone?: 'error' | 'warn' | 'neutral'): void
  /** inject CSS into the devtools' shadow root */
  addStyle(css: string): () => void
  /** true when the element belongs to the devtools UI itself */
  isOwnElement(node: Node | null): boolean
}

export interface ToolInstance<Api = unknown> {
  /** public API returned by `devtools.get(name)` */
  api?: Api
  /** tab became visible */
  onShow?(): void
  onHide?(): void
  destroy?(): void
}

export interface ToolDefinition<Api = unknown> {
  /** unique id, used by `show(name)` / `get(name)` */
  name: string
  /** tab label. Default: `name` */
  title?: string
  /** an `IconName` or raw `<svg>` markup */
  icon?: string
  mount(el: HTMLElement, ctx: ToolContext): ToolInstance<Api> | void
}

/* ------------------------------------------------------------------------------------------------ settings */

export type SettingItem =
  | { type: 'switch'; label: string; description?: string; get(): boolean; set(v: boolean): void }
  | {
      type: 'select'
      label: string
      description?: string
      options: Array<{ value: string; label: string }>
      get(): string
      set(v: string): void
    }
  | { type: 'button'; label: string; description?: string; action: string; tone?: 'danger'; onClick(): void }

export interface SettingsSection {
  title: string
  items: SettingItem[]
}

/* ------------------------------------------------------------------------------------------------ built-in APIs */

export interface ConsoleApi {
  log(...args: unknown[]): void
  info(...args: unknown[]): void
  warn(...args: unknown[]): void
  error(...args: unknown[]): void
  debug(...args: unknown[]): void
  dir(value: unknown): void
  table(...args: unknown[]): void
  /** render trusted HTML as a log line */
  html(html: string): void
  clear(): void
  /** run JS in the page and log the result */
  evaluate(code: string): void
  /** filter visible logs by text / RegExp / predicate; '' clears */
  filter(filter: string | RegExp | ((log: unknown) => boolean)): void
  /** expose a variable to code typed in the console prompt */
  setGlobal(name: string, value: unknown): void
}

export interface NetworkRequest {
  id: string
  url: string
  name: string
  method: string
  status: number | 'pending'
  type: string
  subType: string
  size: number
  startTime: number
  time: number
  failed: boolean
  done: boolean
  requestHeaders: Record<string, string>
  responseHeaders: Record<string, string>
  requestBody?: string
  responseBody: string
}

export interface NetworkApi {
  clear(): void
  requests(): NetworkRequest[]
  /** pause / resume recording */
  record(on: boolean): void
}

export interface ElementsApi {
  /** select a node in the tree and show its details */
  select(node: Node): void
  /** start / stop picking an element on the page */
  inspect(on?: boolean): void
}

export interface StorageApi {
  refresh(): void
}

export interface BuiltinToolApis {
  console: ConsoleApi
  network: NetworkApi
  elements: ElementsApi
  storage: StorageApi
}
