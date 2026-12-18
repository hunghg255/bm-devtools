import { describe, expect, it, vi } from 'vitest'
import { formatBytes, formatMs, h } from '../src/core/dom'

describe('h()', () => {
  it('creates elements with attributes, listeners and children', () => {
    const onClick = vi.fn()
    const el = h(
      'button',
      { class: 'a', disabled: true, hidden: false, 'data-x': 1, onClick },
      'Hi ',
      2,
      null,
      [h('b', null, '!')],
    )
    expect(el.outerHTML).toBe('<button class="a" disabled="" data-x="1">Hi 2<b>!</b></button>')
    el.click()
    expect(onClick).not.toHaveBeenCalled() // disabled
    el.disabled = false
    el.click()
    expect(onClick).toHaveBeenCalledOnce()
  })
})

describe('format', () => {
  it('bytes', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1.5 kB')
    expect(formatBytes(20 * 1024 * 1024)).toBe('20 MB')
  })
  it('ms', () => {
    expect(formatMs(12.4)).toBe('12 ms')
    expect(formatMs(1500)).toBe('1.50 s')
    expect(formatMs(-1)).toBe('')
  })
})
