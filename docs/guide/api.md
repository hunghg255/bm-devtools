# API

## Instance

`createDevtools()` trả về một `Devtools`:

```ts
devtools.show('network') // mở panel (và chuyển sang tool chỉ định)
devtools.hide()
devtools.toggle()
devtools.select('console') // chuyển tool mà không đổi trạng thái mở / đóng
devtools.setTheme('dark')
devtools.notify('Đã lưu', 'success') // toast: 'success' | 'info' | 'error'
devtools.destroy()

devtools.visible // boolean
devtools.theme // 'light' | 'dark' (đã tính 'system')
devtools.selected // tên tool đang chọn
devtools.version
```

## Sự kiện

```ts
const off = devtools.on('select', (name, previous) => console.log(name, previous))
off() // huỷ đăng ký
```

| Sự kiện   | Tham số             |
| --------- | ------------------- |
| `show`    | —                   |
| `hide`    | —                   |
| `select`  | `name`, `previous`  |
| `theme`   | `'light' \| 'dark'` |
| `destroy` | —                   |

## API của từng tool

`devtools.get(name)` trả về API có kiểu đầy đủ của tool đó (hoặc `undefined` nếu tool không được bật):

```ts
const c = devtools.get('console')
c?.log('hi') // log / info / warn / error / debug / dir / table / html
c?.clear()
c?.evaluate('1 + 2')
c?.filter('error') // chuỗi, RegExp hoặc hàm (entry) => boolean
c?.setGlobal('$store', store) // dùng được trong ô JavaScript

devtools.get('network')?.requests() // NetworkRequest[]
devtools.get('network')?.record(false)
devtools.get('network')?.clear()

devtools.get('elements')?.select(el)
devtools.get('elements')?.inspect(true) // bật công cụ chọn phần tử

devtools.get('storage')?.refresh()
```

## Hàm khác

```ts
import { getDevtools, icon, iconSvg, version } from 'bm-devtools'

getDevtools() // instance hiện tại (nếu có)
icon('terminal', 16) // SVGElement của icon có sẵn
```
