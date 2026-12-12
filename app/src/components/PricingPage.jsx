import { getLanguage, t } from "../i18n/language.js";
import "./PricingPage.css";
import GlobalNav from "./GlobalNav.jsx";

const PLANS = [
  {
    name: "Free",
    eyebrow: "START HERE",
    price: "0₫",
    cadence: "for personal exploration",
    description: "Khám phá workflow cốt lõi của PlotFlow với một project và các công cụ thiết kế cơ bản.",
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
    price: "Coming soon",
    cadence: "premium roadmap preview",
    description: "Dành cho designer hoặc team sales cần một project sống: dữ liệu thay đổi nhưng setup thiết kế không phải làm lại.",
    cta: "Preview Pro",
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
    price: "Coming soon",
    cadence: "collaboration roadmap",
    description: "Khi PlotFlow trở thành workspace dùng chung cho marketing, design và sales thay vì một công cụ cá nhân.",
    cta: "Preview Team",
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
  { title: "Cloud Project Sync", copy: "Setup một lần, mở lại ở trình duyệt khác vẫn tiếp tục từ cùng project state.", status: "Available" },
  { title: "Shareable Project Link", copy: "Gửi URL project, Overview hoặc Detail để người khác vào đúng context đang làm.", status: "Available" },
  { title: "Persistent Unit Memory", copy: "Pin, highlight, house, floorplan và layout được giữ theo unit thay vì làm lại khi giá thay đổi.", status: "Available" },
  { title: "Version History", copy: "Quay lại snapshot cũ khi một thay đổi cloud không như mong muốn.", status: "Coming soon" },
  { title: "Role & Permission", copy: "Tách quyền xem, chỉnh sửa và quản trị project khi bắt đầu có nhiều người dùng.", status: "Coming soon" },
  { title: "White-label Workspace", copy: "Logo, domain và visual identity riêng cho từng agency hoặc client.", status: "Coming soon" },
];

export default function PricingPage({ onBack, onOpenWorkspace, onSignIn, onProjects, accountAction }) {
  return (
    <div className="pf-pricing">
      <div className="pf-pricing-sparkles" aria-hidden="true">
        <i className="s1">✦</i><i className="s2">✧</i><i className="s3">✦</i><i className="s4">✧</i><i className="s5">✦</i>
      </div>
      <GlobalNav
        onSignIn={onSignIn}
        accountAction={accountAction}
        active="pricing"
        onProduct={onBack}
        onProjects={onProjects}
        onOpenWorkspace={onOpenWorkspace}
      />

      <main>
        <section className="pf-pricing-hero">
          <span>{t("BUILDING TOWARD A PRODUCT")}</span>
          <h1>{t("Free today.")}<br/><em>{t("Premium by design.")}</em></h1>
          <p><b>{t("PlotFlow Premium Roadmap")}</b> {t("— nơi anh và người dùng có thể nhìn thấy sản phẩm đang đi tới đâu. Tính năng đã hoàn thiện sẽ chuyển sang")} <b>{t("Available")}</b>{t("; phần tiếp theo vẫn hiện rõ để ai cũng hiểu giá trị mình đang xây.")}</p>
          <div className="pf-pricing-proof"><b>{t("NO PAYMENT YET")}</b><span>{t("Đây là preview sản phẩm, không phải bảng giá đang bán chính thức.")}</span></div>
        </section>

        <section className="pf-pricing-plans" aria-label={t("PlotFlow plan preview")}>
          {PLANS.map((plan) => (
            <article key={plan.name} className={`pf-plan-card ${plan.featured ? "is-featured" : ""}`}>
              <div className="pf-plan-head">
                <span>{t(plan.eyebrow)}</span>
                <h2>{t(plan.name)}</h2>
                <strong>{t(plan.price)}</strong>
                <small>{t(plan.cadence)}</small>
                <p>{t(plan.description)}</p>
              </div>
              <div className="pf-plan-features">
                {plan.features.map(([label, vi, state]) => (
                  <div key={label} className="pf-plan-feature">
                    <i aria-hidden="true">{state === "available" ? "✓" : "○"}</i>
                    <span><b>{getLanguage() === "vi" ? vi : label}</b></span>
                    <em className={state}>{t(state === "available" ? "Available" : "Coming soon")}</em>
                  </div>
                ))}
              </div>
              <button type="button" onClick={onOpenWorkspace}>{t(onProjects ? "Explore projects" : plan.cta)}</button>
            </article>
          ))}
        </section>

        <section className="pf-premium-roadmap">
          <div className="pf-premium-roadmap-head">
            <span>{t("PREMIUM FEATURE BOARD")}</span>
            <h2>{t("Turn “coming soon” into")} <em>{t("available.")}</em></h2>
            <p>{t("Mỗi feature bên dưới là một cột mốc sản phẩm. Không cần làm tất cả cùng lúc; chỉ cần nhìn thấy thứ tiếp theo đáng để xây.")}</p>
          </div>
          <div className="pf-premium-roadmap-grid">
            {PREMIUM_ROADMAP.map((item, index) => (
              <article key={item.title}>
                <div><span>{String(index + 1).padStart(2, "0")}</span><em className={item.status === "Available" ? "available" : ""}>{t(item.status)}</em></div>
                <h3>{t(item.title)}</h3>
                <p>{t(item.copy)}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="pf-pricing-cta">
          <span>{t("THE TARGET")}</span>
          <h2>{t("One setup.")}<br/>{t("Every future sales update.")}</h2>
          <p>{t("Đó là premium promise cốt lõi của PlotFlow: design memory tồn tại lâu hơn một file giá.")}</p>
          <button type="button" onClick={onOpenWorkspace}>{t(onProjects ? "Explore projects" : "Continue building PlotFlow")} →</button>
        </section>
      </main>
    </div>
  );
}
