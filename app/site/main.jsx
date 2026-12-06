import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import HomeLanding from "../src/components/HomeLanding.jsx";
import PricingPage from "../src/components/PricingPage.jsx";
import GlobalNav from "../src/components/GlobalNav.jsx";
import { publicProjects, publicProjectPath } from "./projectCatalog.mjs";
import "../src/styles/plotflow-tokens.css";
import "../src/components/CommercialShell.css";
import "./site.css";

const openHome = () => location.assign("/");
const openPricing = () => location.assign("/pricing");
const openProjects = () => location.assign("/du-an");
const openProject = id => location.assign(publicProjectPath(id));

function ProjectPreview({ project }) {
  return <figure className={`pf-public-preview pf-public-preview--${project.tone}`}>
    <div className="pf-public-preview-map" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
    <figcaption>Sơ đồ minh họa</figcaption>
  </figure>;
}

function ProjectDirectory() {
  return <main className="pf-public-projects">
    <h1>Dự án</h1>
    <div className="pf-public-project-grid">
      {publicProjects.map(project => <a key={project.id} className="pf-public-project-card" href={publicProjectPath(project.id)}>
        <ProjectPreview project={project} />
        <div>
          <h2>{project.name}</h2>
          <p>{project.developer} · {project.location}</p>
          <span>Xem giới thiệu <span aria-hidden="true">→</span></span>
        </div>
      </a>)}
    </div>
  </main>;
}

function ProjectIntroduction({ project, onOpenWorkspace, busy }) {
  return <main className="pf-public-projects">
    <a className="pf-public-back" href="/du-an">← Tất cả dự án</a>
    <div className="pf-public-project-detail">
      <div>
        <p>{project.developer} · {project.location}</p>
        <h1>{project.name}</h1>
        <p>{project.description}</p>
        {project.workspace && <button className="pf-public-primary" type="button" onClick={onOpenWorkspace} disabled={busy}>
          {busy ? "Đang mở…" : "Mở không gian làm việc"}
        </button>}
      </div>
      <ProjectPreview project={project} />
    </div>
  </main>;
}

function PublicSite() {
  const login = useRef(null);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const pathname = location.pathname.replace(/\/$/, "") || "/";
  const project = publicProjects.find(item => publicProjectPath(item.id) === pathname);

  useEffect(() => {
    if (target && !login.current.open) login.current.showModal();
  }, [target]);

  async function openWorkspace(project) {
    const path = `/projects/${project.id}`;
    setBusy(true);
    try {
      const response = await fetch("/site/session", { cache: "no-store", signal: AbortSignal.timeout(2500) });
      if (response.status === 204) {
        location.assign(path);
        return;
      }
    } catch {
      // Cloudflare Access makes the final decision when the user continues.
    }
    setBusy(false);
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
  } else if (project || pathname === "/du-an") {
    content = <>
      <GlobalNav {...nav} active="projects" />
      {project
        ? <ProjectIntroduction project={project} busy={busy} onOpenWorkspace={() => openWorkspace(project)} />
        : <ProjectDirectory />}
    </>;
  } else {
    content = <HomeLanding onOpenProject={openProjects} onOpenPricing={openPricing} onSignIn={signIn}
      publicProjects={publicProjects.map((item, index) => ({ ...item, status: index === 0 ? "active" : "soon" }))}
      onViewProject={openProject} />;
  }

  return <>
    {content}
    <dialog ref={login} className="pf-public-login" aria-labelledby="pf-public-login-title" onClose={() => setTarget(null)}
      onClick={event => { if (event.target === event.currentTarget) login.current.close(); }}>
      <section>
        <button className="pf-public-login-close" type="button" aria-label="Đóng" onClick={() => login.current.close()}>×</button>
        <h2 id="pf-public-login-title">Đăng nhập PlotFlow</h2>
        <p>{target?.name ? `Đăng nhập để mở không gian làm việc của ${target.name}.` : "Dùng tài khoản Google đã được cấp quyền để vào không gian làm việc."}</p>
        {target && <a className="pf-public-primary" href={target.path}>Tiếp tục với Google <span aria-hidden="true">↗</span></a>}
      </section>
    </dialog>
  </>;
}

createRoot(document.getElementById("root")).render(<PublicSite />);
