import { afterEach, describe, expect, it } from 'vitest'
import { createDevtools, type Devtools } from '../src'

const lines = () => document.querySelector('#bm-devtools')!.shadowRoot!.querySelectorAll('.bmd-log')
const frame = () => new Promise((r) => requestAnimationFrame(() => r(undefined)))

let dt: Devtools | undefined
afterEach(() => {
  dt?.destroy()
  dt = undefined
  localStorage.clear()
})

describe('console tool', () => {
  it('stores logs without touching the DOM while hidden, renders on open', async () => {
    dt = createDevtools({ tools: ['console'] })
    const api = dt.get('console')!
    for (let i = 0; i < 10; i++) api.log('line', i)
    await frame()
    expect(lines()).toHaveLength(0)
    dt.show()
    expect(lines()).toHaveLength(10)
  })

  it('keeps only the newest lines in the DOM', async () => {
    dt = createDevtools({ tools: ['console'], open: true })
    const api = dt.get('console')!
    for (let i = 0; i < 600; i++) api.log('line', i)
    await frame()
    expect(lines().length).toBe(120)
    expect(lines()[119]!.textContent).toContain('599')
  })

  it('collapses identical consecutive logs into a counter', async () => {
    dt = createDevtools({ tools: ['console'], open: true })
    const api = dt.get('console')!
    api.log('same', 1)
    api.log('same', 1)
    api.log('same', 1)
    api.log('other')
    await frame()
    expect(lines()).toHaveLength(2)
    expect(lines()[0]!.querySelector('.bmd-log-count')?.textContent).toBe('3')
  })

  it('groups indent their children and collapse on click', async () => {
    dt = createDevtools({ tools: ['console'], open: true })
    console.groupCollapsed('G')
    console.log('inside')
    console.groupEnd()
    console.log('after')
    await frame()
    expect([...lines()].map((l) => l.textContent)).toEqual(['G', 'after'])
    ;(lines()[0] as HTMLElement).click()
    expect([...lines()].map((l) => l.textContent)).toEqual(['G', 'inside', 'after'])
    expect((lines()[1] as HTMLElement).style.getPropertyValue('--depth')).toBe('1')
  })

  it('filters by text and level, and counts errors on the tab badge', async () => {
    dt = createDevtools({ tools: ['console'], open: true })
    const api = dt.get('console')!
    api.log('alpha')
    api.warn('beta')
    api.error('gamma')
    api.filter('beta')
    expect(lines()).toHaveLength(1)
    api.filter('')
    expect(lines()).toHaveLength(3)
    await Promise.resolve()
    expect(document.querySelector('#bm-devtools')!.shadowRoot!.querySelector('.bmd-badge')?.textContent).toBe(
      '1',
    )
  })

  it('evaluates expressions, object literals and exposes $_', () => {
    dt = createDevtools({ tools: ['console'], open: true })
    const api = dt.get('console')!
    api.evaluate('1 + 2')
    api.evaluate('{a: 1}')
    api.evaluate('$_.a + 1')
    const text = [...lines()].map((l) => l.textContent)
    expect(text).toContain('3')
    expect(text.at(-1)).toBe('2')
  })
})
