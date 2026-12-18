---
layout: home

hero:
  name: bm-devtools
  text: DevTools ngay trong trang web
  tagline: Console · Elements · Network · Storage — nhẹ 28 kB gzip, không dependency, nhúng được vào bất kỳ đâu.
  image:
    src: /logo.svg
    alt: bm-devtools
  actions:
    - theme: brand
      text: Bắt đầu
      link: /guide/getting-started
    - theme: alt
      text: Mở Playground
      link: /playground

features:
  - icon: 📦
    title: Siêu nhẹ
    details: Một file ESM / IIFE ~86 kB (28 kB gzip), không có dependency lúc chạy. Có thể tải lazy chỉ khi cần.
  - icon: ⚡
    title: Không làm chậm trang
    details: console.* chỉ lưu bản ghi; dòng log được dựng theo frame khi panel mở và chỉ giữ phần đang xem trong DOM.
  - icon: 🧩
    title: Nhúng ở đâu cũng được
    details: Nổi đè lên trang với nút kéo thả, hoặc chế độ inline lấp đầy một Drawer, Modal, split pane.
  - icon: 🎨
    title: Giao diện hiện đại
    details: Sáng / tối / theo hệ thống, màu nhấn tuỳ chỉnh, Shadow DOM tách biệt CSS, bố cục co giãn theo bề rộng panel.
  - icon: 🔌
    title: API gọn, dễ mở rộng
    details: createDevtools() trả về một instance có kiểu đầy đủ; tự viết tool riêng bằng defineTool().
  - icon: 📱
    title: Tốt trên mobile
    details: Thao tác cảm ứng, safe-area, tab thu gọn chỉ còn icon trên màn hình hẹp.
---
