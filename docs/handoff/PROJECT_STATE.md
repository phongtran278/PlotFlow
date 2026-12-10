# PlotFlow — Project State / Trạng thái dự án

> **Snapshot:** 2026-12-10 (Asia/Ho_Chi_Minh). Đây là ảnh chụp theo thời điểm, không phải live feed. / This is a point-in-time snapshot, not a live feed. Re-verify before acting.

## Repository / Kho mã nguồn
- Repo: `phongtran278/PlotFlow`; default branch: `main`; visibility observed: public.
- Theo root README: `main` cho PR-reviewed integration; `qa/direct-staging-deploy` cho staging UI; `release/direct-production-deploy` cho production UI.
- Root README says production UI deployment is triggered by a push to the production release branch.

## PR gần đây được GitHub search ghi nhận merged / Recent PRs observed as merged by GitHub search
Các mô tả test dưới đây là thông tin trong PR, không phải tất cả đều được chạy lại độc lập khi lập handoff. / Test notes below are from PR descriptions and were not all independently rerun for this handoff.

- **#210 — Update the Detail base price label:** nhãn giá đầu thành `GIÁ CHƯA VAT VÀ KPBT`; mô tả PR nói nguồn giá, Sheet headers và dòng khác giữ nguyên. / Renames the first Detail base-price label; PR says source price, Sheet headers, and other rows remain unchanged.
- **#209 — Restore the fifth price on exclusive Detail posters:** khôi phục giá thứ năm; PR báo 140 automated tests, production build và Chromium desktop/mobile checks. / Restores fifth price; PR reports 140 tests, production build, and desktop/mobile Chromium checks.
- **#208 — Separate expired sessions from denied workspace access:** tách session hết hạn khỏi denied access, quay về trang bảo vệ ban đầu; PR ghi Cloudflare production session duration được đổi riêng thành 72 giờ. / Separates expired sessions from denied access and returns to the protected page; PR notes production Cloudflare session duration was separately set to 72 hours.
- **#207 — Restore the Overview camera after visiting Detail:** khôi phục camera Overview sau khi vào Detail; PR báo unit/build và Chromium route round-trip checks. / Restores Overview camera after Detail; PR reports unit/build and Chromium route-round-trip checks.
- **#206 — Correct KPBT in the Detail poster price note:** sửa KPBT; PR báo 136/136 local app tests. / Corrects KPBT; PR reports 136/136 local app tests.
- **#205 — Show VOS tags on Saigon Park exclusive Overview cards:** thêm tag VOS cho thẻ Overview đủ điều kiện, gồm PNG và vector PDF exports. / Adds VOS tags to eligible Overview cards and exports.
- **#204 — Set default logo and badges for Saigon Park exclusive posters:** mặc định logo trắng + Hot Deal; thêm Về ở sớm khi ĐẶC ĐIỂM có VOS. / Sets white logo + Hot Deal defaults; adds Về ở sớm when ĐẶC ĐIỂM contains VOS.
- **#203 — Support the Saigon Park exclusive sales workbook:** hỗ trợ workbook giỏ độc quyền Saigon Park. / Adds support for the Saigon Park exclusive sales workbook.

**Lưu ý / Caution:** PR merged không chứng minh tính năng đang live trên production. Cần xác minh release branch, workflow và Cloudflare deployment. / Merged PRs do not prove production is live. Verify release branch, workflow, and Cloudflare deployment.

## Công việc mở được quan sát / Open work observed
- **#182 — Add scoped Green Paradise inventory architecture and staging preview** (open/draft trong kết quả search 2026-12-10).
  - Cần Giờ dùng chung navigation, Overview, Detail, CSS và tab giỏ của PlotFlow. / Reuses PlotFlow navigation, Overview, Detail, CSS, and inventory tabs.
  - Vịnh Ngọc + Vịnh Tiên; mỗi vịnh có Riêng, Chung, VIP. / Two bays, each with Riêng, Chung, VIP.
  - Dùng shared sales core; data scope theo project/bay/inventory. / Shared sales core with project/bay/inventory scoping.
  - PR description nói staging preview và CI đã chạy; production deploy bị skip. Chấm PDF, artwork export và cloud save được mô tả là phần sau. / PR description says staging preview and CI ran; production deploy was skipped. PDF annotation, artwork export, and cloud save were deferred.
  - Xem là unfinished đến khi kiểm tra PR, checks, comments, diff và staging URL hiện tại. / Treat as unfinished until current PR, checks, comments, diff, and staging URL are verified.

### PR draft khác tìm thấy / Other draft PRs found
Các trạng thái này là quan sát từ GitHub search ngày 2026-12-10; chưa review diff/checks trong handoff này. / These are GitHub search observations on 2026-12-10; diffs/checks were not reviewed for this handoff.
- **#79 — Security: enforce private Azure state storage and authenticated staging transport:** draft/open; có acceptance gates và điều kiện chặn production migration. Cần xác minh còn hiệu lực. / Draft/open; includes acceptance gates and production migration blockers. Verify relevance.
- **#138 — Prepare direct PostgreSQL writes per VSP unit:** draft/open; mô tả nói isolated staging resources và live activation/two-account timing còn pending. Không bật mode nếu chưa xác minh tài nguyên và rollback. / Draft/open; isolated staging resources and live activation/two-account timing were pending. Do not activate without resource and rollback verification.
- **#141 — Add English and Vietnamese to PlotFlow:** draft/open; mô tả nói signed-in production và typography trong editor dialogs còn cần review. / Draft/open; signed-in production and editor-dialog typography still needed review.

## Thay đổi sản phẩm gần đây / Recent product changes
- Import workbook độc quyền Saigon Park đọc header dưới title rows; tách giá Overview khỏi bốn phương thức thanh toán Detail. / Exclusive workbook import reads headers below title rows and separates Overview prices from Detail payment plans.
- Artwork mặc định giỏ độc quyền: logo trắng, Hot Deal; thêm VOS/Về ở sớm khi ĐẶC ĐIỂM có VOS; lựa chọn riêng từng căn được ưu tiên. / Exclusive artwork defaults to white logo and Hot Deal; VOS badge when source indicates VOS; per-unit artwork choices take precedence.
- Tag VOS có trên thẻ Overview đủ điều kiện và PNG/PDF exports. / VOS tag appears on eligible Overview cards and exports.
- Detail khôi phục giá thứ năm, đổi nhãn giá cơ sở đầu tiên; chú thích dùng KPBT. / Detail restored fifth price, renamed first base-price label, and corrected note to KPBT.
- Overview camera position/focused lot được xử lý để khôi phục sau khi vào Detail. / Overview camera/focused lot restoration after Detail navigation was addressed.
- Session hết hạn có luồng đăng nhập riêng và quay về protected page ban đầu. / Expired sessions have a distinct sign-in flow returning to the original protected page.

## Các ràng buộc cần tiếp tục kiểm tra / Constraints to keep checking
- Overview nhiều căn cần layout linh hoạt, không cứng nhắc gây rối. / Dense Overview layouts must remain flexible.
- Auto Arrange wires phải gắn với card, đủ số căn, tránh chú thích và overlap; báo conflict chưa giải quyết. / Auto Arrange wires must stay attached, cover eligible units, avoid annotations/overlaps, and expose conflicts.
- Kiểm tra Windows/macOS/mobile khi thay đổi có ảnh hưởng. / Test Windows/macOS/mobile where relevant.
- Kiểm tra chất lượng và tốc độ PNG/PDF export thực tế. / Verify actual PNG/PDF export quality and performance.
- Cloud persistence, concurrent editing và conflict resolution là trọng yếu; xác minh State API/auth trước khi sửa. / Cloud persistence, concurrent editing, and conflict resolution are critical; verify State API/auth first.
- UI language nhất quán; dữ liệu inventory giữ tiếng Việt. / Keep UI language consistent; inventory data remains Vietnamese.

## Deployment / Trạng thái phát hành

Đối chiếu ngày 2026-12-10 (ICT) / Verified on 2026-12-10 (ICT).

- **Staging UI:** `qa/direct-staging-deploy` tại `a1f1614`. [GitHub Actions](https://github.com/phongtran278/PlotFlow/actions/runs/48475431294) ghi hồi quy và deploy UI thành công. Trang chủ mở được. Cổng Cloudflare Access yêu cầu đăng nhập khi truy cập State API Staging. / The workflow recorded successful regression and UI deployment. The homepage rendered. The Staging State API redirected to Cloudflare Access sign-in.
- **Production UI:** `release/direct-production-deploy` tại `4ffec439`, gồm PR #203–#210. [GitHub Actions](https://github.com/phongtran278/PlotFlow/actions/runs/48268351441) ghi hồi quy và deploy thành công. Trang chủ mở được. / The release includes PRs #203–#210. The workflow recorded successful regression and deployment. The homepage rendered.
- **Green Paradise:** PR #182 vẫn draft. Preview Pages mở được và chuyển đủ sáu tổ hợp vịnh/giỏ. / PR #182 remains a draft. The Pages preview rendered and switched through all six bay/inventory combinations.
- Xem [SESSION_CHECKPOINT.md](./SESSION_CHECKPOINT.md) để biết Worker version, CI theo commit và phạm vi kiểm chứng. Workspace sau đăng nhập, cloud save và đích lưu thực tế vẫn cần kiểm tra. / See the checkpoint for Worker version IDs, commit-specific CI, and verification scope. The signed-in workspace, cloud saves, and live storage targets still need verification.

## Giới hạn snapshot / Snapshot limitations
Phần Deployment ghi kết quả xác minh bổ sung khi tiếp quản. Cloudflare config tại runtime, database state và nội dung Sheet live vẫn chưa được xác minh. / The Deployment section records additional verification from the takeover. Runtime Cloudflare configuration, database state, and live Sheet contents remain unverified.