# PlotFlow QA checkpoint

Bản bàn giao công khai · 29/11/2026

- Repo: `phongtran278/PlotFlow`. Nhánh QA: `qa/project-workspace-boundary-20261125`. Frontend: `app`.
- QA HEAD lúc bàn giao: `4930bff6385ebc25340dee236f24419fe359cb09`. Xác minh lại HEAD và version nhận traffic trước khi làm tiếp.

## Mốc đã xác minh

- [PR #110](https://github.com/phongtran278/PlotFlow/pull/110) và [PR #112](https://github.com/phongtran278/PlotFlow/pull/112) đã merge QA. Detail có sáu thông số và năm ô giá. Giá gốc Detail đối chiếu khớp 20/20 căn theo bảng nguồn. F5 tải lại Google Sheet đang kết nối. Cột G là Lộ giới, cột Q là Số tầng. Excel nhập từ máy cần nhập lại sau khi sửa. Staging đã xác nhận các thay đổi này ở version `c22b364c`; kiểm tra lại version hiện tại khi tiếp tục.
- [PR #113](https://github.com/phongtran278/PlotFlow/pull/113) đã merge QA. [Homepage công khai](https://plotflow.phongtran.tech/) đã xác minh trên version `ef1f4c2c`. Phiên chưa đăng nhập mở được trang, nút Login dẫn tới Cloudflare Access của workspace staging. Homepage dùng build riêng `npm run build:homepage` trong `app`, output `app/homepage/dist`. Merge QA chưa tự cập nhật homepage trên domain chính.
- [PR #111](https://github.com/phongtran278/PlotFlow/pull/111) về tự động khớp kiến trúc nhà vẫn mở lúc bàn giao. Xác minh lại trạng thái và phạm vi dữ liệu đã đối chiếu trước khi tích hợp.

## Tiếp tục

1. Ưu tiên yêu cầu mới của Phong. Nếu chưa có yêu cầu mới, rà Overview và Detail trong trình duyệt, sửa lỗi UI có bước tái hiện và bằng chứng ngắn.
2. Staging chỉ xem và xuất file. Thử các thao tác ghi trên fixture cô lập. Giữ dữ liệu, cài đặt, Access, State API và ETag. Thay đổi nghiệp vụ cần Phong duyệt.
3. Tạo nhánh từ QA HEAD, mở PR vào QA và chạy CI. Phân biệt kết quả fixture, staging và mục chưa kiểm tra. Xác nhận version tương ứng thực sự nhận traffic trước khi bàn giao.
4. Ghi mốc mới và bước tiếp theo vào checkpoint làm việc. Bản công khai chỉ gồm thông tin bàn giao dùng được từ tài khoản khác.
