# Tự viết tool

Một tool là một object `{ name, title, icon, mount(el, ctx) }`. `mount` nhận phần tử của tab và một `ctx`, trả về (tuỳ chọn) API công khai và các hook vòng đời.

```ts
import { createDevtools, defineTool } from 'bm-devtools'

const redux = defineTool<{ refresh(): void }>({
  name: 'redux',
  title: 'Redux',
  icon: 'database', // tên icon có sẵn, hoặc chuỗi `<svg>…</svg>`
  mount(el, ctx) {
    const prefs = ctx.prefs({ expanded: true }) // lưu vào localStorage, tách theo tool
    ctx.addStyle('.my-tool { padding: 12px }') // CSS được chèn vào shadow root
    ctx.addSettings({
      title: 'Redux',
      items: [
        {
          type: 'switch',
          label: 'Mở rộng mặc định',
          get: () => prefs.get('expanded'),
          set: (v) => prefs.set('expanded', v),
        },
      ],
    })

    const render = () =>
      (el.innerHTML = `<pre class="my-tool">${JSON.stringify(store.getState(), null, 2)}</pre>`)
    const unsubscribe = store.subscribe(render)

    return {
      api: { refresh: render }, // devtools.get('redux')?.refresh()
      onShow: render, // tab được mở
      onHide() {}, // tab bị ẩn
      destroy: unsubscribe, // tool bị gỡ / devtools.destroy()
    }
  },
})

createDevtools({ tools: ['console', 'network', redux] })
// hoặc thêm sau: devtools.add(redux) / devtools.remove('redux')
```

## `ctx`

| Thuộc tính                    | Mô tả                                                            |
| ----------------------------- | ---------------------------------------------------------------- |
| `devtools`                    | Instance devtools                                                |
| `theme` / `onThemeChange(cb)` | Theme hiện tại và lắng nghe thay đổi                             |
| `inline`                      | Đang ở chế độ inline hay không                                   |
| `prefs(defaults)`             | Kho lưu trữ có kiểu, tách theo tool: `get / set / watch / reset` |
| `addSettings(section)`        | Thêm mục vào trang cài đặt (`switch`, `select`, `button`)        |
| `addStyle(css)`               | Chèn CSS vào shadow root                                         |
| `setBadge(n, tone)`           | Số trên tab; `'error'` cộng vào chấm đỏ của launcher             |
| `notify(msg, tone)`           | Hiện toast                                                       |
| `copy(text, msg?)`            | Copy vào clipboard kèm toast                                     |
| `isOwnElement(node)`          | Node có thuộc UI của devtools không                              |

Mọi thứ đăng ký qua `ctx` (style, settings, listener theme) được dọn tự động khi tool bị gỡ.
