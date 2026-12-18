import { formatBytes, h, on } from '../../core/dom'
import { jsonOrText } from '../../core/inspect'
import { safeStorage, STORAGE_PREFIX } from '../../core/prefs'
import { dataTable } from '../../core/table'
import {
  divider,
  emptyState,
  iconButton,
  paneHeader,
  searchBox,
  section,
  segmented,
  spacer,
  splitView,
} from '../../core/ui'
import type { StorageApi, ToolDefinition } from '../../types'
import css from './storage.css?inline'

type Area = 'local' | 'session' | 'cookie'
interface Entry {
  key: string
  value: string
}

const dec = (s: string) => {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

function readCookies(): Entry[] {
  if (!document.cookie) return []
  return document.cookie.split(/;\s*/).map((pair) => {
    const i = pair.indexOf('=')
    return i < 0
      ? { key: '', value: dec(pair) }
      : { key: dec(pair.slice(0, i)), value: dec(pair.slice(i + 1)) }
  })
}

/** expire a cookie for every path / domain it could have been set on */
function deleteCookie(name: string): void {
  const expire = `${encodeURIComponent(name)}=; expires=Thu, 01 Jan 1970 00:00:00 GMT`
  const parts = location.pathname.split('/')
  const host = location.hostname.split('.')
  for (let d = 0; d <= Math.max(0, host.length - 2); d++) {
    const domain = d === 0 ? '' : `; domain=.${host.slice(d).join('.')}`
    for (let p = parts.length; p > 0; p--) {
      document.cookie = `${expire}; path=${parts.slice(0, p).join('/') || '/'}${domain}`
    }
    document.cookie = `${expire}${domain}`
  }
}

export const storageTool: ToolDefinition<StorageApi> = {
  name: 'storage',
  title: 'Storage',
  icon: 'database',
  mount(el, ctx) {
    ctx.addStyle(css)
    const prefs = ctx.prefs<{ area: Area; hideInternal: boolean }>({ area: 'local', hideInternal: true })
    ctx.addSettings({
      title: 'Storage',
      items: [
        {
          type: 'switch',
          label: 'Hide bm-devtools keys',
          description: `Don't list this tool's own "${STORAGE_PREFIX}*" preferences`,
          get: () => prefs.get('hideInternal'),
          set: (v) => {
            prefs.set('hideInternal', v)
            api.refresh()
          },
        },
      ],
    })

    /* ---------------------------------------------------------------- data */
    let entries: Entry[] = []
    let selected: Entry | undefined

    const read = (): Entry[] => {
      const which = prefs.get('area')
      if (which === 'cookie') return readCookies()
      const store = safeStorage(which)
      if (!store) return []
      const out: Entry[] = []
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i)
        if (key === null || (prefs.get('hideInternal') && key.startsWith(STORAGE_PREFIX))) continue
        out.push({ key, value: store.getItem(key) ?? '' })
      }
      return out.sort((a, b) => a.key.localeCompare(b.key))
    }
    const write = (key: string, value: string) => {
      const which = prefs.get('area')
      if (which === 'cookie')
        document.cookie = `${encodeURIComponent(key)}=${encodeURIComponent(value)}; path=/`
      else safeStorage(which)?.setItem(key, value)
    }
    const removeKey = (key: string) => {
      const which = prefs.get('area')
      if (which === 'cookie') deleteCookie(key)
      else safeStorage(which)?.removeItem(key)
    }

    /* ---------------------------------------------------------------- layout */
    const split = splitView({ breakpoint: 640, onClose: () => table.select(undefined) })
    const table = dataTable<Entry>({
      key: (e) => e.key,
      columns: [
        { id: 'key', title: 'Key', width: '35%', text: (e) => e.key },
        {
          id: 'value',
          title: 'Value',
          text: (e) => (e.value.length > 300 ? `${e.value.slice(0, 300)}…` : e.value),
        },
      ],
      onSelect: (e) => {
        selected = e
        if (e) {
          split.open()
          renderDetail()
        } else split.close()
      },
    })
    const empty = emptyState('database', 'Empty', 'Nothing stored here yet.')
    const summary = h('span', { class: 'bmd-summary bmd-muted' })
    split.main.append(table.el, empty)

    const area = segmented<Area>({
      label: 'Storage area',
      value: prefs.get('area'),
      items: [
        { value: 'local', label: 'Local' },
        { value: 'session', label: 'Session' },
        { value: 'cookie', label: 'Cookies' },
      ],
      onChange: (v) => {
        prefs.set('area', v)
        table.select(undefined)
        api.refresh()
      },
    })
    const search = searchBox({ placeholder: 'Filter', onChange: (v) => table.filter(v) })
    el.append(
      h(
        'div',
        { class: 'bmd-toolbar', role: 'toolbar' },
        iconButton({ icon: 'refresh', title: 'Refresh', onClick: () => api.refresh() }),
        area.el,
        divider(),
        search.el,
        spacer(),
        summary,
        iconButton({
          icon: 'ban',
          title: 'Clear all',
          onClick: () => {
            for (const e of entries) removeKey(e.key)
            api.refresh()
            ctx.notify('Cleared')
          },
        }),
      ),
      split.el,
    )

    /* ---------------------------------------------------------------- detail */
    function renderDetail() {
      split.detail.replaceChildren()
      const e = selected
      if (!e) return
      const editor = h('textarea', {
        class: 'bmd-st-editor',
        spellcheck: 'false',
        'aria-label': `Value of ${e.key}`,
      })
      editor.value = e.value
      const save = h('button', { type: 'button', class: 'bmd-btn', 'data-tone': 'primary' }, 'Save')
      on(save, 'click', () => {
        write(e.key, editor.value)
        api.refresh()
        ctx.notify('Saved')
      })
      split.detail.append(
        paneHeader({
          title: h('span', { class: 'bmd-mono' }, e.key),
          onClose: () => split.close(),
          actions: [
            iconButton({ icon: 'copy', title: 'Copy value', onClick: () => void ctx.copy(e.value) }),
            iconButton({
              icon: 'trash',
              title: 'Delete',
              onClick: () => {
                removeKey(e.key)
                api.refresh()
              },
            }),
          ],
        }),
        h(
          'div',
          { class: 'bmd-pane-body' },
          section(
            'Preview',
            e.value ? jsonOrText(e.value) : h('div', { class: 'bmd-muted bmd-pad' }, '(empty string)'),
          ),
          section(
            `Edit · ${formatBytes(new Blob([e.value]).size)}`,
            h('div', { class: 'bmd-st-edit' }, editor, h('div', { class: 'bmd-st-edit-actions' }, save)),
            { open: false },
          ),
        ),
      )
    }

    const api: StorageApi = {
      refresh() {
        entries = read()
        table.set(entries)
        empty.hidden = entries.length > 0
        table.el.hidden = entries.length === 0
        summary.textContent = entries.length
          ? `${entries.length} ${entries.length === 1 ? 'item' : 'items'}`
          : ''
      },
    }

    return {
      api,
      onShow: () => api.refresh(),
      destroy: () => split.destroy(),
    }
  },
}
