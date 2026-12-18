# Hiệu năng

bm-devtools được thiết kế để **gần như không ảnh hưởng tới trang** khi đang chạy:

- **Không dependency** — một file ~86 kB (28 kB gzip).
- **Console** — `console.*` chỉ lưu bản ghi. Dòng log được dựng lazy, gom một lần mỗi frame, chỉ khi panel đang mở, và DOM chỉ giữ ~120 dòng mới nhất; kéo lên trên thì dòng cũ mới được dựng. Text để lọc chỉ tính khi cần, dòng ngoài màn hình dùng `content-visibility: auto`.
- **Network** — bảng cập nhật mỗi frame một lần khi tab đang mở; giữ tối đa 1000 request để trang chạy lâu không phình bộ nhớ.
- **Elements** — cây DOM chỉ dựng nhánh khi mở, theo dõi thay đổi bằng `MutationObserver` gom theo frame và chỉ khi tab đang mở.

## Số đo

Chrome qua Playwright, trung vị của 5 lần chạy. "Trang trống" là trang không cài devtools, dùng làm mốc; cột so sánh là eruda 3.4.3.

|                                                     | Trang trống | eruda 3.4.3     | bm-devtools       |
| --------------------------------------------------- | ----------- | --------------- | ----------------- |
| Dung lượng (minify / gzip)                          | —           | 500 kB / 151 kB | **86 kB / 28 kB** |
| Khởi tạo (tải script + init)                        | 10 ms       | 263 ms          | **58 ms**         |
| 5000 `console.log` khi panel mở, tới lúc trang rảnh | 219 ms      | 433 ms          | **283 ms**        |
| Heap tăng thêm sau 10 000 log                       | 1.2 MB      | 8 MB            | **1.6 MB**        |
| 200 fetch khi tab Network mở                        | 139 ms      | 208 ms          | 208 ms            |

Phần lớn thời gian của `console.log` là do console gốc của trình duyệt (xem cột trang trống); phần bm-devtools cộng thêm khoảng 60 ms.

::: tip Đánh đổi
Vì dòng log được dựng sau lúc gọi, nếu log một object rồi sửa nó trước khi mở panel, phần xem trước sẽ hiện giá trị mới.
:::
