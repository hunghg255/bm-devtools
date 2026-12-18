# bm-devtools

DevTools chạy ngay trong trang web: **Console · Elements · Network · Storage**. Có thể nhúng ở bất kỳ đâu: nổi đè lên trang, hoặc vẽ trong một phần tử như drawer, modal hay split pane.

[![npm](https://img.shields.io/npm/v/bm-devtools?color=2563eb)](https://www.npmjs.com/package/bm-devtools)
[![size](https://img.shields.io/bundlejs/size/bm-devtools?label=gzip&color=2563eb)](https://bundlejs.com/?q=bm-devtools)
[![CI](https://github.com/hunghg255/bm-devtools/actions/workflows/main.yml/badge.svg)](https://github.com/hunghg255/bm-devtools/actions/workflows/main.yml)

📖 **Tài liệu & Playground:** https://hunghg255.github.io/bm-devtools/

- Một file duy nhất, **không có dependency lúc chạy**, khoảng **86 kB minify / 28 kB gzip** (ESM và IIFE).
- Nhẹ cho trang: `console.*` chỉ lưu bản ghi, còn dòng log chỉ được dựng khi panel đang mở, gom vào một frame và chỉ giữ ~120 dòng mới nhất trong DOM (kéo lên để xem dòng cũ hơn). Network cũng cập nhật theo frame và giữ tối đa 1000 request.
- UI nằm trong Shadow DOM nên không đụng CSS của trang và trang cũng không đụng CSS của nó.
- Giao diện sáng / tối / theo hệ thống, đổi được màu nhấn. Bố cục co giãn theo **bề rộng của panel** chứ không theo viewport, nên vẫn đẹp khi nhét vào drawer hẹp.
- Hỗ trợ Chrome / Edge 111+, Safari 16.2+, Firefox 113+ (build ES2022, dùng container query và `color-mix`).

## Cài đặt

```bash
pnpm add -D bm-devtools
```

## Dùng nhanh

```ts
import { createDevtools } from 'bm-devtools'

// Nút nổi góc phải + panel dock dưới. Nên gọi càng sớm càng tốt để bắt đủ log / request.
const devtools = createDevtools()
```

Chỉ bật khi cần, và tải lazy để không làm nặng bundle chính:

```ts
if (import.meta.env.DEV || location.search.includes('devtools')) {
  import('bm-devtools').then(({ createDevtools }) => createDevtools({ hotkey: 'ctrl+shift+e' }))
}
```

Hoặc dùng thẻ `<script>`, không cần bundler:

```html
<script src="https://unpkg.com/bm-devtools/dist/bm-devtools.iife.js" data-auto></script>
<!-- data-open để mở sẵn panel; nếu không có data-auto thì gọi window.bmDevtools.createDevtools() -->
```

## Nhúng vào một phần tử (inline)

```ts
const devtools = createDevtools({ container: document.querySelector('#panel')!, inline: true })
// …
devtools.destroy() // trả lại console / EventTarget gốc và gỡ toàn bộ DOM
```

Ở chế độ `inline`, panel lấp đầy `container` và luôn mở. Không có nút nổi, nút dock hay nút đóng: việc đóng/mở do component chứa nó lo.

### React (ví dụ với Drawer của bm-ui)

```tsx
import { useEffect, useRef } from 'react'
import type { Devtools } from 'bm-devtools'

export function BmDevtools() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let dt: Devtools | undefined
    let cancelled = false
    import('bm-devtools').then(({ createDevtools }) => {
      if (!cancelled) dt = createDevtools({ container: ref.current!, inline: true })
    })
    return () => {
      cancelled = true
      dt?.destroy()
    }
  }, [])
  return <div ref={ref} style={{ height: '100%' }} />
}
```

> Khi đặt trong Modal / Drawer, hộp thoại đó phải **không chặn trang** (non-modal). Nếu chặn, công cụ chọn phần tử của tab Elements sẽ không bấm được vào trang.
>
> Mỗi trang chỉ có **một** instance. Gọi `createDevtools()` lần hai sẽ trả về instance cũ kèm cảnh báo.

## Tuỳ chọn

| Tuỳ chọn      | Kiểu                                    | Mặc định      | Ghi chú                                                                    |
| ------------- | --------------------------------------- | ------------- | -------------------------------------------------------------------------- |
| `container`   | `HTMLElement`                           | `<html>`      | Nơi gắn devtools                                                           |
| `inline`      | `boolean`                               | `false`       | Lấp đầy `container` thay vì nổi đè lên trang                               |
| `tools`       | `(BuiltinToolName \| ToolDefinition)[]` | cả 4 tool     | `'console' \| 'elements' \| 'network' \| 'storage'` hoặc tool tự viết      |
| `defaultTool` | `string`                                | tool đầu tiên |                                                                            |
| `theme`       | `'light' \| 'dark' \| 'system'`         | `'system'`    | Đổi trên UI thì được lưu lại                                               |
| `accent`      | CSS color                               | xanh dương    |                                                                            |
| `open`        | `boolean`                               | `false`       | Mở panel ngay khi tạo (chế độ nổi)                                         |
| `launcher`    | `boolean`                               | `true`        | Nút nổi, kéo thả được, có chấm đỏ đếm lỗi                                  |
| `dock`        | `'bottom' \| 'right'`                   | `'bottom'`    | Kéo mép panel để đổi kích thước                                            |
| `hotkey`      | `string`                                | —             | Ví dụ `'ctrl+shift+e'`, `'mod+\`'` (`mod` là ⌘ trên macOS, Ctrl ở hệ khác) |
| `zIndex`      | `number`                                | `2147483000`  |                                                                            |

## API

```ts
devtools.show('network')    // mở panel (và chuyển sang tool chỉ định)
devtools.hide() / .toggle()
devtools.select('console')  // chuyển tool mà không đổi trạng thái mở / đóng
devtools.setTheme('dark')
devtools.notify('Đã lưu', 'success')
devtools.on('show' | 'hide' | 'select' | 'theme' | 'destroy', handler) // trả về hàm huỷ đăng ký
devtools.destroy()

devtools.get('console')?.log('hi')         // ConsoleApi: log/info/warn/error/table/clear/evaluate/filter/setGlobal…
devtools.get('network')?.requests()        // NetworkApi: clear/requests/record
devtools.get('elements')?.select(el)       // ElementsApi: select/inspect
devtools.get('storage')?.refresh()

getDevtools() // lấy instance hiện tại (nếu có)
```

### Tự viết tool

```ts
import { defineTool } from 'bm-devtools'

const redux = defineTool<{ refresh(): void }>({
  name: 'redux',
  title: 'Redux',
  icon: 'database', // tên icon có sẵn, hoặc chuỗi `<svg>…</svg>`
  mount(el, ctx) {
    const prefs = ctx.prefs({ expanded: true }) // lưu vào localStorage, tách theo tool
    ctx.addSettings({ title: 'Redux', items: [/* switch / select / button */] })
    ctx.addStyle('.my-tool { padding: 12px }') // CSS được chèn vào shadow root
    const render = () =>
      (el.innerHTML = `<pre class="my-tool">${JSON.stringify(store.getState(), null, 2)}</pre>`)
    const unsubscribe = store.subscribe(render)
    return {
      api: { refresh: render },
      onShow: render,
      destroy: unsubscribe,
    }
  },
})

createDevtools({ tools: ['console', 'network', redux] })
```

`ctx` còn có: `theme`, `onThemeChange(cb)`, `inline`, `notify(msg)`, `copy(text)`, `setBadge(n, 'error' | 'warn')`, `isOwnElement(node)` và `devtools`.

## Hiệu năng

|                                                      | bm-devtools   |
| ---------------------------------------------------- | ------------- |
| Dung lượng (minify / gzip)                           | 86 kB / 28 kB |
| Khởi tạo                                             | ~58 ms        |
| Phần cộng thêm khi gọi 5000 `console.log` (panel mở) | ~60 ms        |
| Heap tăng thêm sau 10 000 log                        | ~0.4 MB       |

Cách đo và chi tiết: [docs → Hiệu năng](https://hunghg255.github.io/bm-devtools/guide/performance).

## Phát triển

```bash
pnpm dev          # playground Vite 8: http://localhost:5173 (thêm ?inline để xem chế độ nhúng)
pnpm docs:dev     # trang tài liệu VitePress (có trang Playground)
pnpm test         # vitest + happy-dom
pnpm typecheck    # tsc 7
pnpm lint         # oxlint
pnpm format       # oxfmt
pnpm build        # tsdown → dist/index.js (ESM + .d.ts), dist/bm-devtools.iife.js
pnpm run check    # tất cả các bước trên (CI)
```

## Phát hành

Đặt `version` trong `package.json`, commit, rồi đẩy tag cùng tên:

```bash
git tag v1.0.0 && git push origin v1.0.0
```

Workflow **Release** chạy `pnpm run check`, publish lên npm bằng secret `NPM_TOKEN` (bản `-alpha` / `-beta` vào dist-tag `next`) và tạo GitHub Release. Workflow **Docs** tự deploy trang tài liệu lên GitHub Pages khi push vào `main`.

```

## License

MIT — xem [LICENSE](./LICENSE).
```
