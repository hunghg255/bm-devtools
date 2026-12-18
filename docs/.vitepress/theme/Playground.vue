<script setup lang="ts">
import { useData, withBase } from 'vitepress'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Devtools } from '../../../src'

type Mode = 'inline' | 'overlay'

const { isDark } = useData()
const mode = ref<Mode>('inline')
const host = ref<HTMLElement>()
const target = ref<HTMLElement>()
const ready = ref(false)
let dt: Devtools | undefined
let lib: typeof import('../../../src') | undefined
let alive = true

async function create() {
  // the library touches window — load it on the client only
  lib ??= await import('../../../src')
  if (!alive) return
  dt?.destroy()
  const about = lib.defineTool({
    name: 'about',
    title: 'About',
    icon: 'info',
    mount(el, ctx) {
      el.innerHTML = `<div style="padding:16px;line-height:1.8;font:13px/1.8 system-ui">
        <b>Tool tự viết</b> bằng <code>defineTool()</code>.<br>
        Theme hiện tại: <code data-theme></code><br>URL: <code>${location.href}</code></div>`
      const theme = el.querySelector('[data-theme]')!
      const sync = () => (theme.textContent = ctx.theme)
      sync()
      ctx.onThemeChange(sync)
    },
  })
  const common = {
    theme: isDark.value ? 'dark' : 'light',
    tools: ['console', 'elements', 'network', 'storage', about],
    hotkey: 'ctrl+shift+e',
  } as const
  dt =
    mode.value === 'inline'
      ? lib.createDevtools({ ...common, container: host.value!, inline: true })
      : lib.createDevtools({ ...common, open: true })
  ready.value = true
}

onMounted(() => {
  void create().then(() => console.log('Playground sẵn sàng — bấm các nút phía trên 👆'))
})
watch(mode, (m) =>
  create().then(() =>
    console.info(
      m === 'inline' ? 'Đã chuyển sang chế độ nhúng trong trang' : 'Đã chuyển sang chế độ nổi đè lên trang',
    ),
  ),
)
watch(isDark, (dark) => dt?.setTheme(dark ? 'dark' : 'light'))
onBeforeUnmount(() => {
  alive = false
  dt?.destroy()
  dt = undefined
})

const user = { id: 1, name: 'Ada', roles: ['admin', 'dev'], profile: { city: 'Hà Nội', since: new Date() } }

const groups: Array<{ title: string; actions: Array<[string, () => void]> }> = [
  {
    title: 'Console',
    actions: [
      ['console.log', () => console.log('Xin chào', user, 42, true)],
      ['console.warn', () => console.warn('API này sắp bị bỏ')],
      ['console.error', () => console.error(new Error('Có lỗi xảy ra'))],
      [
        'throw Error',
        () =>
          setTimeout(() => {
            throw new Error('Lỗi chưa được bắt')
          }),
      ],
      ['Promise reject', () => void Promise.reject(new Error('Promise bị reject'))],
      [
        'console.table',
        () =>
          console.table([
            { id: 1, name: 'Ada', role: 'admin' },
            { id: 2, name: 'Linus', role: 'user' },
            { id: 3, name: 'Grace', role: 'user' },
          ]),
      ],
      [
        'console.group',
        () => {
          console.group('Đơn hàng #1024')
          console.log('Khách:', user.name)
          console.groupCollapsed('Chi tiết')
          console.log('2 × Cà phê', 90_000)
          console.groupEnd()
          console.groupEnd()
        },
      ],
      [
        'Log 5 000 dòng',
        () => {
          console.time('5000 logs')
          for (let i = 0; i < 5000; i++) console.log('dòng', i, { i, even: i % 2 === 0 })
          console.timeEnd('5000 logs')
        },
      ],
    ],
  },
  {
    title: 'Network',
    actions: [
      ['fetch JSON', () => void fetch(withBase(`/data.json?ts=${Date.now()}`)).then((r) => r.json())],
      ['fetch 404', () => void fetch(withBase('/khong-ton-tai.json')).catch(() => {})],
      [
        'XHR POST',
        () => {
          const x = new XMLHttpRequest()
          x.open('POST', withBase('/data.json'))
          x.setRequestHeader('content-type', 'application/json')
          x.send(JSON.stringify({ hello: 'world' }))
        },
      ],
      ['fetch lỗi mạng', () => void fetch('https://invalid.invalid/').catch(() => {})],
    ],
  },
  {
    title: 'Storage',
    actions: [
      [
        'Ghi localStorage',
        () => {
          localStorage.setItem('demo:user', JSON.stringify(user))
          localStorage.setItem('demo:token', 'eyJhbGciOiJIUzI1NiJ9.demo')
          dt?.get('storage')?.refresh()
        },
      ],
      [
        'Ghi sessionStorage',
        () => {
          sessionStorage.setItem('demo:draft', 'Bản nháp chưa lưu')
          dt?.get('storage')?.refresh()
        },
      ],
      [
        'Đặt cookie',
        () => {
          document.cookie = `demo_visited=${Date.now()}; path=/`
          dt?.get('storage')?.refresh()
        },
      ],
    ],
  },
  {
    title: 'Elements',
    actions: [
      [
        'Chọn thẻ mẫu',
        () => {
          dt?.show('elements')
          if (target.value) dt?.get('elements')?.select(target.value)
        },
      ],
      ['Bật công cụ chọn', () => dt?.get('elements')?.inspect(true)],
      ['Đổi màu thẻ mẫu', () => target.value?.classList.toggle('alt')],
    ],
  },
]
</script>

<template>
  <div class="pg">
    <div class="pg-bar">
      <div class="pg-seg" role="radiogroup" aria-label="Chế độ hiển thị">
        <button
          v-for="m in ['inline', 'overlay'] as Mode[]"
          :key="m"
          role="radio"
          :aria-checked="mode === m"
          :class="{ on: mode === m }"
          @click="mode = m"
        >
          {{ m === 'inline' ? 'Nhúng trong trang' : 'Nổi đè lên trang' }}
        </button>
      </div>
      <span class="pg-hint">
        Phím tắt <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>E</kbd>
        <template v-if="mode === 'overlay'"> · nút tròn ở góc phải dưới</template>
      </span>
    </div>

    <div class="pg-groups">
      <section v-for="g in groups" :key="g.title" class="pg-group">
        <h3>{{ g.title }}</h3>
        <div class="pg-actions">
          <button v-for="[label, run] in g.actions" :key="label" :disabled="!ready" @click="run">
            {{ label }}
          </button>
        </div>
      </section>
    </div>

    <div ref="target" class="pg-target" data-role="demo">
      <strong>Thẻ mẫu</strong> — dùng công cụ chọn của tab Elements để bấm vào đây.
      <button class="pg-chip">Nút bên trong</button>
    </div>

    <div v-show="mode === 'inline'" ref="host" class="pg-host">
      <div v-if="!ready" class="pg-loading">Đang tải bm-devtools…</div>
    </div>
  </div>
</template>

<style scoped>
.pg {
  margin-top: 16px;
}
.pg-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}
.pg-seg {
  display: inline-flex;
  padding: 3px;
  border-radius: 10px;
  background: var(--vp-c-default-soft);
}
.pg-seg button {
  padding: 6px 14px;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  color: var(--vp-c-text-2);
  transition:
    background 0.15s,
    color 0.15s;
}
.pg-seg button.on {
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
}
.pg-hint {
  font-size: 13px;
  color: var(--vp-c-text-2);
}
.pg-hint kbd {
  padding: 1px 6px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 5px;
  font-family: var(--vp-font-family-mono);
  font-size: 12px;
}
.pg-groups {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}
.pg-group {
  padding: 12px 14px 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  background: var(--vp-c-bg-soft);
}
.pg-group h3 {
  margin: 0 0 10px;
  padding: 0;
  border: 0;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--vp-c-text-2);
}
.pg-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.pg-actions button,
.pg-chip {
  padding: 5px 11px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 8px;
  background: var(--vp-c-bg);
  font-size: 13px;
  transition:
    border-color 0.15s,
    color 0.15s;
}
.pg-actions button:hover:not(:disabled) {
  border-color: var(--vp-c-brand-1);
  color: var(--vp-c-brand-1);
}
.pg-actions button:disabled {
  opacity: 0.5;
  cursor: wait;
}
.pg-target {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 16px;
  padding: 14px 16px;
  border: 1px dashed var(--vp-c-brand-1);
  border-radius: 12px;
  background: var(--vp-c-brand-soft);
  font-size: 14px;
  transition: background 0.2s;
}
.pg-target.alt {
  background: rgba(234, 179, 8, 0.18);
  border-color: #ca8a04;
}
.pg-host {
  position: relative;
  height: 560px;
  border: 1px solid var(--vp-c-divider);
  border-radius: 12px;
  overflow: hidden;
  box-shadow: var(--vp-shadow-2);
}
.pg-loading {
  display: grid;
  place-items: center;
  height: 100%;
  color: var(--vp-c-text-2);
  font-size: 14px;
}
</style>
