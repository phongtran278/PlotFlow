import { useRef, useState } from "react";
import "../src/styles/plotflow-tokens.css";
import "../src/components/BrandWordmark.css";
import "../src/components/Button.css";
import "./homepage.css";
import overviewPreview from "./overview-demo.webp";

const workspaceUrl = import.meta.env.VITE_PLOTFLOW_WORKSPACE_URL
  || "https://plotflow-ui-staging.phongtran7076.workers.dev/projects";

const sections = [
  ["#top", "Home"],
  ["#features", "Features"],
  ["#how-it-works", "How it works"],
  ["#about", "About"],
];

const painPoints = [
  ["Too much clicking", "Lặp lại từng thao tác cho mỗi căn."],
  ["Too much manual work", "Dò mã căn, đối chiếu bảng giá, sửa từng thiết kế."],
  ["Too little time", "Ít thời gian cho bố cục và chất lượng thiết kế."],
];

const features = [
  ["Fast AF.", "Nạp dữ liệu từ Google Sheet hoặc Excel vào cùng một quy trình."],
  ["Spot on.", "Dùng mã căn để tìm vị trí trên mặt bằng và kiểm tra lô được đánh dấu."],
  ["Mess to masterpiece.", "Dùng cùng một giỏ hàng cho bản tổng quan Overview và poster từng căn Detail."],
  ["More flow. Less stress.", "Tinh chỉnh đường nối, vị trí thẻ và bố cục rồi xuất PNG hoặc PDF từ Overview."],
];

const steps = [
  ["Choose your project", "Mở dự án và kết nối giỏ hàng."],
  ["Explore your floorplan", "Xem mặt bằng tổng thể và tìm căn theo mã."],
  ["Get things flowing", "Chỉnh Overview hoặc Detail, xem trước và xuất file."],
];

function WorkspaceLink({ children, className = "" }) {
  return <a className={`pf-button pf-button--primary pf-button--lg ${className}`} href={workspaceUrl}>{children}</a>;
}

function SectionLinks({ onSelect }) {
  return sections.map(([href, label]) => <a key={href} href={href} onClick={onSelect}>{label}</a>);
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const toggle = useRef(null);
  function closeMenu(event) {
    if (event.key !== "Escape" || !menuOpen) return;
    setMenuOpen(false);
    toggle.current?.focus();
  }

  return (
    <header className="pf-public-header" onKeyDown={closeMenu}>
      <div className="pf-public-width pf-public-header-inner">
        <a className="pf-brand-wordmark" href="#top" aria-label="Trang chủ PlotFlow">PlotFlow</a>
        <button
          ref={toggle}
          type="button"
          className="pf-button pf-button--secondary pf-button--lg pf-public-menu-toggle"
          aria-controls="public-navigation"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? "Đóng" : "Menu"}
        </button>
        <nav id="public-navigation" className="pf-public-nav" data-open={menuOpen} aria-label="Điều hướng chính">
          <SectionLinks onSelect={() => setMenuOpen(false)} />
          <a href={workspaceUrl}>Login</a>
        </nav>
        <WorkspaceLink>Get Started <span className="pf-public-outbound" aria-hidden="true" /></WorkspaceLink>
      </div>
    </header>
  );
}

export default function Homepage() {
  return (
    <>
      <a className="pf-public-skip" href="#main">Tới nội dung</a>
      <Header />
      <main id="main" tabIndex={-1}>
        <section id="top" tabIndex={-1} className="pf-public-width pf-public-hero">
          <div className="pf-public-hero-copy">
            <p className="pf-public-eyebrow">Your real estate workflow, reimagined.</p>
            <h1>Life’s too short<br /><em>để chấm căn<br className="pf-public-hero-break" /> chậm và sai.</em></h1>
            <p className="pf-public-tagline">Less clicking. More living.</p>
            <p>Bớt thao tác. Bớt sai sót. Thêm thời gian cho những việc thực sự đáng làm.</p>
            <div className="pf-public-hero-actions">
              <WorkspaceLink>Get into the flow <span className="pf-public-outbound" aria-hidden="true" /></WorkspaceLink>
              <a className="pf-button pf-button--secondary pf-button--lg" href="#features">Explore PlotFlow <span aria-hidden="true">↓</span></a>
            </div>
          </div>
          <figure className="pf-public-preview">
            <img src={overviewPreview} alt="Bản Overview xuất từ PlotFlow, hiển thị thẻ căn và đường nối tới từng vị trí trên mặt bằng" width="1320" height="934" fetchPriority="high" />
            <figcaption><strong>PlotFlow Overview</strong><span>Dữ liệu minh họa</span></figcaption>
          </figure>
        </section>

        <section className="pf-public-pain">
          <div className="pf-public-width pf-public-section">
            <h2>Chấm căn thôi mà.<br /> Có cần khổ vậy không?</h2>
            <p>Hàng nghìn căn. Hàng trăm mặt bằng. Vô số lần click chuột. Chỉ cần một phút mất tập trung, mọi thứ lại phải kiểm tra từ đầu.</p>
            <ul className="pf-public-pain-grid">
              {painPoints.map(([title, body]) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}
            </ul>
          </div>
        </section>

        <section id="features" tabIndex={-1} className="pf-public-width pf-public-section">
          <h2>Meet PlotFlow.<br /><em>Your new favorite shortcut.</em></h2>
          <p>Một cách làm việc trực quan hơn, ít thao tác thủ công hơn.</p>
          <ul className="pf-public-feature-grid">
            {features.map(([title, body]) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}
          </ul>
        </section>

        <section id="how-it-works" tabIndex={-1} className="pf-public-how">
          <div className="pf-public-width pf-public-section">
            <h2>From floorplan to flow.</h2>
            <ol className="pf-public-step-grid">
              {steps.map(([title, body]) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}
            </ol>
          </div>
        </section>

        <section id="about" tabIndex={-1} className="pf-public-manifesto">
          <div className="pf-public-width pf-public-section">
            <h2>Born to create.<br /><em>Not to click all day.</em></h2>
            <p>Bạn sinh ra để sáng tạo, không phải để dành cả thanh xuân chấm từng căn hộ.</p>
          </div>
        </section>

        <section className="pf-public-width pf-public-section pf-public-final">
          <div>
            <h2>Ready to give a click?</h2>
            <p>Tạm biệt những ngày chấm căn đến quên giờ tan làm.</p>
          </div>
          <WorkspaceLink>Let’s PlotFlow <span className="pf-public-outbound" aria-hidden="true" /></WorkspaceLink>
        </section>
      </main>

      <footer className="pf-public-footer">
        <div className="pf-public-width pf-public-footer-inner">
          <div><a className="pf-brand-wordmark" href="#top" aria-label="Trang chủ PlotFlow">PlotFlow</a><p>Less clicking. More living.</p></div>
          <nav aria-label="Điều hướng cuối trang"><SectionLinks /><a href={workspaceUrl}>Login</a></nav>
          <small>© {new Date().getFullYear()} PlotFlow</small>
        </div>
      </footer>
    </>
  );
}
