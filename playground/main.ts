import { createDevtools, defineTool } from '../src'

const inline = new URLSearchParams(location.search).has('inline')
document.querySelector('#mode')!.textContent = inline ? 'inline' : 'overlay'

// A custom tool, to show the plugin API
const about = defineTool<{ ping(): string }>({
  name: 'about',
  title: 'About',
  icon: 'info',
  mount(el, ctx) {
    el.innerHTML = `<div style="padding:16px;line-height:1.7">
      <b>Custom tool</b><br/>URL: <code>${location.href}</code><br/>UA: <code>${navigator.userAgent}</code></div>`
    return { api: { ping: () => `pong (${ctx.theme})` } }
  },
})

const embed = document.querySelector<HTMLElement>('#embed')!
embed.hidden = !inline

const devtools = createDevtools({
  ...(inline ? { container: embed, inline: true } : {}),
  tools: ['console', 'elements', 'network', 'storage', about],
  hotkey: 'ctrl+shift+e',
  open: new URLSearchParams(location.search).has('open'),
})
Object.assign(window, { devtools })

const $ = (id: string) => document.getElementById(id)!
$('log').onclick = () => console.log('Hello', { user: { id: 1, name: 'Ada' }, tags: ['a', 'b'] }, 42, true)
$('warn').onclick = () => console.warn('Deprecated API used')
$('error').onclick = () => console.error(new Error('Something went wrong'))
$('throw').onclick = () => {
  throw new Error('Uncaught boom')
}
$('reject').onclick = () => void Promise.reject(new Error('Rejected promise'))
$('table').onclick = () =>
  console.table([
    { id: 1, name: 'Ada', role: 'admin' },
    { id: 2, name: 'Linus', role: 'user' },
  ])
$('fetch').onclick = () => void fetch('/data.json?ts=' + Date.now()).then((r) => r.json())
$('fetch404').onclick = () => void fetch('/missing')
$('xhr').onclick = () => {
  const x = new XMLHttpRequest()
  x.open('POST', '/data.json')
  x.setRequestHeader('content-type', 'application/json')
  x.send(JSON.stringify({ hello: 'world' }))
}
$('storage').onclick = () => {
  localStorage.setItem('user', JSON.stringify({ id: 1, name: 'Ada', prefs: { theme: 'dark' } }))
  localStorage.setItem('token', 'eyJhbGciOiJIUzI1NiJ9.demo')
  sessionStorage.setItem('draft', 'unsaved text')
}
$('cookie').onclick = () => (document.cookie = `visited=${Date.now()}; path=/`)
$('clicker').addEventListener('click', function onDemoClick() {
  console.info('clicked')
})

console.log('Playground ready — try the buttons above')
