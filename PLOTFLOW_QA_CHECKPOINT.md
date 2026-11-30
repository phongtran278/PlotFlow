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

## Rà Overview và Detail · 29/11/2026

- QA HEAD xác minh lại: `4930bff6385ebc25340dee236f24419fe359cb09`. Worker UI staging `a2b7a0d3` nhận 100% traffic từ commit này. Worker homepage `ef1f4c2c` nhận 100% traffic, trang trả HTTP 200 với header build `4930bff`.
- Staging chỉ đọc: mở Vinhomes Saigon Park, Overview hiện 0 căn và Detail khoá nút xuất. Sau khi mở endpoint State API qua luồng xác thực thông thường, GET đọc được snapshot. Tải lại UI hiện “Dữ liệu cục bộ chưa được đồng bộ”. Cơ chế bảo vệ giữ cache cục bộ và tạm dừng lưu cloud. Phiên này giữ nguyên cache và dữ liệu. Chưa xác minh được xuất file hoặc dữ liệu 20 căn trên staging.
- Fixture Excel cô lập: nhập 1 căn ở Detail, F5 vẫn thấy căn, sang Overview thấy “Hoàn thiện 1 căn”. 82/82 test frontend đạt. Kiểm tra media đầy đủ còn thiếu vì checkout bỏ tải Git LFS và bước audit asset staging báo thiếu ảnh.
- PR #111 vẫn mở. Theo mô tả PR, đã đối chiếu 27 căn kiểm chứng và bảng 20 căn. Chưa tích hợp. Chưa tái hiện được lỗi UI độc lập với blocker staging nên chưa mở PR hay deploy.
- Bước tiếp theo: dùng phiên staging sạch để rà Overview/Detail ở chế độ chỉ đọc và thử xuất file. Giữ lại phiên có cache cục bộ để tránh mất chỉnh sửa.

## Chuẩn bị chuyển workspace lên domain chính · 29/11/2026

- Phong chốt `https://plotflow.phongtran.tech/` là workspace chính, với màn hình đăng nhập Google gọn tại `/login`. Workspace chỉ mở cho tài khoản được cấp quyền.
- [PR nháp #114](https://github.com/phongtran278/PlotFlow/pull/114) thêm màn hình đăng nhập vào build riêng. Build đạt. Đã kiểm tra khung 320×640 và 1440×900, focus bàn phím và đích cùng domain. [CI](https://github.com/phongtran278/PlotFlow/actions/runs/46240298484) đã chạy.
- Blocker chuyển traffic: Cloudflare Zero Trust hiện chỉ có Cloudflare làm nhà cung cấp danh tính. Cần kết nối Google OAuth, xác nhận tài khoản được phép và kiểm tra luồng Access, State API cùng ETag qua domain mới trước khi chuyển. `plotflow-proxy` vẫn nhận traffic domain chính trên bản `ef1f4c2c`. Lượt này chưa đổi routing, chính sách Access hay triển khai.

## Thiết lập Google OAuth · 29/11/2026

- CI của PR nháp #114 đã đạt. Đã tạo dự án Google Cloud riêng `plotflow-516208` và mở biểu mẫu Google Auth Platform cho PlotFlow.
- Phong đã chỉ định tài khoản Google đầu tiên được quyền sửa. Địa chỉ sẽ được cấu hình trong chính sách Access dành cho workspace.
- Blocker: chủ tài khoản cần chọn email hỗ trợ và xác nhận chính sách dữ liệu người dùng của Google trong biểu mẫu OAuth. Sau đó tiếp tục cấu hình OAuth client và kiểm tra đăng nhập. Domain chính, Access và State API chưa thay đổi.

## Kết nối Google với Cloudflare · 29/11/2026

- Google Auth Platform đã xác nhận OAuth configuration được tạo. Đã tạo Web application client dành riêng cho PlotFlow với origin và callback của Cloudflare Access. Form Add Google trong Cloudflare đã mở.
- Blocker: nhập trực tiếp App ID và Client secret vào Cloudflare để lưu phương thức đăng nhập Google. Sau khi kết nối cần kiểm tra tài khoản được quyền sửa, tài khoản ngoài danh sách, và việc tải State API từ domain chính trước khi chuyển traffic. Chưa cấp quyền hay đổi routing.

## Thử Google OAuth · 29/11/2026

- Cloudflare xác nhận đã lưu Google Identity Provider. Nút Test mở đúng màn hình đăng nhập Google.
- Blocker: tài khoản editor chưa đăng nhập trong phiên thử. Đã mở màn hình để Phong xác thực trực tiếp. Chưa xác nhận OAuth callback, chưa cấp quyền production và chưa chuyển routing.

## Worker ứng viên cho domain chính · 29/11/2026

- Cloudflare Test trả “Your connection works!” và nhận đúng tài khoản Google editor Phong đã chỉ định. Bản cấu hình Access riêng cho production đang ở trạng thái chưa lưu, chỉ chọn Google và chuẩn bị điều kiện email cụ thể.
- [PR #114](https://github.com/phongtran278/PlotFlow/pull/114) tại `84b3c249` thêm Worker production, đường State API cùng domain, cấu hình quyền và audience tách riêng cho production. Giữ kiểm tra ETag và bảo vệ cache khác bản máy chủ. 84/84 test UI, 30/30 test State API. [Browser/production build CI](https://github.com/phongtran278/PlotFlow/actions/runs/46242263004) và [State API CI](https://github.com/phongtran278/PlotFlow/actions/runs/46242263052) đạt.
- Cloudflare đã deploy `plotflow-workspace-production` version `5ff9dfc9` từ checkout ghim `84b3c249`, audit asset đạt, 100% active trên Worker riêng. Lần khởi tạo build ghi nhánh mặc định `main` ở dashboard; lệnh build checkout đúng commit ứng viên. Worker mới chưa gắn domain chính.
- Còn chờ bật Access production với email editor đã chỉ định, nối cấu hình audience và quyền production vào State API, rồi chuyển domain từ `plotflow-proxy`. Giữ đường lui là version `ef1f4c2c` và kiểm tra trực tiếp /login, từ chối truy cập ngoài danh sách, GET state và header ETag. Chưa ghi thử vào dữ liệu thật.

## Đã chuyển domain chính · 29/11/2026

- `plotflow.phongtran.tech/*` nhận workspace từ Worker `plotflow-workspace-production`, version `5ff9dfc9` (build ghim commit `84b3c249` trên nền QA đã nghiệm thu). Route fail closed. Giữ Custom Domain của Worker cũ `plotflow-proxy` ở phía sau để có thể rollback bằng cách gỡ route ưu tiên.
- [Trang đăng nhập chính thức](https://plotflow.phongtran.tech/login) trả HTTP 200 cho khách. Khách vào `/`, `/projects`, asset JS của workspace, API state hoặc `/login/x` đều bị chuyển đến Cloudflare Access (HTTP 302). Workspace chỉ dùng Google và policy email editor cụ thể do Phong chỉ định.
- Đã đăng nhập bằng chính tài khoản editor và mở homepage trong app, danh sách dự án, Overview và Detail trên domain chính. GET State API cùng domain đọc được snapshot có dữ liệu của Vinhomes Saigon Park. Phiên thử báo cache cục bộ khác snapshot nên ứng dụng chặn đồng bộ. Giữ nguyên cache và dữ liệu thật. Chưa thử ghi production hoặc đăng nhập bằng một tài khoản Google ngoài danh sách.
- State API Worker `plotflow-state-api-staging` version `e1076ef7` nhận 100% traffic. Triển khai bản vá hẹp trên code đang chạy để thêm audience và ACL riêng khi request đến từ domain chính. Giữ cấu hình staging hiện có và kiểm tra If-Match/ETag. PR #114 vẫn là nháp; đối chiếu bản vá live với nguồn repo trước lần phát hành API tiếp theo.

## Tiếp tục PR #115 · 29/11/2026

- [PR #115](https://github.com/phongtran278/PlotFlow/pull/115) đang nháp. Commit `2c37b63` đã pass CI UI và State API. Cloudflare xác nhận production version `5e5a1451` nhận 100%, log ghi checkout đúng `2c37b63`. QA HEAD vẫn `4930bff`. Trang `/login` trả trang PlotFlow có nút Đăng nhập bằng Google.
- Đã cập nhật PR #115 tới `e06f4ad`: sửa mở tab khi cache đã đồng bộ không ghi lại key giống hệt gây xung đột giả, và dùng tọa độ lô sát rìa nguyên gốc trong Auto Arrange. Giữ bảo vệ dữ liệu lệch và kiểm tra ETag.
- PASS local: 87/87 test, build workspace và homepage. Chromium fixture 4 căn thực hiện Auto Arrange → Apply layout, đầu nối phía lô trùng giữa preview và canvas, chênh lệch đầu phía thẻ dưới một pixel, 0 giao cắt trong ca này. Cả hai lỗi đã được tái hiện trước sửa. CI mới: [UI](https://github.com/phongtran278/PlotFlow/actions/runs/46254411816), [State API](https://github.com/phongtran278/PlotFlow/actions/runs/46254411876).
- NEXT: xác minh CI UI cho `e06f4ad`, cập nhật Worker production cùng luồng build đã ghim, kiểm tra version nhận traffic và `/login`. Trình duyệt phiên này dừng ở chuyển tiếp Google khi vào workspace; nghiệm thu sau đăng nhập và đối chiếu hai nhãn Detail phát âm chưa rõ còn thiếu. Không ghi thử vào dữ liệu thật.

## Production workspace polish · 29/11/2026

- Worker `plotflow-workspace-production` version `f5ef0cd1` nhận 100% traffic từ build ghim commit `e06f4ad`. Build log ghi checkout đúng commit. Version liền trước `5e5a1451` là điểm rollback cho lượt này. Cả hai CI đã PASS. PR #115 vẫn nháp, QA HEAD `4930bff`. Lượt rollout chỉ cập nhật Worker UI production.
- PASS fixture bổ sung: Auto Arrange 4 và 10 căn, 0 giao cắt trong các ca đã thử, đầu nối sát rìa khớp preview → Apply. Mở lại PNG 2000×1415 của ca 10 căn, thấy header, nền, thẻ và đường nối. Detail bấm được Vừa khung, tải PNG chính sách cho cả ba nhóm, đổi kích thước cả nhóm và xoay thứ tự ba huy hiệu với ảnh mẫu. 87 test UI và 30 test State API pass.
- PASS live trước đăng nhập: `/login` tải trang PlotFlow gọn với nút Đăng nhập bằng Google. URL workspace bảo vệ vẫn chuyển tới Google khi chưa xác thực. Chưa hoàn tất yêu cầu đưa trang thương hiệu ra trước Google cho khách mở thẳng `/`; bước tiếp theo là chốt luồng entry giữ nguyên bảo vệ app/API. Chưa nghiệm thu sync giữa hai tài khoản thật và chưa xác định hai nút Detail có tên ghi âm “coin assist” và “server booster”. Production data không dùng để ghi thử.

## Public root entry · 29/11/2026

- Tiếp tục trên PR nháp #115, branch `qa/plotflow-workspace-polish-20261129`, head hiện tại `cef7d358261ce6040c8749a9f6c455539f00481a`. QA HEAD vẫn `4930bff6385ebc25340dee236f24419fe359cb09`. Production Worker/version trước thay đổi vẫn là `f5ef0cd1` nhận build `e06f4ad`; chưa deploy code mới.
- Đã sửa Worker production để `/` và `/login` phục vụ cùng trang giới thiệu HTML độc lập; CTA Google chuyển đến `/projects` (workspace protected). `/v1/*` vẫn chuyển qua State API. Thêm regression tests cho root, legacy login, CTA và method/host guard.
- State API CI [46278318442](https://github.com/phongtran278/PlotFlow/actions/runs/46278318442) PASS. UI/browser CI [46278318538](https://github.com/phongtran278/PlotFlow/actions/runs/46278318538) đang chạy tại thời điểm ghi checkpoint.
- **Blocker cần thao tác Cloudflare Access:** thêm public-path override chính xác cho `/` trên Access application hiện tại; không bypass toàn hostname. Giữ nguyên Google/email allow policy bảo vệ `/projects*` và `/v1/*`. Không thể chỉnh dashboard Access từ GitHub; cần xác minh path override trước khi phát hành production. Theo Cloudflare, Access hỗ trợ bảo vệ theo hostname/path và path cụ thể hơn có độ ưu tiên cao hơn.
- Chưa merge PR #115, chưa deploy, chưa thay đổi Access policy hoặc Production. Sau khi CI PASS và Access path rule được cấu hình, test ẩn danh `/` trả 200, CTA sang `/projects` chuyển Google Access, API vẫn yêu cầu Access; sau đăng nhập workspace mở bình thường.

## Login copy và demo access · 29/11/2026
- PR #115 cập nhật tới `58ddb5ee411f617a7f43fe0920513634ff9f9fdf`: nội dung login sáng tạo, CTA /projects, thêm root vào run_worker_first để không bị static index ưu tiên. CI trước đó ở cef7d358 đã PASS cả hai; CI mới cần xác minh.
- Người dùng duyệt phương án demo Google mở cho khách, dữ liệu demo cách ly và quyền ghi dữ liệu chính thức chỉ dành editor. Chưa bật Access mở, chưa xác minh Google OAuth audience/publishing, chưa có fixture demo khách được triển khai. Giữ nguyên ACL production và ETag. Không mở dữ liệu thật cho khách. Cần cấu hình exact public path override /, xác minh /projects và asset/API vẫn protected; không dùng bypass toàn hostname. Chưa deploy production.

## Approved login copy and CI timing · 29/11/2026
- PR #115 head `89d87d0a5f936cc98fc605f073d177e8e16b5d08`: headline Life’s too short để chấm căn chậm và sai, supporting copy Bớt thao tác lặp lại. Thêm thời gian cho những ý tưởng hay. User approved. Prior head 58ddb5ee passed both CI runs. New head requires CI verification.
- Measured GitHub UI CI run 46279934712 from timestamped logs: checkout ~50s, npm ci ~2.5s, three build invocations ~17/17/16s, Vite compilation ~5–6s each, Playwright install ~23s, browser regressions ~17s. Asset report 512526251 bytes before optimization and 345808246 after. CI steps before report upload ~157s; separate Cloudflare build/upload/queue duration not measured. Candidate improvements after demo: reuse immutable verified media artifacts, split standalone login-only builds, cancel superseded CI; retain full release/security tests. No pipeline changes or production deployment in this turn. Google demo access and exact-root Access routing remain blocked as previously recorded.

## Login line break and automatic deployment · 29/11/2026
- PR #115 head `3cee35755ca5651221a23c8ca1dbeb42bb363e26`: approved headline now three lines (Life’s too short / để chấm căn / chậm và sai.). Latest CI not yet verified. User reports previous login page visible and arbitrary Gmail denied. Access/OAuth guest access and isolated demo remain unresolved. Dashboard screenshot showed old production branch and build command pinned to e06f4ad; user was instructed to update pin to 89d87d0. No new production version independently verified.
- Auto deployment: recommend dedicated release branch advanced only to CI-approved commits, native Workers Builds with Disable builds off and no hardcoded checkout in build command. Do not automatically publish every draft PR push. Preserve current production config and rollback version. No dashboard changes made by chat.

## Chẩn đoán lưu cloud · 30/11/2026

- Production version `1295bcb2` nhận 100% cho `3cee357`. Hộp thoại hiện dữ liệu cục bộ khác bản máy chủ. Đây là nhánh ứng dụng chạy sau khi xác thực snapshot và phiên bản đọc. Chưa đo mã HTTP độc lập và chưa xác minh role của phiên trình duyệt.
- [PR #115](https://github.com/phongtran278/PlotFlow/pull/115) cập nhật `fbaea71`: phân biệt chỉ xem, thiếu quyền và cache chưa đồng bộ. Fixture Editor lưu, Viewer nhận bản mới, Viewer không gửi ghi, ETag cũ bị từ chối và cache chưa lưu được giữ. Local: 89/89 UI, 30/30 API, Vite build đạt. Chưa triển khai bản vá.
- NEXT EXACT ACTION: kiểm tra CI UI, chuẩn bị dữ liệu demo cô lập để nghiệm thu hai phiên thật và xác minh quyền hiển thị trên bản mới. Giữ cache hiện tại; với cache chưa xác nhận, đối chiếu bản sao lưu trước khi chọn nạp lại.
- Kiểm tra GET trực tiếp từ phiên production: trả snapshot JSON đúng phiên bản và đúng dự án. Cảnh báo của phiên này là xung đột cache, không phải lỗi tải snapshot. Chưa xác minh được phiên khách độc lập hoặc mã HTTP trực tiếp bằng công cụ trình duyệt. Không thử ghi production.
- CI PASS cho `fbaea71`: [UI](https://github.com/phongtran278/PlotFlow/actions/runs/46288167680) và [API](https://github.com/phongtran278/PlotFlow/actions/runs/46288167696). PR #115 còn nháp; production UI lúc kiểm tra vẫn là `1295bcb2`. Hai phiên dùng fixture trong bộ test, chưa có lần lưu/đọc qua Azure demo với hai tài khoản thật. NEXT EXACT ACTION: chuẩn bị fixture demo live và hai role thử, đối chiếu mã State API đang chạy với repo trước khi phát hành API rồi UI. Giữ P1 sau nghiệm thu P0.

## Đọc State API từ phiên demo · 30/11/2026

- Ảnh phía người dùng xác nhận giao diện mở được và hộp thoại tải dữ liệu báo HTTP 403. Mã HTTP đơn lẻ chưa xác định được ACL dự án hay lớp từ chối khác. Phiên đã kiểm tra trước đó đọc được snapshot và có cảnh báo cache riêng.
- NEXT EXACT ACTION: dùng đúng phiên Google đã thấy cảnh báo để đọc GET State API. Ghi status và mã lỗi chuẩn hóa, không công khai snapshot, token, danh tính hoặc ACL. Nếu API trả `forbidden`, tiếp tục nghiệm thu khách demo với dữ liệu mẫu cô lập. Production chỉ đọc. P1 chờ P0.
- [PR #115](https://github.com/phongtran278/PlotFlow/pull/115) head `0a13a70`: chỉ báo thiếu quyền dự án khi GET có mã `forbidden`; tách lỗi nguồn truy cập và 403 chưa rõ nguồn. Test local UI 89/89, API 30/30. CI [UI](https://github.com/phongtran278/PlotFlow/actions/runs/46328614484) và [API](https://github.com/phongtran278/PlotFlow/actions/runs/46328614480) đã khởi chạy. Bản vá chưa triển khai. Version production xác minh gần nhất: `1295bcb2`.
- BLOCKED nghiệm thu live: chưa có phiên Google độc lập đã gặp cảnh báo hoặc fixture live cho hai vai trò. NEXT EXACT ACTION: ghi mã lỗi của GET từ phiên đã gặp cảnh báo, rồi chuẩn bị fixture demo tách biệt và kiểm tra hai phiên trước khi phát hành P0.
- CI cho `0a13a70`: State API PASS, UI đang chạy tại thời điểm kiểm tra. NEXT EXACT ACTION: kiểm tra kết luận UI và lấy mã lỗi GET đã rút gọn từ chính phiên demo gặp 403.
- Từ chính phiên báo lỗi: DevTools ghi nhận GET production cùng origin trả 403, JSON, `Content-Length: 21`. Theo code State API, JSON cho `forbidden` dài 21 byte, còn `origin_not_allowed` dài 30 byte. Bằng chứng nghiêng về ACL thiếu quyền đọc dự án, đang chờ xác nhận trường `error` trong Response.
- CI tại head `0a13a70`: [UI PASS](https://github.com/phongtran278/PlotFlow/actions/runs/46328614484), [State API PASS](https://github.com/phongtran278/PlotFlow/actions/runs/46328614480). Chưa phát hành PR #115. Phiên khách đã tái hiện lỗi GET trên live; nghiệm thu hai phiên ghi/đọc vẫn BLOCKED do chưa có fixture live độc lập.
- NEXT EXACT ACTION: xác nhận `error` trong Response của GET đã mở. Nếu `forbidden`, giữ ACL production, dùng Viewer cho tài khoản được phép đọc dự án thật và chuẩn bị fixture tách biệt cho khách demo. Kiểm tra Editor lưu, Viewer đọc sau refresh, Viewer không ghi, ETag cũ trả 412 và cache chưa lưu được giữ trước khi phát hành P0.
- DevTools báo không còn body của request. Tái hiện qua handler State API với fixture cùng origin: phiên đã xác thực thiếu role trả 403 JSON 21 byte; nguồn bị từ chối trả 403 JSON 30 byte; phiên không xác thực trả 401 JSON 24 byte. Kết quả 403/21 khớp phiên production đã chụp và là bằng chứng mạnh cho ACL dự án. Chưa đọc trực tiếp body production của phiên đó. Kiểm tra đích danh frontend/state và production routing: 21/21 PASS.
- NEXT EXACT ACTION: chuẩn bị fixture live cô lập cùng phiên Editor và Viewer. Chạy nghiệm thu hai phiên trước khi phát hành P0; chỉ xác nhận quyền đọc trên production. Nếu cần xác nhận body lần cuối, mở lại URL GET từ đúng phiên có 403 và chỉ ghi mã lỗi. Chưa deploy PR #115.

## Hồ sơ căn theo mã · 30/11/2026

- [PR #116](https://github.com/phongtran278/PlotFlow/pull/116), head `7f94470`, nhánh `feat/unit-profiles-by-code-20261130` vào QA. Dựa trên #115 để dùng quyền Editor/Viewer; nghiệm thu và tích hợp #115 trước. Ghi hồ sơ theo dự án và mã chuẩn hóa, giữ hồ sơ khi căn vắng, áp dụng ở Overview, Detail và PNG. Detail liệt kê chênh lệch cho người chỉnh sửa xác nhận. Giá lấy từ giỏ đang mở, không ghi vào hồ sơ. Vị trí pin và vùng tô dùng kho hiện có.
- Local UI 90/90, Vite build PASS. Fixture kiểm tra bỏ căn rồi đưa lại với giá mới, không tự ghi đè thông số lệch, xác nhận cập nhật và cô lập hai dự án cùng mã. Chưa deploy staging hoặc production. Version production xác minh gần nhất `1295bcb2`.
- NEXT EXACT ACTION: xem CI #116, tiếp tục nghiệm thu quyền/đồng bộ #115, sau đó dùng fixture độc lập trên staging để chốt hồ sơ, thay giỏ, đưa mã lại chỉ với giá mới và xác minh Overview, Detail, PNG cùng hai phiên.
- CI head `7f94470`: [UI và browser PASS](https://github.com/phongtran278/PlotFlow/actions/runs/46339886702), [State API PASS](https://github.com/phongtran278/PlotFlow/actions/runs/46339886725). Ca hồ sơ mới đã chạy trong test tự động, chưa thao tác nút chốt trên staging. BLOCKED nghiệm thu live: #115 đang chờ fixture phân quyền và xác minh đồng bộ hai phiên; #116 phụ thuộc #115. NEXT EXACT ACTION: nghiệm thu #115 trên fixture, tích hợp vào QA rồi chạy ca hồ sơ của #116 trên staging, ghi version thực tế nhận traffic.
- PR #116 head `980001f`: Detail hiển thị đang dùng hồ sơ hoặc có thiết lập cũ mà hồ sơ chưa chốt. Mục Kiểm tra hồ sơ phân biệt giá trị đã chốt, bảng hiện tại, chữ poster chỉnh tay và dữ liệu thiếu, đồng thời chỉ ra pin/vùng tô lưu riêng để đối chiếu trên poster. Test UI local 90/90. Chưa deploy. NEXT EXACT ACTION: chờ CI head mới, sau đó nghiệm thu #115 và #116 trên fixture staging với hai phiên độc lập.
- CI cho `980001f`: [UI và browser PASS](https://github.com/phongtran278/PlotFlow/actions/runs/46341242331), [State API PASS](https://github.com/phongtran278/PlotFlow/actions/runs/46341242315). Build local PASS. Chưa deploy hoặc kiểm tra tương tác mục Kiểm tra hồ sơ trên staging. NEXT EXACT ACTION: nghiệm thu #115 rồi chạy #116 với căn đã chốt, căn chỉ có thiết lập cũ và căn có thông số thay đổi trên fixture staging.

## Giảm dung lượng ảnh trong gói deployment · 30/11/2026

- [PR #117](https://github.com/phongtran278/PlotFlow/pull/117), head `bd995c5`, tách từ QA. Bộ tối ưu thử mọi PNG/JPEG/WebP ảnh nhà và tiện ích trong phạm vi báo cáo, kể cả dưới 25 MiB. Mục tiêu 2,5 MiB/ảnh khi có thể, giữ đầu ra nhỏ hơn, giữ URL, định dạng, alpha và nguồn; không sửa PDF/tile. Fixture ảnh dưới ngưỡng PASS. Ba ảnh nhà có nguồn sẵn trên bản sao local: 66,06 MB → 5,00 MB, 0 lỗi.
- NEXT EXACT ACTION: đo cả gói trong CI và so ảnh nguồn với Detail/PNG trên staging. Chưa deploy.
- CI đầu tiên dừng ở test cũ yêu cầu bỏ qua mọi ảnh dưới 25 MiB. Cập nhật fixture kiểm tra ảnh hỏng không bị thay và báo lỗi; fixture ảnh hợp lệ dưới ngưỡng xác nhận giảm dung lượng. Local 82/82 + fixture media PASS. Head kế tiếp `83d4342`. Mẫu nén mạnh nhất PNG rộng 1200 px; cần đối chiếu chất lượng Detail và PNG xuất trước khi phát hành. NEXT EXACT ACTION: xem CI head mới và báo cáo ảnh, sau đó nghiệm thu staging.
- [CI #117](https://github.com/phongtran278/PlotFlow/actions/runs/46343354240) PASS cho `83d4342`. 35/35 ảnh deployment thuộc phạm vi bộ tối ưu giảm, 0 lỗi. 512.526.251 → 44.846.521 byte (−91,25%); so với kết quả trước 345.808.246 byte, giảm thêm 87,03%. [Báo cáo](https://github.com/phongtran278/PlotFlow/actions/runs/46343354240/artifacts/15342693762). CI kiểm build UI, staging và regression trình duyệt; chưa deploy. NEXT EXACT ACTION: thử Detail và mở PNG xuất trên staging với ảnh giảm kích thước nhiều, rồi mới đề xuất phát hành.
- #117 đã merge vào nhánh QA, commit `7d38927`. Cloudflare staging dùng nhánh QA, version trước rollout `a2b7a0d3` nhận 100% cho `4930bff`. NEXT EXACT ACTION: chờ build `7d38927` và xác minh version nhận traffic, kiểm tra Detail ảnh và xuất PNG ở staging. Chưa xác minh rollout mới.
- Staging [Cloudflare build](https://dash.cloudflare.com/ddc8a23a48a2ee17cb773920c3aba7f6/workers/services/view/plotflow-ui-staging/production/builds/5e9c0bc0-dcca-44f8-938a-0d43e8530049) cho `7d38927`: version `a511d948` Ready, nhận 100%. Build 4m07s sau khoảng 9 phút đợi. Detail PASS: ảnh mẫu CH-53 tải với kích thước mới 3200×1786 (trước 6000×3349). Xuất PNG: UI báo xuất thành công, chưa mở lại tệp để kiểm tra chất lượng. Production chưa deploy bản này. NEXT EXACT ACTION: đối chiếu độ nét PNG xuất, gồm mẫu PNG giảm xuống 1200 px, trước khi phát hành production.
- Phong duyệt phát hành production sau nghiệm thu staging. Live trước phát hành: `1295bcb2` nhận 100% cho `3cee357`. [PR xác minh #118](https://github.com/phongtran278/PlotFlow/pull/118) và nhánh `release/production-media-20261130` tạo bản phát hành `2eee5f5`, chỉ 4 file tối ưu ảnh/test khác production cũ. Local 88/88 và test media PASS. NEXT EXACT ACTION: xác minh CI của gói release rồi triển khai đúng SHA trên Worker production, ghi version traffic và kiểm tra Detail chỉ đọc.
- Release `2eee5f5`: [UI/browser CI PASS](https://github.com/phongtran278/PlotFlow/actions/runs/46346336040), [API CI PASS](https://github.com/phongtran278/PlotFlow/actions/runs/46346336027). Cây của merge kiểm thử GitHub trùng cây commit release. Production Workers Builds đã trỏ sang `release/plotflow-production` và kiểm SHA release trong build command. Đã đẩy `2eee5f5` để kích hoạt. NEXT EXACT ACTION: chờ build production, xác minh 100% traffic và ảnh Detail, đối chiếu dashboard nếu cloud build lỗi. Rollback version cũ `1295bcb2`.
- Production [Cloudflare build](https://dash.cloudflare.com/ddc8a23a48a2ee17cb773920c3aba7f6/workers/services/view/plotflow-workspace-production/production/builds/2faecb1f-858e-4e00-86e5-c1b0bf11dc9a) cho release `2eee5f5`: version `3544b6cc` Ready, nhận 100%. Cloudflare chờ khoảng 10 phút và build 2m33s. Live PASS chỉ đọc: trang chủ có headline và nút Google, Detail tải ảnh CH-53 3200×1786 so với 6000×3349 trước rollout. Xuất PNG staging có xác nhận UI; chưa mở lại file xuất độc lập. Version rollback `1295bcb2`. Chỉ bốn file tối ưu ảnh/test được phát hành từ baseline production, #115 và #116 không nằm trong release này.
- NEXT EXACT ACTION: giữ release SHA hiện tại; tiếp tục nghiệm thu đồng bộ #115 với hai phiên trên fixture cô lập, sau đó mới kiểm #116. Mọi lần phát hành tiếp theo xác nhận CI và cập nhật SHA ghim trước khi đẩy nhánh release.

## Giảm thời gian CI/deploy · 30/11/2026

- Baseline production #117: thời gian từ lúc có build đến version live 12m19s; dashboard ghi 2m33s build, chênh 9m46s chủ yếu nằm ở hàng đợi. Staging cùng thay đổi chênh 8m54s trước 4m07s build.
- [PR #119](https://github.com/phongtran278/PlotFlow/pull/119) head `d2ce1d3`: hủy lượt browser CI cũ trên cùng PR, dùng lại ảnh đã nén trong một job theo hash nguồn/cấu hình; giữ kiểm tra asset và browser. Local 82/82 + fixture media PASS. Không deploy production. NEXT EXACT ACTION: lấy số cache hits, thời gian build trước/sau và kết quả CI; đo tách riêng phần upload nếu thử đường deploy từ GitHub Actions sau.
- [CI #119](https://github.com/phongtran278/PlotFlow/actions/runs/46349019697) PASS. Step build staging trong GitHub từ ~45,5s (#117) xuống ~6,0s (#119), 35/35 cache hits; đầu ra giữ 44.846.521 byte. Ba ảnh mẫu local 6,50s → 0,28s khi lặp. PR chưa merge. Không đổi Worker live. NEXT EXACT ACTION: sau bước CI, nếu cần giảm hàng đợi Cloudflare thì thử upload/deploy gói CI đã qua kiểm tra bằng Wrangler trên staging trước; cần cấu hình token giới hạn ở môi trường GitHub và xác nhận rollback. Giữ nguyên đường phát hành production hiện tại trong khi thử.
- #119 đã merge vào QA tại `c11ebf2`; chỉ tối ưu workflow và cache media, không có phát hành production. [PR #120](https://github.com/phongtran278/PlotFlow/pull/120), head `15e9612`, đóng gói dist staging từ CI, kiểm SHA/checksum rồi chạy Wrangler chỉ trên nhánh thử nghiệm và Worker riêng không có route công khai. PR không dùng credential. YAML/bash syntax PASS. NEXT EXACT ACTION: kiểm CI đóng gói #120; chuẩn bị GitHub Environment chỉ cho nhánh thử nghiệm, cần quyền token giới hạn đã xác nhận trước khi đo upload thật. Giữ nguyên production release và staging đang phục vụ trong lúc thử.
- [PR #120 CI](https://github.com/phongtran278/PlotFlow/actions/runs/46350653037) PASS, job đóng gói được kiểm tra. Phong duyệt cấu hình quyền thử. Environment release thử chỉ cho đúng nhánh, đã cấu hình credential có hạn 7 ngày. Đã đẩy `15e9612` lên `qa/direct-staging-deploy`; chờ job deploy đo thời gian lên Worker rehearsal không route. Chưa chuyển traffic staging hay production. NEXT EXACT ACTION: xác nhận job Wrangler, version của Worker rehearsal và thời gian upload, xử lý lỗi nếu có.
- #119 staging native PASS: `29b47688` nhận 100% cho `c11ebf2`, 3m31s chạy build, khoảng 10m43s từ enqueue đến version. [Rehearsal #120](https://github.com/phongtran278/PlotFlow/actions/runs/46351491256) PASS: CI builder + job deploy kiểm SHA/checksum trước upload, Wrangler 23s (upload asset 17s); từ runner CI bắt đầu đến deploy xong khoảng 3m52s. Cloudflare xác minh Worker rehearsal version `9d38e594`, previews disabled. Chỉ Worker rehearsal nhận gói qua đường trực tiếp. Production không đổi. #120 vẫn mở để rà soát.
- NEXT EXACT ACTION: nếu chốt thử đường trực tiếp trên staging thật, chuẩn bị rollback `29b47688`, giữ API/Access/dữ liệu, thực hiện một lượt staging và xác minh 100% cùng smoke test. Tránh để cả hai trigger triển khai cùng một staging Worker. Quyền rehearsal có hạn 7 ngày; đánh giá thu hồi hoặc gia hạn sau thử nghiệm.
- Phong duyệt thử trên staging thật. [PR #120](https://github.com/phongtran278/PlotFlow/pull/120) head `9d6fd9e` chuyển mục tiêu job deploy sang Worker UI staging đã có, dùng nguyên config và giữ kiểm tra nhánh/SHA/checksum. Rollback xác minh `29b47688` đang nhận 100%, dashboard không thấy build staging đang chờ hoặc đang chạy. NEXT EXACT ACTION: xác minh CI của head mới rồi đẩy đúng SHA lên nhánh thử, xác minh 100% traffic cùng Detail/Overview. Production chưa đổi.
