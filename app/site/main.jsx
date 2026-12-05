import { createRoot } from "react-dom/client";
import { useSyncExternalStore } from "react";
import HomeLanding from "../src/components/HomeLanding.jsx";
import PricingPage from "../src/components/PricingPage.jsx";
import GlobalNav from "../src/components/GlobalNav.jsx";
import { getLanguage, subscribeLanguage } from "../src/i18n/language.js";
import "../src/styles/plotflow-tokens.css";
import "../src/components/CommercialShell.css";
import "./site.css";

const openHome = () => location.assign("/");
const openPricing = () => location.assign("/pricing");
const openWorkspace = () => location.assign("/projects");

function PublicSite() {
  const vi = useSyncExternalStore(subscribeLanguage, getLanguage) === "vi";
  if (location.pathname === "/access-denied") {
    return <>
      <GlobalNav onSignIn={openWorkspace} />
      <main className="pf-public-denied">
        <h1>{vi ? "Tài khoản chưa được cấp quyền" : "This account hasn’t been granted access"}</h1>
        <p>{vi ? "Vui lòng liên hệ quản trị viên PlotFlow để được cấp quyền cho tài khoản Google của bạn."
          : "Please contact the PlotFlow administrator to request access for your Google account."}</p>
        <button className="pf-global-nav-cta" type="button" onClick={openHome}>
          {vi ? "Về trang Sản phẩm" : "Back to Product"}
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
