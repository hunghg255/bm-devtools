import { describe, expect, it } from 'vitest'
import { authoredStyle, relevantComputed } from '../src/tools/elements/css-store'

const decl = (cssText: string) => ({ cssText }) as CSSStyleDeclaration

describe('authoredStyle', () => {
  it('keeps shorthands and values with ; inside parens / quotes', () => {
    expect(
      authoredStyle(
        decl(
          `border: 1px solid red; background: url("a;b.png") no-repeat; content: ';'; color: rgb(0, 0, 0)`,
        ),
      ),
    ).toEqual({
      border: '1px solid red',
      background: 'url("a;b.png") no-repeat',
      content: "';'",
      color: 'rgb(0, 0, 0)',
    })
  })

  it('handles empty text and custom properties', () => {
    expect(authoredStyle(decl(''))).toEqual({})
    expect(authoredStyle(decl('--gap: 4px;'))).toEqual({ '--gap': '4px' })
  })
})

describe('relevantComputed', () => {
  it('keeps longhands of authored shorthands plus layout basics', () => {
    const computed = {
      'border-top-width': '1px',
      color: 'red',
      display: 'block',
      'font-size': '12px',
      margin: '0',
    }
    expect(relevantComputed(computed, [{ selector: '.a', style: { border: '1px solid' } }])).toEqual({
      'border-top-width': '1px',
      display: 'block',
    })
  })
})
