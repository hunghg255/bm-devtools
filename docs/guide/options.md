# Tuỳ chọn

```ts
createDevtools({
  container: document.body,
  inline: false,
  tools: ['console', 'elements', 'network', 'storage'],
  defaultTool: 'console',
  theme: 'system',
  accent: '#7c3aed',
  open: false,
  launcher: true,
  dock: 'bottom',
  hotkey: 'ctrl+shift+e',
  zIndex: 2147483000,
})
```

| Tuỳ chọn      | Kiểu                                    | Mặc định      | Ghi chú                                                                                 |
| ------------- | --------------------------------------- | ------------- | --------------------------------------------------------------------------------------- |
| `container`   | `HTMLElement`                           | `<html>`      | Nơi gắn devtools                                                                        |
| `inline`      | `boolean`                               | `false`       | Lấp đầy `container` thay vì nổi đè lên trang                                            |
| `tools`       | `(BuiltinToolName \| ToolDefinition)[]` | cả 4 tool     | `'console' \| 'elements' \| 'network' \| 'storage'` hoặc [tool tự viết](./custom-tools) |
| `defaultTool` | `string`                                | tool đầu tiên |                                                                                         |
| `theme`       | `'light' \| 'dark' \| 'system'`         | `'system'`    | Đổi trên UI thì được lưu lại                                                            |
| `accent`      | CSS color                               | xanh dương    | Màu nhấn                                                                                |
| `open`        | `boolean`                               | `false`       | Mở panel ngay khi tạo (chế độ nổi)                                                      |
| `launcher`    | `boolean`                               | `true`        | Nút nổi, kéo thả được, có chấm đỏ đếm lỗi                                               |
| `dock`        | `'bottom' \| 'right'`                   | `'bottom'`    | Kéo mép panel để đổi kích thước                                                         |
| `hotkey`      | `string`                                | —             | Ví dụ `'ctrl+shift+e'`, `'mod+\`'` (`mod` là ⌘ trên macOS, Ctrl ở hệ khác)              |
| `zIndex`      | `number`                                | `2147483000`  |                                                                                         |

## Cài đặt trong panel

Nút ⚙ trên thanh tiêu đề mở trang cài đặt. Các lựa chọn được lưu trong `localStorage` (tiền tố `bm-devtools:`):

- **Giao diện** — theme, vị trí dock.
- **Console** — bắt `window.console`, bắt lỗi chưa xử lý, bật / tắt ô JavaScript, tự mở panel khi có lỗi, số log tối đa.
- **Storage** — ẩn các key nội bộ của bm-devtools.
- **Khôi phục mặc định** — xoá mọi lựa chọn đã lưu và tải lại trang.
