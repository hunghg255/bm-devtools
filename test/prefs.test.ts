import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearAllPrefs, Prefs } from '../src/core/prefs'

describe('Prefs', () => {
  beforeEach(() => localStorage.clear())

  it('persists values under a namespaced key', () => {
    const a = new Prefs('t', { n: 1, s: 'x' })
    a.set('n', 2)
    expect(JSON.parse(localStorage.getItem('bm-devtools:t')!)).toEqual({ n: 2, s: 'x' })
    expect(new Prefs('t', { n: 1, s: 'x' }).get('n')).toBe(2)
  })

  it('notifies watchers only for their key and only on change', () => {
    const p = new Prefs('w', { a: 1, b: 1 })
    const cb = vi.fn()
    const off = p.watch('a', cb)
    p.set('b', 2)
    p.set('a', 1)
    p.set('a', 3)
    off()
    p.set('a', 4)
    expect(cb).toHaveBeenCalledTimes(1)
    expect(cb).toHaveBeenCalledWith(3)
  })

  it('clearAllPrefs removes only bm-devtools keys', () => {
    new Prefs('x', { v: 0 }).set('v', 1)
    localStorage.setItem('app', 'keep')
    clearAllPrefs()
    expect(localStorage.getItem('bm-devtools:x')).toBeNull()
    expect(localStorage.getItem('app')).toBe('keep')
  })
})
