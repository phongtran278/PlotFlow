import { Component, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import HomeLanding from "../src/components/HomeLanding.jsx";
import PricingPage from "../src/components/PricingPage.jsx";
import GlobalNav from "../src/components/GlobalNav.jsx";
import ProductShell from "../src/product/ProductShell.jsx";
import WorkspaceAccount from "../src/project/WorkspaceAccount.jsx";
import { PROJECTS } from "../src/product/projectCatalog.js";
import "../src/App.css";
import "../src/product/DetailExperience.css";
import "../src/styles/plotflow-tokens.css";
import "../src/components/CommercialShell.css";
import "./site.css";
import "./material-home.css";
import { useLanguage } from "../src/i18n/LanguageSwitch.jsx";
import { t } from "../src/i18n/language.js";
import { readWorkspaceSession, workspaceReturnPath } from "../src/project/workspaceSessionRoute.js";

const openHome = () => location.assign("/");
const openPricing = () => location.assign("/pricing");
const featured = PROJECTS.slice(0, 3).map(project => ({
  ...project, status: project.masterplan ? "active" : "soon",
  signal: project.previewOnly ? "Project preview" : undefined,
}));

function PublicSite() {
  useLanguage();
  const login = useRef(null);
  const [target, setTarget] = useState(null);
  const [session, setSession] = useState("checking");
  const connecting = useRef(false);
  const pathname = location.pathname.replace(/\/$/, "") || "/";
  const browsingProjects = pathname === "/du-an" || pathname.startsWith("/du-an/");
  const projectBase = session === "active" ? "/projects" : "/du-an";
  const openProjects = () => location.assign(projectBase);
  const openProject = id => location.assign(`${projectBase}/${id}`);
  const accountAction = session === "active"
    ? <WorkspaceAccount publicSession showLabel />
    : session === "checking" ? null : undefined;

  useEffect(() => {
    if (target && !login.current.open) login.current.showModal();
  }, [target]);

  useEffect(() => {
    let disposed = false;
    function refreshSession() {
      void readWorkspaceSession().then(status => {
        if (disposed) return;
        setSession(status);
        if (status === "active" && browsingProjects) {
          location.replace(workspaceReturnPath(`/projects${pathname.slice("/du-an".length)}${location.search}${location.hash}`));
        }
      });
    }
    function restoreFromHistory(event) {
      if (event.persisted) refreshSession();
    }
    refreshSession();
    window.addEventListener("pageshow", restoreFromHistory);
    return () => {
      disposed = true;
      window.removeEventListener("pageshow", restoreFromHistory);
    };
  }, [pathname, browsingProjects]);

  async function enterWorkspace(path, name) {
    if (connecting.current) return;
    connecting.current = true;
    try {
      const status = await readWorkspaceSession();
      setSession(status);
      if (status === "signed-out") setTarget({ path, name });
      else location.assign(path);
    } finally {
      connecting.current = false;
    }
  }

  const connectSheet = project => enterWorkspace(`/projects/${project.id}/detail#detail-sheet-url`, project.name);

  const signIn = () => {
    const current = new URL(location.href);
    const path = current.pathname.replace(/\/$/, "");
    return enterWorkspace(/^\/du-an(?:\/|$)/.test(path)
      ? `/projects${path.slice("/du-an".length)}${current.search}${current.hash}`
      : "/projects");
  };
  const nav = { onSignIn: signIn, accountAction, onProjects: openProjects, onProduct: openHome, onPricing: openPricing };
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
    content = <PricingPage onBack={openHome} onOpenWorkspace={openProjects} onProjects={openProjects} onSignIn={signIn} accountAction={accountAction} />;
  } else if (browsingProjects) {
    content = <ProductShell guest onExitWorkspace={openHome} onSignIn={signIn} onConnect={connectSheet} />;
  } else {
    content = <HomeLanding onOpenProject={openProjects} onOpenPricing={openPricing} onSignIn={signIn} accountAction={accountAction}
      material={import.meta.env.VITE_PLOTFLOW_MATERIAL_HOME === "1"}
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

class PublicSiteBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error("PlotFlow public site failed to render", error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main id="pf-site-error" style={{ maxWidth: "32rem", margin: "15vh auto", padding: 24, fontFamily: "system-ui" }}>
      <h1>PlotFlow</h1>
      <p>Trang chưa tải được. Bạn có thể mở Workspace trực tiếp.</p>
      <a href="/projects">Open Workspace</a>
      {" · "}
      <a href="/">Try again / Thử lại</a>
    </main>;
  }
}

createRoot(document.getElementById("root")).render(<PublicSiteBoundary><PublicSite /></PublicSiteBoundary>);
