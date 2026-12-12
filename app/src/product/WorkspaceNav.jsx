import DesignSaveControls from "../project/DesignSaveControls.jsx";
import WorkspaceAccount from "../project/WorkspaceAccount.jsx";
import { canUseWorkspaceRecords, workspaceProjectId } from "../project/WorkspaceRecords.js";
import LanguageSwitch from "../i18n/LanguageSwitch.jsx";
import { t } from "../i18n/language.js";
import "./WorkspaceNav.css";
import ArtworkProfile from "../project/ArtworkProfile.jsx";
import CloudSaveStatus from "../project/CloudSaveStatus.jsx";
import BrandWordmark from "../components/BrandWordmark.jsx";
import GlobalNav from "../components/GlobalNav.jsx";

export default function WorkspaceNav({ screen, mode, project, onExitWorkspace, onProjects, onMode, onSignIn }) {
  const inProject = screen === "project";

  if (!inProject) {
    return (
      <GlobalNav
        active="projects"
        onProduct={onExitWorkspace}
        onProjects={onProjects}
        onSignIn={onSignIn}
        accountAction={!onSignIn && canUseWorkspaceRecords(workspaceProjectId) ? <WorkspaceAccount showLabel /> : undefined}
      />
    );
  }

  return (
    <header className="pf-shell-nav pf-shell-nav-project">
      <div className="pf-shell-nav-left">
        <BrandWordmark className="pf-shell-nav-brand" onClick={onExitWorkspace} />
        <button type="button" className="pf-shell-nav-back" onClick={onProjects}>
          <span aria-hidden="true">←</span> {t("All Projects")}
        </button>
      </div>
      {!project?.previewOnly && <nav className="pf-shell-nav-modes" aria-label={t("Project navigation")}>
        <button type="button" className={mode === "landing" ? "active" : ""} onClick={() => onMode("landing")}>{t("Project Home")}</button>
        <button type="button" className={mode === "overview" ? "active" : ""} onClick={() => onMode("overview")}>{t("Overview")}</button>
        <button type="button" className={mode === "detail" ? "active" : ""} onClick={() => onMode("detail")}>{t("Detail")}</button>
      </nav>}
      <div className="pf-shell-nav-right">
        <div className="pf-shell-nav-context">{project?.name || "Project"}</div>
        <LanguageSwitch />
        {onSignIn ? <button type="button" className="pf-global-nav-signin" onClick={onSignIn} aria-haspopup="dialog">{t("Sign in")}</button>
          : !project?.previewOnly && <>{canUseWorkspaceRecords(project?.id) ? <WorkspaceAccount /> : <ArtworkProfile projectId={project?.id} />}{project?.id === "vinhomes-saigon-park" && (mode === "overview" || mode === "detail") && <DesignSaveControls />}{!project?.profile?.inventoryWorkspace && <CloudSaveStatus compact />}</>}
      </div>
    </header>
  );
}
