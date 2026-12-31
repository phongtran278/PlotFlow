import DesignSaveControls from "../project/DesignSaveControls.jsx";
import WorkspaceAccount from "../project/WorkspaceAccount.jsx";
import { canUseWorkspaceRecords } from "../project/WorkspaceRecords.js";
import LanguageSwitch from "../i18n/LanguageSwitch.jsx";
import { t } from "../i18n/language.js";
import "./WorkspaceNav.css";
import DailyInsight from "./DailyInsight.jsx";
import { PlotFlowIcon } from "../design-system/PlotFlowIcon.jsx";
import ArtworkProfile from "../project/ArtworkProfile.jsx";
import CloudSaveStatus from "../project/CloudSaveStatus.jsx";
import BrandWordmark from "../components/BrandWordmark.jsx";
import GlobalNav from "../components/GlobalNav.jsx";

export default function WorkspaceNav({ screen, mode, project, onExitWorkspace, onProjects, onMode, onSignIn, useDesignSystem }) {
  const inProject = screen === "project";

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
          <span aria-hidden="true">←</span> {t("All Projects")}
        </button>
      </div>
      {!project?.previewOnly && <div className="pf-shell-nav-middle"><nav className="pf-shell-nav-modes" aria-label={t("Project navigation")}>
        <button type="button" className={mode === "landing" ? "active" : ""} aria-current={mode === "landing" ? "page" : undefined} onClick={() => onMode("landing")}>{useDesignSystem && <PlotFlowIcon name="layout" />}{t("Project Home")}</button>
        <button type="button" className={mode === "overview" ? "active" : ""} aria-current={mode === "overview" ? "page" : undefined} onClick={() => onMode("overview")}>{useDesignSystem && <PlotFlowIcon name="overview" />}{t("Overview")}</button>
        <button type="button" className={mode === "detail" ? "active" : ""} aria-current={mode === "detail" ? "page" : undefined} onClick={() => onMode("detail")}>{useDesignSystem && <PlotFlowIcon name="detail" />}{t("Detail")}</button>
      </nav>
        {!onSignIn && (mode === "overview" || mode === "detail") && !project?.cmsWorkspace && <DailyInsight />}
      </div>}
      <div className="pf-shell-nav-right">
        <div className="pf-shell-nav-context">{project?.name || "Project"}</div>
        <LanguageSwitch />
        {project?.cmsWorkspace?.canEdit && <a className="pf-shell-nav-back" href={"/admin?"+new URLSearchParams({workspace:project.cmsWorkspace.projectId,team:project.cmsWorkspace.teamId,lang:document.documentElement.lang==="en"?"en":"vi"})}>{t("Quản trị dự án")}</a>}
        {onSignIn ? <button type="button" className="pf-global-nav-signin" onClick={onSignIn} aria-haspopup="dialog">{t("Sign in")}</button>
          : !project?.previewOnly && !project?.cmsWorkspace && <>{canUseWorkspaceRecords(project?.id) ? <WorkspaceAccount /> : <ArtworkProfile projectId={project?.id} />}{project?.profile?.features?.designSaveControls && (mode === "overview" || mode === "detail") && <DesignSaveControls />}{!project?.profile?.inventoryWorkspace && <CloudSaveStatus compact />}</>}
      </div>
    </header>
  );
}

