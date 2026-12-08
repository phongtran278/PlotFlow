import { t as uiText } from "../i18n/language.js";
import "./PricingPage.css";
import GlobalNav from "./GlobalNav.jsx";

const PLANS = [
  {
    name: "Free",
    eyebrow: "START HERE",
    price: "0₫",
    cadence: "for personal exploration",
    get description() { return uiText("Khám phá workflow cốt lõi của PlotFlow với một project và các công cụ thiết kế cơ bản."); },
    cta: "Current workspace",
    tone: "free",
    features: [
      ["1 project", "1 dự án để bắt đầu", "available"],
      ["Overview + Detail", "Xem toàn dự án và từng căn chi tiết", "available"],
      ["Manual design controls", "Tự chỉnh layout, highlight, pin và asset", "available"],
      ["Standard export", "Xuất artwork tiêu chuẩn", "available"],
      ["Local browser cache", "Lưu tạm dữ liệu trên trình duyệt", "available"],
    ],
  },
  {
    name: "Pro",
    eyebrow: "FOR ACTIVE PROJECTS",
    get price() { return uiText("Coming soon"); },
    cadence: "premium roadmap preview",
    get description() { return uiText("Dành cho designer hoặc team sales cần một project sống: dữ liệu thay đổi nhưng setup thiết kế không phải làm lại."); },
    tone: "pro",
    featured: true,
    features: [
      ["Cloud project sync", "Đồng bộ project lên cloud, mở máy khác vẫn tiếp tục", "available"],
      ["Shareable project links", "Gửi đúng link project, Overview hoặc Detail", "available"],
      ["Unlimited unit memory", "Nhớ setup từng căn để không phải làm lại", "available"],
      ["Google Sheet auto reconnect", "Tự kết nối lại nguồn dữ liệu gần nhất", "available"],
      ["HD / batch export", "Xuất nhiều artwork với chất lượng cao", "available"],
      ["Version history", "Quay lại phiên bản cũ khi cần", "soon"],
      ["Automatic sales-data refresh", "Tự cập nhật dữ liệu bán hàng theo lịch", "soon"],
    ],
  },
  {
    name: "Team",
    eyebrow: "FOR SALES TEAMS",
    get price() { return uiText("Coming soon"); },
    cadence: "collaboration roadmap",
    get description() { return uiText("Khi PlotFlow trở thành workspace dùng chung cho marketing, design và sales thay vì một công cụ cá nhân."); },
    tone: "team",
    features: [
      ["Everything in Pro", "Bao gồm toàn bộ tính năng Pro", "available"],
      ["Shared cloud workspace", "Cùng làm việc trên một project cloud", "available"],
      ["Roles & permissions", "Phân quyền xem, chỉnh sửa và quản trị", "soon"],
      ["Multi-user activity", "Theo dõi hoạt động của nhiều thành viên", "soon"],
      ["White-label branding", "Dùng logo và nhận diện riêng của doanh nghiệp", "soon"],
      ["Multiple client projects", "Quản lý nhiều dự án và khách hàng", "soon"],
      ["Project analytics", "Theo dõi lượt xem, sử dụng và hiệu quả", "soon"],
      ["Priority support", "Hỗ trợ ưu tiên cho team", "soon"],
    ],
  },
];

const PREMIUM_ROADMAP = [
  { title: "Cloud Project Sync", get copy() { return uiText("Setup một lần, mở lại ở trình duyệt khác vẫn tiếp tục từ cùng project state."); }, status: "Available" },
  { title: "Shareable Project Link", get copy() { return uiText("Gửi URL project, Overview hoặc Detail để người khác vào đúng context đang làm."); }, status: "Available" },
  { title: "Persistent Unit Memory", get copy() { return uiText("Pin, highlight, house, floorplan và layout được giữ theo unit thay vì làm lại khi giá thay đổi."); }, status: "Available" },
  { title: "Version History", get copy() { return uiText("Quay lại snapshot cũ khi một thay đổi cloud không như mong muốn."); }, get status() { return uiText("Coming soon"); } },
  { title: "Role & Permission", get copy() { return uiText("Tách quyền xem, chỉnh sửa và quản trị project khi bắt đầu có nhiều người dùng."); }, get status() { return uiText("Coming soon"); } },
  { title: "White-label Workspace", get copy() { return uiText("Logo, domain và visual identity riêng cho từng agency hoặc client."); }, get status() { return uiText("Coming soon"); } },
];

export default function PricingPage({ onBack, onOpenWorkspace, onSignIn }) {
  return (
    <div className="pf-pricing">
      <div className="pf-pricing-sparkles" aria-hidden="true">
        <i className="s1">✦</i><i className="s2">✧</i><i className="s3">✦</i><i className="s4">✧</i><i className="s5">✦</i>
      </div>
      <GlobalNav
        onSignIn={onSignIn}
        active="pricing"
        onProduct={onBack}
        onOpenWorkspace={onOpenWorkspace}
      />

      <main>
        <section className="pf-pricing-hero">
          <span>{uiText("BUILDING TOWARD A PRODUCT")}</span>
          <h1>{uiText("Free today.")}<br/><em>{uiText("Premium by design.")}</em></h1>
          <p><b>{uiText("PlotFlow Premium Roadmap")}</b>{" " + uiText("— nơi anh và người dùng có thể nhìn thấy sản phẩm đang đi tới đâu. Tính năng đã hoàn thiện sẽ chuyển sang") + " "}<b>{uiText("Available · Đã có")}</b>{uiText("; phần tiếp theo vẫn hiện rõ để ai cũng hiểu giá trị mình đang xây.")}</p>
          <div className="pf-pricing-proof"><b>{uiText("NO PAYMENT YET")}</b><span>{uiText("Đây là preview sản phẩm, không phải bảng giá đang bán chính thức.")}</span></div>
        </section>

        <section className="pf-pricing-plans" aria-label={uiText("PlotFlow plan preview")}>
          {PLANS.map((plan) => (
            <article key={plan.name} id={`plan-${plan.name.toLowerCase()}`} className={`pf-plan-card ${plan.featured ? "is-featured" : ""}`}>
              <div className="pf-plan-head">
                <span>{uiText(plan.eyebrow)}</span>
                <h2>{plan.name}</h2>
                <strong>{plan.price}</strong>
                <small>{uiText(plan.cadence)}</small>
                <p>{plan.description}</p>
              </div>
              <div className="pf-plan-features">
                {plan.features.map(([label, vi, state]) => (
                  <div key={label} className="pf-plan-feature">
                    <i aria-hidden="true">{state === "available" ? "✓" : "○"}</i>
                    <span><b>{uiText(label)}</b><small>{uiText(vi)}</small></span>
                    <em className={state}>{state === "available" ? uiText("Current capability") : uiText("Soon · Sắp có")}</em>
                  </div>
                ))}
              </div>
              {plan.tone === "free"
                ? <button type="button" onClick={onOpenWorkspace}>{uiText(plan.cta)}</button>
                : <a className="pf-plan-roadmap-link" href="#premium-roadmap">{uiText("See roadmap")}</a>}
            </article>
          ))}
        </section>

        <section id="premium-roadmap" className="pf-premium-roadmap">
          <div className="pf-premium-roadmap-head">
            <span>{uiText("PREMIUM FEATURE BOARD")}</span>
            <h2>{uiText("Turn “coming soon” into")} <em>{uiText("available.")}</em></h2>
            <p>{uiText("Mỗi feature bên dưới là một cột mốc sản phẩm. Không cần làm tất cả cùng lúc; chỉ cần nhìn thấy thứ tiếp theo đáng để xây.")}</p>
          </div>
          <div className="pf-premium-roadmap-grid">
            {PREMIUM_ROADMAP.map((item, index) => (
              <article key={item.title}>
                <div><span>{String(index + 1).padStart(2, "0")}</span><em className={item.status === "Available" ? "available" : ""}>{uiText(item.status)}</em></div>
                <h3>{uiText(item.title)}</h3>
                <p>{item.copy}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="pf-pricing-cta">
          <span>{uiText("THE TARGET")}</span>
          <h2>{uiText("One setup.")}<br/>{uiText("Every future sales update.")}</h2>
          <p>{uiText("Đó là premium promise cốt lõi của PlotFlow: design memory tồn tại lâu hơn một file giá.")}</p>
          <button type="button" onClick={onOpenWorkspace}>{uiText("Continue building PlotFlow →")}</button>
        </section>
      </main>
    </div>
  );
}
