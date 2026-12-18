import { h, on } from './dom'

export interface Column<R> {
  id: string
  title: string
  /** CSS width, e.g. `'30%'` */
  width?: string
  /** text used for display (default), filtering and sorting */
  text(row: R): string
  /** numeric sort key; omitted ⇒ text compare */
  num?(row: R): number
}

export interface DataTable<R> {
  el: HTMLDivElement
  upsert(row: R): void
  remove(row: R): void
  set(rows: R[]): void
  clear(): void
  filter(text: string): void
  select(row: R | undefined): void
  readonly size: number
}

/** Small sortable / filterable / selectable table (no virtualisation — fine for a few thousand rows). */
export function dataTable<R>(opts: {
  columns: Column<R>[]
  key(row: R): string
  rowClass?(row: R): string
  onSelect(row: R | undefined): void
}): DataTable<R> {
  const { columns } = opts
  const rows = new Map<string, { row: R; tr: HTMLTableRowElement }>()
  let sort: { col: Column<R>; dir: 1 | -1 } | undefined
  let query = ''
  let selected: string | undefined

  const heads = columns.map((c) => {
    const th = h('th', { scope: 'col', style: c.width ? `width:${c.width}` : undefined }, c.title)
    on(th, 'click', () => {
      sort = sort?.col === c ? (sort.dir === 1 ? { col: c, dir: -1 } : undefined) : { col: c, dir: 1 }
      for (const x of heads) x.removeAttribute('aria-sort')
      if (sort) th.setAttribute('aria-sort', sort.dir === 1 ? 'ascending' : 'descending')
      reorder()
    })
    return th
  })
  const tbody = h('tbody')
  const table = h('table', { class: 'bmd-table' }, h('thead', null, h('tr', null, heads)), tbody)
  const el = h('div', { class: 'bmd-table-wrap', tabindex: '0' }, table)

  const visible = (r: R) => !query || columns.some((c) => c.text(r).toLowerCase().includes(query))
  const compare = (a: R, b: R) => {
    if (!sort) return 0
    const { col, dir } = sort
    const d = col.num
      ? col.num(a) - col.num(b)
      : col.text(a).localeCompare(col.text(b), undefined, { numeric: true })
    return d * dir
  }
  function reorder() {
    if (!sort) return
    const list = [...rows.values()].sort((a, b) => compare(a.row, b.row))
    tbody.append(...list.map((x) => x.tr))
  }

  const render = (k: string, row: R, tr: HTMLTableRowElement) => {
    tr.replaceChildren(...columns.map((c) => h('td', { title: c.text(row) }, c.text(row))))
    tr.className = opts.rowClass?.(row) ?? ''
    tr.toggleAttribute('data-selected', k === selected)
    tr.hidden = !visible(row)
  }

  const choose = (k: string | undefined) => {
    if (selected === k) return
    if (selected) rows.get(selected)?.tr.removeAttribute('data-selected')
    selected = k
    const item = k ? rows.get(k) : undefined
    item?.tr.setAttribute('data-selected', '')
    item?.tr.scrollIntoView?.({ block: 'nearest' })
    opts.onSelect(item?.row)
  }

  on(tbody, 'click', (e) => {
    const tr = (e.target as Element).closest('tr')
    if (tr?.dataset.key) choose(tr.dataset.key)
  })
  on(el, 'keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') return choose(undefined)
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const trs = [...tbody.children].filter((tr) => !(tr as HTMLElement).hidden) as HTMLElement[]
    const i = trs.findIndex((tr) => tr.dataset.key === selected)
    const next = trs[Math.max(0, Math.min(trs.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]
    if (next) choose(next.dataset.key)
  })

  const api: DataTable<R> = {
    el,
    get size() {
      return rows.size
    },
    upsert(row) {
      const k = opts.key(row)
      let item = rows.get(k)
      if (!item) {
        item = { row, tr: h('tr', { 'data-key': k }) }
        rows.set(k, item)
        tbody.append(item.tr)
      }
      item.row = row
      render(k, row, item.tr)
      if (sort) reorder()
      if (k === selected) opts.onSelect(row)
    },
    remove(row) {
      const k = opts.key(row)
      rows.get(k)?.tr.remove()
      rows.delete(k)
      if (k === selected) choose(undefined)
    },
    set(list) {
      rows.clear()
      tbody.replaceChildren()
      const keep = selected
      selected = undefined
      for (const r of list) api.upsert(r)
      if (keep && rows.has(keep)) choose(keep)
      else if (keep) opts.onSelect(undefined)
    },
    clear() {
      api.set([])
    },
    filter(text) {
      query = text.toLowerCase()
      for (const { row, tr } of rows.values()) tr.hidden = !visible(row)
    },
    select(row) {
      choose(row === undefined ? undefined : opts.key(row))
    },
  }
  return api
}
