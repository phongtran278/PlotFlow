# Vinhomes Green Paradise trong PlotFlow

Nhánh pilot dựa trên dòng release Saigon Park. Entry preview độc lập dùng cùng catalog và sales core. Preview lưu CSV trên trình duyệt theo project ID. Các route ứng dụng và cấu hình triển khai hiện tại đi theo entry cũ.

## Hợp đồng giữa lõi và dự án

| Dùng chung | Cấu hình Cần Giờ |
|---|---|
| Chuẩn hóa dòng bán hàng, mã căn và giá cho Overview/Detail | ID, tên hiển thị, tone, ánh xạ cột và tên/thứ tự giá trong profile |
| Kho local theo project và bộ lọc bàn giao | Tên phân khu, loại sản phẩm, nhóm bàn giao và cấu trúc giỏ sau khi có Sheet |
| Quy tắc phiên bản media theo dự án | Mặt bằng và ảnh được duyệt dưới `/project-media/<projectId>/<revision>/` |
| Luồng locate → highlight → compose → review → export dự kiến dùng chung | Mã lô, trang PDF, ảnh mẫu, bố cục, font, logo và chính sách theo hồ sơ Cần Giờ |

80/20 là hướng tái sử dụng. Preview đã dùng lại parser CSV, chuẩn hóa dòng Overview/Detail, chuẩn hóa mã căn và kho dữ liệu local. Locator, crop, pin, highlight, connector, review, export và cộng tác cần tiếp tục tách cấu hình từ các runtime còn gắn mặt bằng Saigon Park.

## Chạy pilot

Tại thư mục `app`, chạy `npm ci` rồi `npx vite --host 127.0.0.1`. Mở `/project-preview.html?project=vinhomes-green-paradise`. Build riêng bằng `npx vite build --config vite.project-preview.config.js`. Build này loại public assets của app chính. Để thử ảnh tổng thể đã duyệt, cấu hình `profile.assets.previewRevision` và `profile.assets.overviewPreview`, rồi đặt ảnh vào đúng đường dẫn của host preview. App chỉ dựng URL trong thư mục dự án và phiên bản tương ứng.

CSV thử có dữ liệu giả:

```csv
projectId,unitCode,zone,type,handover,landArea,constructionArea,floors,priceStandard,priceEarly
vinhomes-green-paradise,TEST-001,Khu mẫu,Liền kề,Hoàn thiện,100,250,3,12345670000,11800000000
vinhomes-green-paradise,TEST-002,Khu mẫu,Liền kề,Xây thô,110,260,3,12700000000,12100000000
```

Key dữ liệu pilot là `plotflow:<projectId>:inventory-preview:v1`. Dòng sai dự án, trùng mã sau chuẩn hóa hoặc giá không phải số nguyên VND bị từ chối trước khi thay giỏ. Entry preview không gọi State API. Dữ liệu gốc và cache giỏ nằm ngoài cloud state.

## Điều kiện mở workspace thật

1. Chốt phiên bản Sheet, sơ đồ, bảng đối chiếu mã và bộ nhận diện. Xác nhận ý nghĩa và thứ tự giá, chính sách, nhóm giỏ và chuẩn bàn giao.
2. Nối locator và renderer qua profile dự án. Tách cấu hình PDF và asset khỏi runtime Saigon Park trước khi bật cho Cần Giờ. Ràng buộc vị trí/crop/pin với `projectId + unitCode + masterplanRevision`. Hồ sơ căn lưu theo `projectId + unitCode`. Giỏ và giá tách theo `projectId + inventoryId`.
3. Trên môi trường cô lập, cấu hình quyền theo dự án, đích lưu trữ riêng và kênh presence theo project/giỏ. Client chỉ tải dữ liệu của route đã được cấp quyền. Kiểm cùng một mã căn ở cả hai dự án, Viewer, cập nhật đồng thời, xung đột ETag và duyệt lại khi giá đổi. Dùng secrets, Blob, PostgreSQL và namespace realtime riêng cho pilot.
4. Đối chiếu các mã pilot, PNG/PDF, tỷ lệ xuất và luồng chuyển dự án. Kiểm hồi quy Saigon Park với cấu hình hiện hữu. Chỉ gắn route và tài nguyên đã duyệt sau khi kiểm chứng cô lập. Thu hồi pilot bằng cách gỡ entry preview trên host thử.
