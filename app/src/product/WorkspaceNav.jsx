import WorkspaceAccount from "../project/WorkspaceAccount.jsx";
import { canUseWorkspaceRecords } from "../project/WorkspaceRecords.js";
import LanguageSwitch from "../i18n/LanguageSwitch.jsx";
import { t } from "../i18n/language.js";
import "./WorkspaceNav.css";
import ArtworkProfile from "../project/ArtworkProfile.jsx";
import CloudSaveStatus from "../project/CloudSaveStatus.jsx";
import BrandWordmark from "../components/BrandWordmark.jsx";
import GlobalNav from "../components/GlobalNav.jsx";

export default function WorkspaceNav({ screen, mode, project, onExitWorkspace, onProjects, onMode, onSignIn }) {
  const inProject = screen === "project";
  const label = onSignIn ? (text) => text : t;

  if (!inProject) {
    return (
      <GlobalNav
        active="projects"
        onProduct={onExitWorkspace}
        onProjects={onProjects}
        onOpenWorkspace={onProjects}
        onSignIn={onSignIn}
      />
    );
  }

  return (
    <header className="pf-shell-nav pf-shell-nav-project">
      <div className="pf-shell-nav-left">
        <BrandWordmark className="pf-shell-nav-brand" onClick={onExitWorkspace} />
        <button type="button" className="pf-shell-nav-back" onClick={onProjects}>
          <span aria-hidden="true">←</span> {label("All Projects")}
        </button>
      </div>
      <nav className="pf-shell-nav-modes" aria-label="Project navigation">
        <button type="button" className={mode === "landing" ? "active" : ""} onClick={() => onMode("landing")}>{label("Project Home")}</button>
        <button type="button" className={mode === "overview" ? "active" : ""} onClick={() => onMode("overview")}>{label("Overview")}</button>
        <button type="button" className={mode === "detail" ? "active" : ""} onClick={() => onMode("detail")}>{label("Detail")}</button>
      </nav>
      <div className="pf-shell-nav-right">
        <div className="pf-shell-nav-context">{project?.name || "Project"}</div>
        {onSignIn ? <button type="button" className="pf-global-nav-signin" onClick={onSignIn} aria-haspopup="dialog">Đăng nhập</button>
          : <><LanguageSwitch />{canUseWorkspaceRecords(project?.id) ? <WorkspaceAccount /> : <ArtworkProfile projectId={project?.id} />}<CloudSaveStatus compact /></>}
      </div>
    </header>
  );
}
