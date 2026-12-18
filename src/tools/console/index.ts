import { h, on } from '../../core/dom'
import { icon } from '../../core/icons'
import { inspect, isPrimitive, preview, primitive, toText } from '../../core/inspect'
import { divider, iconButton, searchBox, segmented } from '../../core/ui'
import type { ConsoleApi, ToolDefinition } from '../../types'
import css from './console.css?inline'

const METHODS = [
  'log',
  'info',
  'warn',
  'error',
  'debug',
  'dir',
  'table',
  'clear',
  'group',
  'groupCollapsed',
  'groupEnd',
  'count',
  'countReset',
  'time',
  'timeLog',
  'timeEnd',
  'assert',
] as const
type Method = (typeof METHODS)[number]
type Level = 'all' | 'info' | 'warning' | 'error'
type Kind = 'log' | 'info' | 'warn' | 'error' | 'debug' | 'input' | 'output'
const LEVEL_OF: Record<Kind, Exclude<Level, 'all'> | 'verbose'> = {
  log: 'info',
  info: 'info',
  input: 'info',
  output: 'info',
  debug: 'verbose',
  warn: 'warning',
  error: 'error',
}
const LINE_ICON: Partial<Record<Kind, string>> = {
  warn: 'alert',
  error: 'ban',
  input: 'chevronRight',
  output: 'chevronLeft',
}
const HISTORY_MAX = 50
/** lines kept in the DOM while following the tail */
const WINDOW = 120

type Prefs = {
  overrideConsole: boolean
  catchGlobalErrors: boolean
  jsExecution: boolean
  openOnError: boolean
  maxLogs: string
  history: string[]
}

interface Rec {
  kind: Kind
  args: unknown[]
  render(): Node[]
  /** plain text for filtering — computed on demand */
  text?: string
  count: number
  depth: number
  parent?: Rec
  /** set on group headers */
  open?: boolean
  el?: HTMLElement
}

const cell = (r: unknown, c: string): Node | string => {
  if (c === 'Value') return isPrimitive(r) ? primitive(r) : ''
  if (isPrimitive(r) || !(c in (r as object))) return ''
  return preview((r as Record<string, unknown>)[c])
}

const sameArgs = (a: unknown[], b: unknown[]) =>
  a.length === b.length && a.every((v, i) => isPrimitive(v) && Object.is(v, b[i]))

const label = (args: unknown[]) => (args[0] === undefined ? 'default' : String(args[0]))

export const consoleTool: ToolDefinition<ConsoleApi> = {
  name: 'console',
  title: 'Console',
  icon: 'terminal',
  mount(el, ctx) {
    ctx.addStyle(css)
    const prefs = ctx.prefs<Prefs>({
      overrideConsole: true,
      catchGlobalErrors: true,
      jsExecution: true,
      openOnError: false,
      maxLogs: '1000',
      history: [],
    })

    /* ---------------------------------------------------------------- layout */
    const logsEl = h('div', { class: 'bmd-logs', role: 'log' })
    const counts = { info: 0, warning: 0, error: 0 }
    let level: Level = 'all'
    let filter: string | RegExp | ((entry: { type: string; args: unknown[] }) => boolean) = ''

    const levels = segmented<Level>({
      label: 'Log level',
      value: 'all',
      items: [
        { value: 'all', label: 'All' },
        { value: 'info', label: 'Info' },
        { value: 'warning', label: 'Warnings' },
        { value: 'error', label: 'Errors' },
      ],
      onChange: (v) => {
        level = v
        rebuild()
      },
    })
    const search = searchBox({
      placeholder: 'Filter logs',
      onChange: (v) => {
        filter = v
        rebuild()
      },
    })
    const input = h('textarea', {
      class: 'bmd-prompt-input',
      rows: '1',
      spellcheck: 'false',
      autocapitalize: 'off',
      autocomplete: 'off',
      placeholder: 'Run JavaScript…',
      title: 'Enter to run · Shift+Enter for a new line · ↑/↓ history',
      'aria-label': 'JavaScript to evaluate',
    })
    const prompt = h(
      'div',
      { class: 'bmd-prompt' },
      h('span', { class: 'bmd-prompt-caret' }, icon('chevronRight', 14)),
      input,
      iconButton({ icon: 'play', title: 'Run (Enter)', class: 'bmd-prompt-run', onClick: () => run() }),
    )
    el.append(
      h(
        'div',
        { class: 'bmd-toolbar', role: 'toolbar' },
        iconButton({ icon: 'ban', title: 'Clear console (Ctrl+L)', onClick: () => api.clear() }),
        divider(),
        levels.el,
        search.el,
      ),
      logsEl,
      prompt,
    )

    /* ---------------------------------------------------------------- model + rendering
     * console.* only stores a record (cheap, never touches the DOM). Lines are built lazily, in one batch
     * per frame, only while the panel is visible — and only the newest WINDOW lines are in the DOM;
     * scrolling up renders older ones on demand. */
    let records: Rec[] = []
    /** records that pass the level / text filter and are not inside a collapsed group */
    let shown: Rec[] = []
    /** shown[start, end) are in the DOM */
    let start = 0
    let end = 0
    let active = false
    let queued = false
    let stick = true
    const stack: Rec[] = []
    const counters = new Map<string, number>()
    const timers = new Map<string, number>()
    const globals = new Map<string, unknown>()

    const onNode = (node: Node) => {
      const elements = ctx.devtools.get('elements')
      if (!elements) return
      ctx.devtools.select('elements')
      elements.select(node)
    }

    const textOf = (r: Rec) => (r.text ??= r.args.map(toText).join(' '))
    const matches = (r: Rec) => {
      if (level !== 'all' && LEVEL_OF[r.kind] !== level) return false
      if (!filter) return true
      if (typeof filter === 'string') return textOf(r).toLowerCase().includes(filter.toLowerCase())
      if (filter instanceof RegExp) return filter.test(textOf(r))
      return filter({ type: r.kind, args: r.args })
    }
    const isShown = (r: Rec) => {
      for (let p = r.parent; p; p = p.parent) if (!p.open) return false
      return matches(r)
    }

    /** printf-style formatting: %s %d %i %f %o %O %c */
    const format = (args: unknown[]): Node[] => {
      const out: Node[] = []
      let rest = args
      if (typeof args[0] === 'string' && args.length > 1 && /%[sdifoOc%]/.test(args[0])) {
        const fmt = args[0]
        rest = args.slice(1)
        let style = ''
        let seg = h('span')
        const flushSeg = () => {
          if (seg.textContent) out.push(seg)
          seg = h('span', style ? { style } : null)
        }
        let last = 0
        for (const m of fmt.matchAll(/%([sdifoOc%])/g)) {
          seg.append(fmt.slice(last, m.index))
          last = (m.index ?? 0) + m[0].length
          const t = m[1]
          if (t === '%') seg.append('%')
          else if (!rest.length) seg.append(m[0])
          else {
            const arg = rest.shift()
            if (t === 's') seg.append(typeof arg === 'string' ? arg : toText(arg))
            else if (t === 'd' || t === 'i') seg.append(String(Number.parseInt(String(arg), 10)))
            else if (t === 'f') seg.append(String(Number.parseFloat(String(arg))))
            else if (t === 'c') {
              style = String(arg)
              flushSeg()
            } else {
              flushSeg()
              out.push(inspect(arg, { onNode }))
            }
          }
        }
        seg.append(fmt.slice(last))
        flushSeg()
      }
      for (const arg of rest) {
        if (out.length) out.push(document.createTextNode(' '))
        if (typeof arg === 'string') out.push(primitive(arg, true))
        else if (arg instanceof Error) out.push(h('span', { class: 'bmd-v-stack' }, arg.stack ?? String(arg)))
        else out.push(inspect(arg, { onNode }))
      }
      return out
    }

    const lineOf = (r: Rec): HTMLElement => {
      if (r.el) return r.el
      const isGroup = r.open !== undefined
      const ic = LINE_ICON[r.kind]
      const line = h(
        'div',
        {
          class: `bmd-log bmd-log-${r.kind}${isGroup ? ' bmd-log-group' : ''}`,
          style: r.depth ? `--depth:${r.depth}` : undefined,
          'data-open': r.open,
        },
        h(
          'span',
          { class: 'bmd-log-icon' },
          isGroup ? h('span', { class: 'bmd-ov-arrow' }) : ic ? icon(ic, 12) : null,
        ),
        h('div', { class: 'bmd-log-body' }, r.render()),
        r.count > 1 ? h('span', { class: 'bmd-log-count' }, String(r.count)) : null,
      )
      if (isGroup) on(line, 'click', () => toggleGroup(r))
      return (r.el = line)
    }
    const release = (r: Rec) => {
      r.el?.remove()
      r.el = undefined
    }

    /** append what is pending; while following the tail keep at most WINDOW lines */
    const flush = () => {
      queued = false
      if (!active) return
      if (stick && shown.length - end > WINDOW) {
        for (let i = start; i < end; i++) release(shown[i]!)
        start = end = shown.length - WINDOW
      }
      if (end < shown.length) {
        const frag = document.createDocumentFragment()
        for (; end < shown.length; end++) frag.append(lineOf(shown[end]!))
        logsEl.append(frag)
      }
      if (stick) {
        while (end - start > WINDOW) release(shown[start++]!)
        logsEl.scrollTop = logsEl.scrollHeight
      }
    }
    const schedule = () => {
      if (active && !queued) {
        queued = true
        requestAnimationFrame(flush)
      }
    }

    /** rebuild the filtered view, keeping `anchor` (or else the tail) in view */
    const rebuild = (anchor?: Rec) => {
      for (let i = start; i < end; i++) release(shown[i]!)
      logsEl.replaceChildren()
      shown = records.filter(isShown)
      const at = anchor ? shown.indexOf(anchor) : -1
      start = end = at >= 0 ? at : Math.max(0, shown.length - WINDOW)
      if (at < 0) stick = true
      if (!active) return
      const top = logsEl.scrollTop
      const follow = stick
      stick = at < 0 // render everything below the anchor, don't trim
      flush()
      stick = follow
      if (at >= 0) logsEl.scrollTop = top
    }
    const toggleGroup = (r: Rec) => {
      r.open = !r.open
      rebuild(shown[start])
    }

    /** older lines when scrolled near the top */
    const loadOlder = () => {
      if (!start) return
      const from = Math.max(0, start - WINDOW / 2)
      const frag = document.createDocumentFragment()
      for (let i = from; i < start; i++) frag.append(lineOf(shown[i]!))
      const before = logsEl.scrollHeight
      logsEl.prepend(frag)
      logsEl.scrollTop += logsEl.scrollHeight - before
      start = from
    }
    on(logsEl, 'scroll', () => {
      stick = logsEl.scrollTop + logsEl.clientHeight >= logsEl.scrollHeight - 24
      if (logsEl.scrollTop < 200) loadOlder()
    })

    let countsQueued = false
    const syncCounts = () => {
      countsQueued = false
      levels.setCount('info', counts.info)
      levels.setCount('warning', counts.warning)
      levels.setCount('error', counts.error)
      ctx.setBadge(counts.error || null, 'error')
    }

    const add = (
      kind: Kind,
      args: unknown[],
      render: () => Node[] = () => format(args),
      open?: boolean,
    ): Rec => {
      const lv = LEVEL_OF[kind]
      if (lv === 'error' || lv === 'warning' || (lv === 'info' && kind !== 'input' && kind !== 'output')) {
        counts[lv]++
        if (!countsQueued) {
          countsQueued = true
          queueMicrotask(syncCounts)
        }
      }
      if (kind === 'error' && prefs.get('openOnError') && !ctx.devtools.visible) ctx.devtools.show('console')

      // identical consecutive primitive logs collapse into one line with a counter
      const prev = records.at(-1)
      if (
        prev &&
        open === undefined &&
        prev.open === undefined &&
        prev.kind === kind &&
        kind !== 'input' &&
        prev.parent === stack.at(-1) &&
        sameArgs(args, prev.args)
      ) {
        prev.count++
        if (prev.el) {
          const badge =
            prev.el.querySelector('.bmd-log-count') ??
            prev.el.appendChild(h('span', { class: 'bmd-log-count' }))
          badge.textContent = String(prev.count)
        }
        return prev
      }

      const r: Rec = { kind, args, render, count: 1, depth: stack.length, parent: stack.at(-1), open }
      records.push(r)
      if (isShown(r)) shown.push(r)

      // over the limit ⇒ drop the oldest, in chunks so this stays cheap
      const max = Number(prefs.get('maxLogs')) || 0
      if (max && records.length > max + 50) {
        const gone = new Set(records.splice(0, records.length - max))
        let k = 0
        while (k < shown.length && gone.has(shown[k]!)) release(shown[k++]!)
        shown.splice(0, k)
        start = Math.max(0, start - k)
        end = Math.max(0, end - k)
      }
      schedule()
      return r
    }

    const table = (data: unknown, columns?: string[]) => {
      if (isPrimitive(data)) return void add('log', [data])
      add('log', [data], () => {
        const rows = Object.entries(data as object).slice(0, 200)
        const cols =
          columns ??
          [
            ...new Set(rows.flatMap(([, r]) => (isPrimitive(r) ? ['Value'] : Object.keys(r as object)))),
          ].slice(0, 20)
        return [
          h(
            'table',
            { class: 'bmd-log-table' },
            h(
              'thead',
              null,
              h(
                'tr',
                null,
                h('th', null, '(index)'),
                cols.map((c) => h('th', null, c)),
              ),
            ),
            h(
              'tbody',
              null,
              rows.map(([k, r]) =>
                h(
                  'tr',
                  null,
                  h('td', null, k),
                  cols.map((c) => h('td', null, cell(r, c))),
                ),
              ),
            ),
          ),
        ]
      })
    }

    /** a generated message (count / time…) followed by extra args */
    const message = (kind: Kind, msg: string, more: unknown[] = []) =>
      void add(kind, [msg, ...more], () => [
        primitive(msg, true),
        ...format(more).flatMap((n) => [document.createTextNode(' '), n]),
      ])

    const log = (method: Method, args: unknown[]): void => {
      switch (method) {
        case 'log':
        case 'info':
        case 'warn':
        case 'error':
        case 'debug':
          add(method, args)
          return
        case 'dir':
          add('log', args, () => [inspect(args[0], { onNode, expanded: true })])
          return
        case 'table':
          return table(args[0], Array.isArray(args[1]) ? (args[1] as string[]) : undefined)
        case 'clear':
          return api.clear()
        case 'group':
        case 'groupCollapsed':
          stack.push(
            add(
              'log',
              args,
              () => (args.length ? format(args) : [document.createTextNode('console.group')]),
              method === 'group',
            ),
          )
          return
        case 'groupEnd':
          stack.pop()
          return
        case 'count': {
          const n = (counters.get(label(args)) ?? 0) + 1
          counters.set(label(args), n)
          return message('info', `${label(args)}: ${n}`)
        }
        case 'countReset':
          counters.delete(label(args))
          return
        case 'time':
          timers.set(label(args), performance.now())
          return
        case 'timeLog':
        case 'timeEnd': {
          const t0 = timers.get(label(args))
          if (t0 === undefined) return message('warn', `Timer '${label(args)}' does not exist`)
          if (method === 'timeEnd') timers.delete(label(args))
          return message('info', `${label(args)}: ${(performance.now() - t0).toFixed(2)} ms`, args.slice(1))
        }
        case 'assert':
          if (!args[0]) add('error', ['Assertion failed:', ...args.slice(1)])
      }
    }

    /* ---------------------------------------------------------------- page console / errors */
    const target = window.console as unknown as Record<Method, (...args: unknown[]) => void>
    let reentrant = false
    let original: Partial<Record<Method, (...args: unknown[]) => void>> | undefined
    const overrideConsole = () => {
      if (original) return
      original = {}
      for (const name of METHODS) {
        const orig = target[name]
        original[name] = orig
        target[name] = (...args: unknown[]) => {
          // the native method may call other console methods (polyfills, wrappers) — record only the outer call
          if (reentrant) return orig?.apply(window.console, args)
          reentrant = true
          try {
            log(name, args)
          } catch {
            // never break the page's console
          }
          try {
            return orig?.apply(window.console, args)
          } finally {
            reentrant = false
          }
        }
      }
    }
    const restoreConsole = () => {
      if (!original) return
      for (const name of METHODS) target[name] = original[name]!
      original = undefined
    }
    const onError = (e: ErrorEvent) => void add('error', [e.error ?? e.message])
    const onRejection = (e: PromiseRejectionEvent) =>
      void add('error', [e.reason], () => [primitive('Uncaught (in promise) ', true), ...format([e.reason])])
    let catching = false
    const catchErrors = (enabled: boolean) => {
      if (enabled === catching) return
      catching = enabled
      if (enabled) {
        window.addEventListener('error', onError)
        window.addEventListener('unhandledrejection', onRejection)
      } else {
        window.removeEventListener('error', onError)
        window.removeEventListener('unhandledrejection', onRejection)
      }
    }

    if (prefs.get('overrideConsole')) overrideConsole()
    catchErrors(prefs.get('catchGlobalErrors'))
    prompt.hidden = !prefs.get('jsExecution')
    prefs.watch('overrideConsole', (v) => (v ? overrideConsole() : restoreConsole()))
    prefs.watch('catchGlobalErrors', catchErrors)
    prefs.watch('jsExecution', (v) => (prompt.hidden = !v))

    const sw = (
      text: string,
      key: 'overrideConsole' | 'catchGlobalErrors' | 'jsExecution' | 'openOnError',
      description?: string,
    ) => ({
      type: 'switch' as const,
      label: text,
      description,
      get: () => prefs.get(key),
      set: (v: boolean) => prefs.set(key, v),
    })
    ctx.addSettings({
      title: 'Console',
      items: [
        sw('Capture console', 'overrideConsole', 'Mirror window.console into this panel'),
        sw('Catch uncaught errors', 'catchGlobalErrors', 'Includes unhandled promise rejections'),
        sw('JavaScript prompt', 'jsExecution'),
        sw('Open on error', 'openOnError', 'Pop the panel open when an error is logged'),
        {
          type: 'select',
          label: 'Max logs',
          options: ['1000', '500', '200', '0'].map((v) => ({ value: v, label: v === '0' ? 'Unlimited' : v })),
          get: () => prefs.get('maxLogs'),
          set: (v) => prefs.set('maxLogs', v),
        },
      ],
    })

    /* ---------------------------------------------------------------- evaluate */
    const evaluate = (code: string) => {
      add('input', [code], () => [h('span', { class: 'bmd-v-code' }, code)])
      // expose $0…$4 / setGlobal() values while the snippet runs (never shadow real page globals)
      const w = window as unknown as Record<string, unknown>
      const injected: string[] = []
      for (const [k, v] of globals) {
        if (k in w) continue
        w[k] = v
        injected.push(k)
      }
      try {
        // indirect eval = global scope; running user code is the feature
        // oxlint-disable-next-line no-eval
        const indirect = eval
        let result: unknown
        // `{a: 1}` is an object literal, not a block — like Chrome
        if (/^\s*\{[\s\S]*\}\s*$/.test(code)) {
          try {
            result = indirect(`(${code})`)
          } catch {
            result = indirect(code)
          }
        } else result = indirect(code)
        globals.set('$_', result)
        add('output', [result], () => [isPrimitive(result) ? primitive(result) : inspect(result, { onNode })])
      } catch (err) {
        add('error', [err])
      } finally {
        for (const k of injected) delete w[k]
      }
      flush()
    }

    let history = [...prefs.get('history')]
    let cursor = history.length
    let draft = ''
    const autosize = () => {
      input.style.height = 'auto'
      input.style.height = `${Math.min(input.scrollHeight, 160)}px`
    }
    function run() {
      const code = input.value.trim()
      if (!code) return
      stick = true
      evaluate(code)
      history = [...history.filter((c) => c !== code), code].slice(-HISTORY_MAX)
      prefs.set('history', history)
      cursor = history.length
      draft = ''
      input.value = ''
      autosize()
    }
    on(input, 'input', autosize)
    on(input, 'keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault()
        run()
        return
      }
      const firstLine = !input.value.slice(0, input.selectionStart).includes('\n')
      const lastLine = !input.value.slice(input.selectionEnd).includes('\n')
      if (e.key === 'ArrowUp' && firstLine && cursor > 0) {
        e.preventDefault()
        if (cursor === history.length) draft = input.value
        input.value = history[--cursor] ?? ''
        autosize()
      } else if (e.key === 'ArrowDown' && lastLine && cursor < history.length) {
        e.preventDefault()
        cursor++
        input.value = cursor === history.length ? draft : (history[cursor] ?? '')
        autosize()
      } else if (e.key === 'l' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        api.clear()
      }
    })

    /* ---------------------------------------------------------------- api */
    const api: ConsoleApi = {
      log: (...a) => log('log', a),
      info: (...a) => log('info', a),
      warn: (...a) => log('warn', a),
      error: (...a) => log('error', a),
      debug: (...a) => log('debug', a),
      dir: (v) => log('dir', [v]),
      table: (...a) => log('table', a),
      html: (html) => void add('log', [html], () => [h('div', { html })]),
      clear: () => {
        logsEl.replaceChildren()
        records = []
        shown = []
        start = end = 0
        stack.length = 0
        stick = true
        counts.info = counts.warning = counts.error = 0
        syncCounts()
      },
      evaluate,
      filter: (f) => {
        if (typeof f === 'string') search.set(f)
        else {
          filter = f
          rebuild()
        }
      },
      setGlobal: (name, value) => void globals.set(name, value),
    }

    return {
      api,
      onShow: () => {
        active = true
        flush()
      },
      onHide: () => {
        active = false
      },
      destroy() {
        restoreConsole()
        catchErrors(false)
      },
    }
  },
}
