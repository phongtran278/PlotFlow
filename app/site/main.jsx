import { createRoot } from "react-dom/client";
import HomeLanding from "../src/components/HomeLanding.jsx";
import PricingPage from "../src/components/PricingPage.jsx";
import GlobalNav from "../src/components/GlobalNav.jsx";
import "../src/styles/plotflow-tokens.css";
import "../src/components/CommercialShell.css";
import "./site.css";

const openHome = () => location.assign("/");
const openPricing = () => location.assign("/pricing");
const openWorkspace = () => location.assign("/projects");

function PublicSite() {
  if (location.pathname === "/access-denied") {
    return <>
      <GlobalNav onSignIn={openWorkspace} />
      <main className="pf-public-denied">
        <h1>Tài khoản chưa được cấp quyền</h1>
        <p>Vui lòng liên hệ quản trị viên PlotFlow để được cấp quyền cho tài khoản Google của bạn.</p>
        <button className="pf-global-nav-cta" type="button" onClick={openHome}>
          Về trang Sản phẩm
        </button>
      </main>
    </>;
  }
  if (location.pathname === "/pricing" || location.pathname === "/pricing/") {
    return <PricingPage onBack={openHome} onOpenWorkspace={openWorkspace} onSignIn={openWorkspace} />;
  }
  return <HomeLanding onOpenProject={openWorkspace} onOpenPricing={openPricing} onSignIn={openWorkspace} />;
}

createRoot(document.getElementById("root")).render(<PublicSite />);
