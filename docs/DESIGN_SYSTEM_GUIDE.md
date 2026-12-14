# PlotFlow Design System Guide / Hướng dẫn nâng cấp Design System

> Tài liệu này dành cho chủ dự án và các phiên AI tiếp quản khi cần thay đổi giao diện, màu sắc, typography, khoảng cách hoặc component dùng chung trên toàn PlotFlow mà **không** phải đi vá từng màn hình.

---

## 1. Kiến trúc Design System hiện tại (Single Source of Truth)

### A. Design Tokens (Biến gốc toàn app)
File gốc: [`app/src/styles/plotflow-tokens.css`](../app/src/styles/plotflow-tokens.css)

Các nhóm token đã có sẵn:
- **Màu thương hiệu & trạng thái:** `--pf-brand-accent`, `--pf-brand-accent-soft`, `--pf-danger`, `--pf-warning`
- **Nền, chữ & viền:** `--pf-ink`, `--pf-ink-2`, `--pf-muted`, `--pf-muted-soft`, `--pf-surface`, `--pf-surface-raised`, `--pf-line`, `--pf-line-soft`
- **Bo góc (Radius):** `--pf-radius-control`, `--pf-radius-card`, `--pf-radius-panel`, `--pf-radius-pill`
- **Kích thước control & layout:** `--pf-control-h-compact`, `--pf-control-h`, `--pf-control-h-comfortable`, `--pf-toolbar-h`, `--pf-sidebar-w`, `--pf-inspector-w`
- **Hiệu ứng kính & đổ bóng:** `--pf-glass-fill`, `--pf-glass-border`, `--pf-glass-shadow`, `--pf-glass-blur`, `--pf-shadow-card`, `--pf-shadow-popover`
- **Typography & Motion:** `--pf-type-*`, `--pf-text-*`, `--pf-leading-*`, `--pf-ease-standard`, `--pf-duration-*`

### B. Component Owners (File sở hữu chuẩn)
- **Nút bấm (`<Button>`):** [`app/src/components/Button.jsx`](../app/src/components/Button.jsx) & [`app/src/components/Button.css`](../app/src/components/Button.css) (`.pf-button`, `.pf-button--primary`, `.pf-button--secondary`, `.pf-button--quiet`, `.pf-button--selected`, `--sm`/`--md`/`--lg`)
- **Thanh điều hướng:** [`GlobalNav.css`](../app/src/components/GlobalNav.css), [`WorkspaceNav.css`](../app/src/product/WorkspaceNav.css)
- **Design System Preview / Controls:** `app/src/design-system/`

---

## 2. Quy trình 3 bước khi muốn nâng cấp Design System

Khi bạn muốn đổi giao diện (ví dụ: đổi màu chủ đạo, đổi độ bo góc, đổi style nút `primary`, đổi font hoặc chiều cao thanh công cụ), yêu cầu AI làm đúng 3 bước sau:

1. **Bước 1 — Sửa Design Tokens trước:**
   Cập nhật các biến `--pf-*` trong [`app/src/styles/plotflow-tokens.css`](../app/src/styles/plotflow-tokens.css).
   *(Lưu ý: kiểm tra xem có file nào đang khai báo đè lại `--pf-*` cục bộ như `HomeLanding.css` hay `--pf-detail-*` trong `DetailHomeLanguage.css` không; nếu có thì gom về dùng chung `plotflow-tokens.css`).*

2. **Bước 2 — Sửa đúng file CSS của Component Owner:**
   Ví dụ muốn đổi kiểu nút `primary` -> sửa `.pf-button--primary` trong [`app/src/components/Button.css`](../app/src/components/Button.css).
   **Tuyệt đối không** tạo file vá mới (`*Fix*`, `*Polish*`, `*Override*`, `*Final*`) và **không** thêm `!important` đè ở màn hình riêng lẻ.

3. **Bước 3 — Kiểm tra trần nợ & Regression bằng CI:**
   - Chạy `node --test app/tests/architecture-debt-ceiling.test.mjs` để chắc chắn số lượng `!important` không vượt trần (và hạ trần xuống nếu đã dọn bớt).
   - Mở PR và xác nhận `PlotFlow app checks` + `PlotFlow masterplan and browser regression` (`media`) pass toàn bộ trước khi merge.

---

## 3. Nợ kỹ thuật CSS còn đang dọn dần (cần lưu ý)
Các vùng sau hiện vẫn còn rule đè từ các đợt phát triển trước, đang được gom dần về Component Owner:
- `app/src/App.css`, `app/src/product/DetailExperience.css`
- `app/src/product/OverviewControlRailRuntime.css`, `app/src/product/OverviewControlRailTwoRows.css`, `app/src/product/OverviewFinalPolish.css`
- `app/src/styles/buttonToneRefinement.css` (chỉ còn phần Detail; phần Home đã gỡ bỏ)
- `HomeLanding.css` (còn khai báo lại một số biến `--pf-*` trên `.pf-home`) và `DetailHomeLanguage.css` (dùng `--pf-detail-*`).

Khi đụng tới các vùng này, ưu tiên **xóa rule đè / bỏ `!important` / chuyển về `--pf-*`** thay vì viết thêm rule mới chồng lên.
