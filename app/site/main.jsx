import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import HomeLanding from "../src/components/HomeLanding.jsx";
import PricingPage from "../src/components/PricingPage.jsx";
import GlobalNav from "../src/components/GlobalNav.jsx";
import ProductShell from "../src/product/ProductShell.jsx";
import { PROJECTS } from "../src/product/projectCatalog.js";
import "../src/App.css";
import "../src/product/DetailExperience.css";
import "../src/styles/plotflow-tokens.css";
import "../src/components/CommercialShell.css";
import "./site.css";

const openHome = () => location.assign("/");
const openPricing = () => location.assign("/pricing");
const openProjects = () => location.assign("/du-an");
const openProject = id => location.assign(`/du-an/${id}`);
const featured = PROJECTS.slice(0, 3).map(project => ({
  ...project, status: project.masterplan ? "active" : "soon",
}));

function PublicSite() {
  const login = useRef(null);
  const [target, setTarget] = useState(null);
  const connecting = useRef(false);
  const pathname = location.pathname.replace(/\/$/, "") || "/";
  const browsingProjects = pathname === "/du-an" || pathname.startsWith("/du-an/");

  useEffect(() => {
    if (target && !login.current.open) login.current.showModal();
  }, [target]);

  async function connectSheet(project) {
    const path = `/projects/${project.id}/detail#detail-sheet-url`;
    if (connecting.current) return;
    connecting.current = true;
    try {
      const response = await fetch("/site/session", { cache: "no-store", signal: AbortSignal.timeout(2500) });
      if (response.status === 204) {
        location.assign(path);
        return;
      }
    } catch {
      // Cloudflare Access makes the final decision when the user continues.
    }
    connecting.current = false;
    setTarget({ path, name: project.name });
  }

  const signIn = () => setTarget({ path: "/projects" });
  const nav = { onSignIn: signIn, onProjects: openProjects, onProduct: openHome, onPricing: openPricing };
  let content;
  if (pathname === "/access-denied") {
    content = <>
      <GlobalNav {...nav} />
      <main className="pf-public-denied">
        <h1>Tài khoản chưa được cấp quyền</h1>
        <p>Vui lòng liên hệ quản trị viên PlotFlow để được cấp quyền cho tài khoản Google của bạn.</p>
        <a className="pf-public-back" href="/du-an">Quay lại xem dự án</a>
      </main>
    </>;
  } else if (pathname === "/pricing") {
    content = <PricingPage onBack={openHome} onOpenWorkspace={openProjects} onProjects={openProjects} onSignIn={signIn} />;
  } else if (browsingProjects) {
    content = <ProductShell guest onExitWorkspace={openHome} onSignIn={signIn} onConnect={connectSheet} />;
  } else {
    content = <HomeLanding onOpenProject={openProjects} onOpenPricing={openPricing} onSignIn={signIn}
      publicProjects={featured}
      onViewProject={openProject} />;
  }

  return <>
    {content}
    <dialog ref={login} className="pf-public-login" aria-labelledby="pf-public-login-title" onClose={() => setTarget(null)}
      onClick={event => { if (event.target === event.currentTarget) login.current.close(); }}>
      <section>
        <button className="pf-public-login-close" type="button" aria-label="Đóng" onClick={() => login.current.close()}>×</button>
        <h2 id="pf-public-login-title">Đăng nhập PlotFlow</h2>
        <p>{target?.name ? `Đăng nhập Google để kết nối Sheet cho ${target.name}.` : "Dùng tài khoản Google đã được cấp quyền để vào không gian làm việc."}</p>
        {target && <a className="pf-public-primary" href={target.path}>Tiếp tục với Google <span aria-hidden="true">↗</span></a>}
      </section>
    </dialog>
  </>;
}

createRoot(document.getElementById("root")).render(<PublicSite />);
