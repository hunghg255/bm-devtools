---
title: Playground
aside: false
---

# Playground

Bấm các nút bên dưới để sinh log, request, dữ liệu storage rồi xem kết quả trong bm-devtools. Chuyển sang chế độ **Nổi đè lên trang** để thử nút launcher kéo thả, dock dưới / phải và kéo mép panel để đổi kích thước.

<ClientOnly>
  <Playground />
</ClientOnly>

::: tip Gợi ý

- Gõ `document.title`, `{a: 1}` hoặc `$0` (phần tử đang chọn ở tab Elements) vào ô JavaScript ở cuối tab Console. Dùng ↑ / ↓ để xem lại lệnh cũ.
- Bấm vào một request ở tab Network để xem Headers / Preview / Response, copy dạng cURL.
- Nút **Log 5 000 dòng** cho thấy trang vẫn mượt: chỉ phần đang xem được dựng trong DOM.

:::
