# Nhúng vào Drawer / Modal

Ở chế độ `inline`, panel lấp đầy `container` và luôn mở. Không có nút nổi, nút dock hay nút đóng — việc đóng / mở do component chứa nó lo.

```ts
import { createDevtools } from 'bm-devtools'

const devtools = createDevtools({ container: document.querySelector('#panel')!, inline: true })
// …
devtools.destroy() // trả lại console / fetch / XHR gốc và gỡ toàn bộ DOM
```

Bố cục co giãn theo **bề rộng của panel** (container query) chứ không theo viewport, nên vẫn gọn khi đặt trong drawer hẹp.

## React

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

## Vue

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import type { Devtools } from 'bm-devtools'

const el = ref<HTMLElement>()
let dt: Devtools | undefined

onMounted(async () => {
  const { createDevtools } = await import('bm-devtools')
  dt = createDevtools({ container: el.value!, inline: true })
})
onBeforeUnmount(() => dt?.destroy())
</script>

<template>
  <div ref="el" style="height: 100%" />
</template>
```

## Lưu ý

::: warning Hộp thoại phải không chặn trang
Khi đặt trong Modal / Drawer, hộp thoại đó phải **non-modal** (không có lớp phủ chặn tương tác). Nếu chặn, công cụ chọn phần tử của tab Elements sẽ không bấm được vào trang.
:::

::: info Một instance mỗi trang
Gọi `createDevtools()` lần hai sẽ trả về instance cũ kèm cảnh báo. Gọi `destroy()` trước khi tạo lại (ví dụ khi đổi từ nổi sang inline).
:::
