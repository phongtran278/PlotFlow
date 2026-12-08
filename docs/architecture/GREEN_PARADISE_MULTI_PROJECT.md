# Vinhomes Green Paradise trong PlotFlow

Pilot dùng entry và bundle staging độc lập. Sales core nhận project profile và vịnh/giỏ đã chọn. Trình duyệt lưu dữ liệu theo dự án. Entry này không gọi State API.

## Cấu hình và phạm vi dữ liệu

| Thành phần | Nơi quản lý |
|---|---|
| Đọc CSV, chuẩn hóa mã căn và dữ liệu bán hàng | `app/src/core/sales/` |
| Cấu hình dự án, vịnh, giỏ, tên và thứ tự giá | `app/src/projects/vinhomes-green-paradise/profile.js` |
| UI chọn vịnh và giỏ, Overview, Detail | `app/src/product/ProjectInventoryPreview.jsx` |
| Dữ liệu căn như diện tích, loại hình, mã mẫu nhà | Project + vịnh + mã căn |
| Danh sách căn, giá, bàn giao và mã chính sách | Project + vịnh + giỏ |
| Ảnh mặt bằng đã duyệt | `/project-media/<projectId>/<zoneId>/<revision>/<filename>` |

| Vịnh | `zoneId` | Giỏ |
|---|---|---|
| Vịnh Ngọc | `vinh-ngoc` | Riêng (`private`), Chung (`common`), VIP (`vip`) |
| Vịnh Tiên | `vinh-tien` | Riêng (`private`), Chung (`common`), VIP (`vip`) |

Hai giỏ trong cùng vịnh dùng chung thông tin vật lý của một căn. Giá và chính sách tra từ giỏ đang mở. Mã căn trùng giữa hai vịnh được giữ riêng. Import thay danh sách của giỏ đang chọn sau khi kiểm tra toàn file. Trường thông tin căn có giá trị cập nhật hồ sơ chung của vịnh, ô trống giữ lại giá trị đã có. Xóa giỏ chỉ gỡ các căn khỏi giỏ đó. Pilot cũ chưa có vịnh/giỏ, nên cần nhập lại CSV với đủ mã phạm vi.

## Kiểm thử staging

Tại `app`, chạy `npm ci` rồi `npx vite build --config vite.project-preview.config.js`. Mở `/project-preview.html?project=vinhomes-green-paradise` từ bundle staging. Workflow **Green Paradise staging preview** build bundle riêng, kiểm thử Chromium ở 1440 px và 390 px, rồi lưu artifact static. Cấu hình Worker staging chỉ chứa assets tĩnh, không có route của Saigon Park hay binding backend.

CSV thử cho Vịnh Ngọc, giỏ Chung:

```csv
projectId,zoneId,inventoryId,unitCode,type,handover,landArea,constructionArea,floors,priceStandard,priceEarly,policyReference
vinhomes-green-paradise,vinh-ngoc,common,TEST-001,Liền kề,Hoàn thiện,100,250,3,12345670000,11800000000,PILOT
```

Dùng một vịnh/giỏ cho mỗi file. CSV sai dự án, sai vịnh/giỏ, trùng mã sau chuẩn hóa hoặc giá sai định dạng bị từ chối trước khi thay giỏ. Khi có ảnh tổng thể, điền `assets.previewRevision` và `assets.overviewPreview` ở cấu hình của vịnh rồi đặt ảnh đúng đường dẫn trên host staging.

## Trước khi mở workspace thật

1. Chốt Sheet, PDF, bảng mã căn, bộ nhận diện và chính sách. Nối PDF, mặt bằng, locator và renderer qua cấu hình dự án. Khi làm artwork, dùng phiên bản mặt bằng trong khóa vị trí/crop/pin.
2. Cấu hình quyền và đích lưu riêng theo project/vịnh/giỏ trước khi đưa dữ liệu thật vào cloud. Kiểm tra Viewer, xung đột cập nhật và duyệt lại khi giá thay đổi.
3. Kiểm thử ảnh xuất và chuyển dự án bằng bộ mẫu đã duyệt. Chạy hồi quy luồng Saigon Park trước khi cân nhắc gắn workspace Cần Giờ vào ứng dụng chính.
