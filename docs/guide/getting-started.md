# Cài đặt & dùng nhanh

## Cài đặt

::: code-group

```bash [pnpm]
pnpm add -D bm-devtools
```

```bash [npm]
npm i -D bm-devtools
```

```bash [yarn]
yarn add -D bm-devtools
```

:::

## Dùng nhanh

```ts
import { createDevtools } from 'bm-devtools'

// Nút nổi góc phải + panel dock dưới.
// Nên gọi càng sớm càng tốt để bắt đủ log / request.
const devtools = createDevtools()
```

## Chỉ bật khi cần

Tải lazy để không làm nặng bundle chính — devtools chỉ được tải khi đang dev hoặc URL có `?devtools`:

```ts
if (import.meta.env.DEV || location.search.includes('devtools')) {
  import('bm-devtools').then(({ createDevtools }) => createDevtools({ hotkey: 'ctrl+shift+e' }))
}
```

## Dùng thẻ `<script>`

Không cần bundler:

```html
<script src="https://unpkg.com/bm-devtools/dist/bm-devtools.iife.js" data-auto></script>
```

- `data-auto` — tự gọi `createDevtools()` khi tải xong.
- `data-open` — mở sẵn panel.
- Không có `data-auto` thì tự gọi `window.bmDevtools.createDevtools({ … })`.

## Có gì trong từng tab

| Tab          | Tính năng                                                                                                                                                               |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Console**  | Lọc theo level kèm số đếm, ô tìm kiếm, `printf` (`%s %d %o %c`), group, table, count, time, gộp log trùng, ô chạy JavaScript nhiều dòng có lịch sử ↑/↓, `$0`–`$4`, `$_` |
| **Elements** | Cây DOM tự cập nhật, chọn phần tử trên trang, attribute, style giữ shorthand (kể cả trong `@media` / `@supports`), computed + box model                                 |
| **Network**  | fetch / XHR, Headers / Payload / Preview (cây JSON, ảnh) / Response, copy cURL, sắp xếp theo cột                                                                        |
| **Storage**  | localStorage / sessionStorage / cookie, xem JSON, sửa và xoá                                                                                                            |

Tiếp theo: [nhúng vào Drawer / Modal](./embedding) hoặc thử ngay ở [Playground](/playground).
