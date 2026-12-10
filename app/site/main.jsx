import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import MaterialHome from "./MaterialHome.jsx";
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
import { useLanguage } from "../src/i18n/LanguageSwitch.jsx";
import { t } from "../src/i18n/language.js";
import { workspaceReturnPath } from "../src/project/workspaceSessionRoute.js";

const openHome = () => location.assign("/");
const openPricing = () => location.assign("/pricing");
const openProjects = () => location.assign("/du-an");
const openProject = id => location.assign(`/du-an/${id}`);
const featured = PROJECTS.slice(0, 3).map(project => ({
  ...project, status: project.masterplan ? "active" : "soon",
}));

function PublicSite() {
  useLanguage();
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

  const signIn = () => {
    const current = new URL(location.href);
    const path = current.pathname.replace(/\/$/, "");
    setTarget({ path: /^\/du-an(?:\/|$)/.test(path)
      ? `/projects${path.slice("/du-an".length)}${current.search}${current.hash}`
      : "/projects" });
  };
  const nav = { onSignIn: signIn, onProjects: openProjects, onProduct: openHome, onPricing: openPricing };
  let content;
  if (pathname === "/session-expired") {
    const returnTo = workspaceReturnPath(new URLSearchParams(location.search).get("returnTo"));
    content = <>
      <GlobalNav {...nav} onSignIn={() => location.assign(returnTo)} />
      <main className="pf-public-denied">
        <h1>{t("Your PlotFlow session has expired")}</h1>
        <p>{t("Sign in again to return to the page you were working on.")}</p>
        <div className="pf-public-session-actions">
          <a className="pf-public-primary" href={returnTo}>{t("Continue with Google")} <span aria-hidden="true">↗</span></a>
          <a className="pf-public-back" href="/du-an">{t("Back to projects")}</a>
        </div>
      </main>
    </>;
  } else if (pathname === "/access-denied") {
    content = <>
      <GlobalNav {...nav} />
      <main className="pf-public-denied">
        <h1>{t("Account access required")}</h1>
        <p>{t("Contact your PlotFlow administrator to request access for your Google account.")}</p>
        <a className="pf-public-back" href="/du-an">{t("Back to projects")}</a>
      </main>
    </>;
  } else if (pathname === "/pricing") {
    content = <PricingPage onBack={openHome} onOpenWorkspace={openProjects} onProjects={openProjects} onSignIn={signIn} />;
  } else if (browsingProjects) {
    content = <ProductShell guest onExitWorkspace={openHome} onSignIn={signIn} onConnect={connectSheet} />;
  } else if (import.meta.env.VITE_PLOTFLOW_MATERIAL_HOME === "1") {
    content = <MaterialHome projects={featured} onSignIn={signIn} />;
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
        <button className="pf-public-login-close" type="button" aria-label={t("Close")} onClick={() => login.current.close()}>×</button>
        <h2 id="pf-public-login-title">{t("Sign in to PlotFlow")}</h2>
        <p>{target?.name ? t("Sign in with Google to connect a Sheet for {{1}}.", target.name) : t("Use an approved Google account to open the workspace.")}</p>
        {target && <a className="pf-public-primary" href={target.path}>{t("Continue with Google")} <span aria-hidden="true">↗</span></a>}
      </section>
    </dialog>
  </>;
}

createRoot(document.getElementById("root")).render(<PublicSite />);
