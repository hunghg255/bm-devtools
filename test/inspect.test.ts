import { describe, expect, it } from 'vitest'
import { nodeLabel } from '../src/core/inspect'

describe('nodeLabel', () => {
  it('shows tag, id and up to two classes', () => {
    const el = document.createElement('div')
    el.id = 'app'
    el.className = 'card highlight'
    expect(nodeLabel(el)).toBe('div#app.card.highlight')
  })

  it('keeps utility-class heavy elements short', () => {
    const el = document.createElement('button')
    el.className =
      'relative inline-flex shrink-0 cursor-pointer select-none items-center justify-center gap-1.5'
    expect(nodeLabel(el)).toBe('button.relative.inline-flex…')
    el.className = 'a-very-long-generated-class-name-from-css-modules another-very-long-generated-class-name'
    expect(nodeLabel(el).length).toBeLessThanOrEqual(61)
  })
})
