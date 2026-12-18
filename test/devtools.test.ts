import { afterEach, describe, expect, it, vi } from 'vitest'
import { createDevtools, defineTool, getDevtools, type Devtools } from '../src'

const shadow = () => document.querySelector('#bm-devtools')!.shadowRoot!

const counter = defineTool<{ hits: () => number }>({
  name: 'counter',
  title: 'Counter',
  icon: 'info',
  mount(el, ctx) {
    let hits = 0
    el.textContent = 'counter tool'
    ctx.setBadge(3, 'error')
    return { api: { hits: () => hits }, onShow: () => hits++ }
  },
})

let dt: Devtools | undefined
afterEach(() => {
  dt?.destroy()
  dt = undefined
  localStorage.clear()
})

describe('createDevtools', () => {
  it('renders into a shadow root and is a singleton', () => {
    dt = createDevtools({ tools: [counter] })
    expect(shadow().querySelector('.bmd-panel')).toBeTruthy()
    expect(getDevtools()).toBe(dt)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(createDevtools()).toBe(dt)
    expect(warn).toHaveBeenCalled()
    warn.mockRestore()
  })

  it('show / hide / toggle emit events and call tool hooks', () => {
    dt = createDevtools({ tools: [counter] })
    const events: string[] = []
    dt.on('show', () => events.push('show'))
    dt.on('hide', () => events.push('hide'))
    expect(dt.visible).toBe(false)
    dt.toggle()
    dt.hide()
    dt.show('counter')
    expect(events).toEqual(['show', 'hide', 'show'])
    expect(dt.get<{ hits(): number }>('counter')?.hits()).toBe(2)
  })

  it('tabs: add, select, badge, remove', () => {
    dt = createDevtools({ tools: [counter] })
    dt.add(defineTool({ name: 'second', mount: (el) => void (el.textContent = 'two') }))
    const tabs = [...shadow().querySelectorAll<HTMLButtonElement>('.bmd-tab')]
    expect(tabs.map((t) => t.dataset.tool)).toEqual(['counter', 'second'])
    expect(shadow().querySelector('.bmd-badge')!.textContent).toBe('3')
    expect(shadow().querySelector('.bmd-launcher-dot')!.textContent).toBe('3')

    const selected = vi.fn()
    dt.on('select', selected)
    tabs[1]!.click()
    expect(dt.selected).toBe('second')
    expect(selected).toHaveBeenCalledWith('second', 'counter')

    dt.remove('second')
    expect(dt.selected).toBe('counter')
    expect(shadow().querySelectorAll('.bmd-tab')).toHaveLength(1)
  })

  it('inline mode fills the container, is always open and has no launcher', () => {
    const container = document.createElement('div')
    document.body.append(container)
    dt = createDevtools({ container, inline: true, tools: [counter] })
    expect(container.querySelector('#bm-devtools')).toBeTruthy()
    expect(dt.visible).toBe(true)
    dt.hide()
    expect(dt.visible).toBe(true)
    expect(shadow().querySelector('.bmd-launcher')).toBeNull()
    container.remove()
  })

  it('theme can be forced and is reflected on the root', () => {
    dt = createDevtools({ tools: [counter], theme: 'dark' })
    expect(dt.theme).toBe('dark')
    expect(shadow().querySelector<HTMLElement>('.bmd-root')!.dataset.theme).toBe('dark')
    const cb = vi.fn()
    dt.on('theme', cb)
    dt.setTheme('light')
    expect(cb).toHaveBeenCalledWith('light')
  })

  it('console tool mirrors window.console and destroy() restores it', () => {
    const original = console.log
    dt = createDevtools({ tools: ['console'] })
    expect(console.log).not.toBe(original)
    const api = dt.get('console')!
    expect(typeof api.evaluate).toBe('function')
    dt.destroy()
    dt = undefined
    expect(console.log).toBe(original)
    expect(document.querySelector('#bm-devtools')).toBeNull()
    expect(getDevtools()).toBeUndefined()
  })

  it('hotkey toggles the panel', () => {
    dt = createDevtools({ tools: [counter], hotkey: 'ctrl+shift+e' })
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'E', code: 'KeyE', ctrlKey: true, shiftKey: true }),
    )
    expect(dt.visible).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', code: 'KeyE', ctrlKey: true }))
    expect(dt.visible).toBe(true)
  })
})
