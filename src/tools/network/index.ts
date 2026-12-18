import { formatBytes, formatMs, h, on } from '../../core/dom'
import { jsonOrText, truncate } from '../../core/inspect'
import { dataTable } from '../../core/table'
import {
  chip,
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
import type { NetworkApi, NetworkRequest, ToolDefinition } from '../../types'
import { toCurl } from './curl'
import { interceptNetwork } from './intercept'
import css from './network.css?inline'

type DetailTab = 'headers' | 'payload' | 'preview' | 'response'
const MAX_REQUESTS = 1000

export const networkTool: ToolDefinition<NetworkApi> = {
  name: 'network',
  title: 'Network',
  icon: 'network',
  mount(el, ctx) {
    ctx.addStyle(css)

    const requests = new Map<string, NetworkRequest>()
    let recording = true
    let selected: NetworkRequest | undefined
    let tab: DetailTab = 'headers'

    /* ---------------------------------------------------------------- layout */
    const split = splitView({ onClose: () => table.select(undefined) })
    const table = dataTable<NetworkRequest>({
      key: (r) => r.id,
      rowClass: (r) => (r.failed ? 'bmd-row-error' : r.done ? '' : 'bmd-row-pending'),
      columns: [
        { id: 'name', title: 'Name', width: '34%', text: (r) => r.name },
        { id: 'method', title: 'Method', text: (r) => r.method },
        { id: 'status', title: 'Status', text: (r) => (r.status === 0 ? '(failed)' : String(r.status)) },
        { id: 'type', title: 'Type', text: (r) => r.subType || r.type },
        { id: 'size', title: 'Size', text: (r) => (r.done ? formatBytes(r.size) : ''), num: (r) => r.size },
        {
          id: 'time',
          title: 'Time',
          text: (r) => (r.done ? formatMs(r.time) : 'pending'),
          num: (r) => r.time,
        },
      ],
      onSelect: (r) => {
        selected = r
        if (r) {
          split.open()
          renderDetail()
        } else split.close()
      },
    })
    const empty = emptyState(
      'network',
      'No requests yet',
      'fetch / XMLHttpRequest calls made by the page show up here.',
    )
    const summary = h('span', { class: 'bmd-summary bmd-muted' })
    split.main.append(table.el, empty)

    const recordBtn = iconButton({
      icon: 'record',
      title: 'Stop recording',
      pressed: true,
      class: 'bmd-record',
      onClick: () => api.record(!recording),
    })
    const search = searchBox({ placeholder: 'Filter URL', onChange: (v) => table.filter(v) })
    el.append(
      h(
        'div',
        { class: 'bmd-toolbar', role: 'toolbar' },
        recordBtn,
        iconButton({ icon: 'ban', title: 'Clear', onClick: () => api.clear() }),
        divider(),
        search.el,
        spacer(),
        summary,
      ),
      split.el,
    )

    const syncSummary = () => {
      empty.hidden = requests.size > 0
      table.el.hidden = requests.size === 0
      let bytes = 0
      for (const r of requests.values()) bytes += r.size
      summary.textContent = requests.size ? `${requests.size} requests · ${formatBytes(bytes)}` : ''
    }
    syncSummary()

    // requests are recorded synchronously; rows are (re)rendered once per frame, only while visible
    const dirty = new Set<NetworkRequest>()
    let active = false
    let queued = false
    const flush = () => {
      queued = false
      if (!active || !dirty.size) return
      for (const r of dirty) if (requests.has(r.id)) table.upsert(r)
      dirty.clear()
      syncSummary()
    }
    const unsubscribe = interceptNetwork((r) => {
      if (!requests.has(r.id)) {
        if (!recording || r.status !== 'pending') return
        requests.set(r.id, r)
        // keep memory bounded on long-lived pages
        if (requests.size > MAX_REQUESTS) {
          const [oldest] = requests.values()
          requests.delete(oldest!.id)
          dirty.delete(oldest!)
          table.remove(oldest!)
        }
      }
      dirty.add(r)
      if (active && !queued) {
        queued = true
        requestAnimationFrame(flush)
      }
    })

    /* ---------------------------------------------------------------- detail */
    function renderDetail() {
      const r = selected
      split.detail.replaceChildren()
      if (!r) return

      const statusChip =
        r.status === 'pending'
          ? chip('pending')
          : chip(
              r.status === 0 ? 'failed' : String(r.status),
              r.failed ? 'error' : r.status >= 300 ? 'warn' : 'ok',
            )
      split.detail.append(
        paneHeader({
          title: h(
            'span',
            { class: 'bmd-net-title' },
            chip(r.method),
            statusChip,
            h('span', { class: 'bmd-net-name' }, r.name),
          ),
          onClose: () => split.close(),
          actions: [
            iconButton({
              icon: 'curl',
              title: 'Copy as cURL',
              onClick: () =>
                void ctx.copy(
                  toCurl({
                    url: r.url,
                    method: r.method,
                    body: r.requestBody,
                    headers: {
                      ...r.requestHeaders,
                      'User-Agent': navigator.userAgent,
                      Referer: location.href,
                    },
                  }),
                  'cURL copied',
                ),
            }),
            iconButton({
              icon: 'copy',
              title: 'Copy response',
              onClick: () => void ctx.copy(r.responseBody, 'Response copied'),
            }),
          ],
        }),
      )

      const tabs: Array<[DetailTab, string]> = [['headers', 'Headers']]
      if (r.requestBody) tabs.push(['payload', 'Payload'])
      tabs.push(['preview', 'Preview'], ['response', 'Response'])
      if (!tabs.some(([t]) => t === tab)) tab = 'headers'
      const bar = h('div', { class: 'bmd-subtabs', role: 'tablist' })
      for (const [id, label] of tabs) {
        const b = h(
          'button',
          { type: 'button', role: 'tab', class: 'bmd-subtab', 'aria-selected': String(id === tab) },
          label,
        )
        on(b, 'click', () => {
          tab = id
          renderDetail()
        })
        bar.append(b)
      }
      const body = h('div', { class: 'bmd-pane-body' })
      split.detail.append(bar, body)

      const waiting = () => emptyState('network', r.done ? 'No response body' : 'Waiting for response…')
      if (tab === 'headers') {
        body.append(
          section(
            'General',
            kvTable([
              ['URL', r.url],
              ['Method', r.method],
              ['Status', String(r.status)],
              ['Type', r.subType ? `${r.type}/${r.subType}` : r.type || '—'],
              ['Size', r.done ? formatBytes(r.size) : '—'],
              ['Time', r.done ? formatMs(r.time) : '—'],
            ]),
          ),
          section('Response headers', kvTable(Object.entries(r.responseHeaders), 'No headers')),
          section('Request headers', kvTable(Object.entries(r.requestHeaders), 'No headers')),
        )
      } else if (tab === 'payload') {
        body.append(jsonOrText(r.requestBody ?? ''))
      } else if (tab === 'preview') {
        if (r.type === 'image')
          body.append(h('div', { class: 'bmd-net-img' }, h('img', { src: r.url, alt: r.name })))
        else body.append(r.responseBody ? jsonOrText(r.responseBody) : waiting())
      } else {
        body.append(r.responseBody ? h('pre', { class: 'bmd-pre' }, truncate(r.responseBody)) : waiting())
      }
    }

    /* ---------------------------------------------------------------- api */
    const api: NetworkApi = {
      clear() {
        requests.clear()
        dirty.clear()
        table.clear()
        syncSummary()
      },
      requests: () => [...requests.values()],
      record(enabled) {
        recording = enabled
        setPressed(recordBtn, enabled)
        recordBtn.title = enabled ? 'Stop recording' : 'Record network activity'
        recordBtn.setAttribute('aria-label', recordBtn.title)
      },
    }

    return {
      api,
      onShow() {
        active = true
        flush()
      },
      onHide() {
        active = false
      },
      destroy() {
        unsubscribe()
        split.destroy()
      },
    }
  },
}
