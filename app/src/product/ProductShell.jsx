import { readFreestyleUnits } from "../core/sales/freestyleUnits.js";
import { confirmLeaveDesignDraft } from "../project/DesignSaveNavigation.js";
import { setDesignDraftView } from "../project/CloudProjectState.js";
import { isWorkspaceViewSwitch } from "../project/DesignSaveScope.js";
import { t } from "../i18n/language.js";
import { canonicalHandoverGroup } from "../core/sales/overviewRow.js";
import { readUnitProfiles } from "../core/sales/unitProfiles.js";
import CloudSaveStatus from "../project/CloudSaveStatus.jsx";
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import "./ProductShell.css";
import "./WorkspaceDesignSystem.css";
import { openInventorySource } from "./InventorySourceDialog.jsx";
import { workspaceDesignEnabled } from "../design-system/workspaceDesign.js";
import "./OverviewCallouts.css";
import ProjectLanding from "./ProjectLanding.jsx";
import GuestDetail from "./GuestDetail.jsx";
import WorkspaceNav from "./WorkspaceNav.jsx";
import OverviewWorkspace from "./OverviewWorkspace.jsx";
import { ALL_OVERVIEW_GROUP, overviewUnitsForGroup } from "./overviewHandoverGroups.js";
import { PROJECTS } from "./projectCatalog.js";
import { overviewSalesUnits, readSalesSource, SALES_EVENT } from "../core/sales/projectSalesSource.js";
import { ProjectProvider } from "../project/ProjectContext.jsx";
import { canMountLegacyWorkspace, projectRouteId } from "../project/ProjectWorkspacePolicy.js";

import {cmsProductEnabled,isCmsProjectRoute,loadCmsCatalog,cmsProjectApi} from './cmsProjectCatalog.mjs';
const ConfiguredWorkspace = lazy(() => import("../project/ConfiguredWorkspace.jsx"));
const ProjectInventoryWorkspace = lazy(() => import("./ProjectInventoryWorkspace.jsx"));
const DEFAULT_OVERVIEW_GROUPS = ["Hoàn thiện", "Giãn xây", "Xây thô"];

const VALID_MODES = new Set(["landing", "overview", "detail"]);

function productPath(screen, project, mode, basePath) {
  if (screen !== "project" || !project?.id) return basePath;
  const suffix = mode === "overview" ? "/overview" : mode === "detail" ? "/detail" : "";
  return `${basePath}/${encodeURIComponent(project.id)}${suffix}`;
}

function readProductRoute(basePath, projects = PROJECTS) {
  const parts = window.location.pathname.split("/").filter(Boolean);
  const params = new URLSearchParams(window.location.search);
  const handover = params.get("handover") || "";
  if (`/${parts[0]}` === basePath) {
    const projectId = projectRouteId(parts[1]);
    const project = projects.find((item) => item.id === projectId) || projects[0];
    const mode = !project.previewOnly && VALID_MODES.has(parts[2]) ? parts[2] : "landing";
    const screen = projectId && projects.some((item) => item.id === projectId) ? "project" : "home";
    return { screen, project, mode, handover, legacy: false };
  }

  // Compatibility for the short-lived query-param routes shipped before slugs.
  const projectId = params.get("project") || "";
  const project = projects.find((item) => item.id === projectId) || projects[0];
  const mode = !project.previewOnly && VALID_MODES.has(params.get("mode")) ? params.get("mode") : "landing";
  const screen = projectId && projects.some(item => item.id === projectId) ? "project" : "home";
  return { screen, project, mode, handover, legacy: Boolean(params.get("workspace") || projectId || params.get("mode")) };
}

function writeProductRoute(screen, project, mode, { replace = false, basePath, handover = "" } = {}) {
  const url = new URL(window.location.href);
  url.pathname = productPath(screen, project, mode, basePath);
  url.searchParams.delete("workspace");
  url.searchParams.delete("project");
  url.searchParams.delete("mode");
  if (screen === "project" && mode === "overview" && handover) url.searchParams.set("handover", handover);
  else url.searchParams.delete("handover");
  if (url.href === window.location.href) return;
  const state = { plotflow: true, screen, projectId: project?.id || "", mode };
  window.history[replace ? "replaceState" : "pushState"](state, "", url);
}

function hibernateImages(root, preserveEditor = false) {
  if (!root) return;
  root.querySelectorAll("img").forEach((img) => {
    if (preserveEditor && img.closest(".lot-editor-shell")) return;
    const src = img.getAttribute("src");
    if (!src || img.dataset.pfMemoryHibernated === "1") return;
    img.dataset.pfMemoryHibernated = "1";
    img.dataset.pfMemorySrc = src;
    const srcset = img.getAttribute("srcset");
    if (srcset) img.dataset.pfMemorySrcset = srcset;
    img.removeAttribute("srcset");
    img.removeAttribute("src");
  });
  root.classList.add("is-memory-hibernated");
}

function restoreImages(root) {
  if (!root) return;
  root.querySelectorAll('img[data-pf-memory-hibernated="1"]').forEach((img) => {
    const src = img.dataset.pfMemorySrc;
    const srcset = img.dataset.pfMemorySrcset;
    if (src) img.setAttribute("src", src);
    if (srcset) img.setAttribute("srcset", srcset);
    delete img.dataset.pfMemoryHibernated;
    delete img.dataset.pfMemorySrc;
    delete img.dataset.pfMemorySrcset;
  });
  root.classList.remove("is-memory-hibernated");
}

function HubProjectCard({ project, index, onOpen }) {
  return (
    <button type="button" className="pf-hub-project-card" onClick={() => onOpen(project)}>
      <div className={`pf-hub-project-media tone-${project.tone}`}><div className="pf-hub-project-grid" aria-hidden="true" /></div>
      <div className="pf-hub-project-body">
        <div className="pf-hub-project-meta"><span>{String(index + 1).padStart(2, "0")}</span><em>{t(project.status)}</em></div>
        <strong>{project.name}</strong>
        <div className="pf-hub-project-foot"><small>{[project.developer, project.location].filter(Boolean).join(" · ") || (project.cmsWorkspace?.kind === "high-rise" ? t("Cao tầng") : t("Thấp tầng"))}</small><b>{t("Open →")}</b></div>
      </div>
    </button>
  );
}

export default function ProductShell(props) {
  const enabled = !props.guest && cmsProductEnabled(window.location.hostname);
  const directCms=isCmsProjectRoute(projectRouteId(window.location.pathname.split("/").filter(Boolean)[1]));
  const [catalog,setCatalog] = useState(enabled && directCms ? null : []);
  const [failed,setFailed] = useState(false);
  useEffect(()=>{
    if(!enabled)return;
    let active=true;
    loadCmsCatalog().then(rows=>active&&setCatalog(rows)).catch(()=>{if(active){setFailed(true);setCatalog([]);}});
    return()=>{active=false;};
  },[enabled]);
  const requested=projectRouteId(window.location.pathname.split('/').filter(Boolean)[1]);
  if(catalog===null)return <div className="pf-product-root"><p role="status" className="pf-overview-intro">Đang mở danh sách dự án…</p></div>;
  if(isCmsProjectRoute(requested)&&!catalog.some(p=>p.id===requested))return <div className="pf-product-root"><main className="pf-overview"><div className="pf-overview-coming"><strong>{failed?'Chưa kết nối được dữ liệu dự án.':'Dự án không khả dụng hoặc tài khoản không có quyền.'}</strong><a href="/projects">← Danh sách dự án</a>{failed&&<button onClick={()=>window.location.reload()}>Thử lại</button>}</div></main></div>;
  return <ProductShellContent {...props} projects={catalog.length?[...PROJECTS,...catalog]:PROJECTS}/>;
}
function ProductShellContent({ projects, children, onExitWorkspace, exclusiveEditor: editorRequested = false, guest = false, onSignIn, onConnect, legacyReady = true, prepareLegacy }) {
  const basePath = guest ? "/du-an" : "/projects";
  const initialRouteRef = useRef(null);
  if (!initialRouteRef.current) initialRouteRef.current = readProductRoute(basePath, projects);
  const [screen, setScreen] = useState(initialRouteRef.current.screen);
  const [project, setProject] = useState(initialRouteRef.current.project);
  const [mode, setMode] = useState(initialRouteRef.current.mode);
  const [developer, setDeveloper] = useState("All");
  const [query, setQuery] = useState("");
  const [requestedGroup, setRequestedGroup] = useState(initialRouteRef.current.handover);
  const configuredWorkspace = Boolean(!guest && screen === "project" && project.cmsWorkspace && mode !== "landing");
  const configuredDetail = configuredWorkspace && mode === "detail" && project.cmsWorkspace.kind === "high-rise";
  const sharedWorkspace = Boolean(!guest && screen === "project" && project.profile?.sharedWorkspace);
  const inventoryWorkspace = Boolean(!guest && screen === "project" && project.profile?.inventoryWorkspace && !sharedWorkspace && mode !== "landing");
  const [legacyInitialized, setLegacyInitialized] = useState(legacyReady);
  const legacyProject = !guest && canMountLegacyWorkspace(project, screen);
  const legacyWorkspace = legacyProject && legacyInitialized;
  const workspaceMounted = legacyWorkspace || sharedWorkspace;
  const legacyLoading = legacyProject && !legacyInitialized && mode !== "landing";

  useEffect(() => {
    if (!legacyLoading || !prepareLegacy) return;
    let mounted = true;
    prepareLegacy().then(ready => {
      if (mounted && ready) setLegacyInitialized(true);
    });
    return () => { mounted = false; };
  }, [legacyLoading, prepareLegacy]);
  const exclusiveEditor = editorRequested && legacyWorkspace;
  const [inventorySelection, setInventorySelection] = useState(null);
  const inventories = project.profile?.sales?.inventories || [];
  const zones = project.profile?.sales?.zones || [];
  const inventoryKey = `plotflow-active-inventory:${project.id}`;
  let storedInventory = "";
  if (!guest && inventories.length > 1) {
    try { storedInventory = sessionStorage.getItem(inventoryKey); }
    catch { /* The inventory can still be selected for the current view. */ }
  }
  const requestedInventory = inventorySelection?.projectId === project.id ? inventorySelection.id : storedInventory;
  const inventoryId = inventories.find(inventory => inventory.id === requestedInventory)?.id || inventories[0]?.id || "";
  const activeZoneId = inventories.find(inventory => inventory.id === inventoryId)?.zoneId || zones[0]?.id || "";
  const visibleInventories = zones.length ? inventories.filter(inventory => inventory.zoneId === activeZoneId) : inventories;
  function selectInventory(id) {
    if (id !== inventoryId && inventories.some(inventory => inventory.id === id)) {
      if (!confirmLeaveDesignDraft({ all: true })) return false;
      setInventorySelection({ projectId: project.id, id });
      try { sessionStorage.setItem(inventoryKey, id); }
      catch { /* The current selection stays available in memory. */ }
    }
    return true;
  }
  function selectZone(nextZoneId) {
    if (!nextZoneId || nextZoneId === activeZoneId) return;
    const firstInZone = inventories.find(inventory => inventory.zoneId === nextZoneId);
    if (firstInZone) selectInventory(firstInZone.id);
  }
  const [salesView, setSalesView] = useState(null);
  const currentSalesView = salesView?.projectId === project.id && salesView.inventoryId === inventoryId ? salesView : null;
  const fallbackFreestyleUnits = workspaceDesignEnabled && project.id === "vinhomes-saigon-park" && inventoryId === "common"
    ? readFreestyleUnits(project.id, inventoryId) : [];
  const sampleOverviewUnits = (activeZoneId && project.profile?.sales?.sampleUnitsByZone?.[activeZoneId] || [])
    .map((unit) => unit.overview).filter(Boolean);
  const liveSellUnits = workspaceMounted ? (
    currentSalesView?.units ?? overviewSalesUnits(readSalesSource(project.id, inventoryId), readUnitProfiles(project.id), fallbackFreestyleUnits)
  ) : [];
  const sellUnits = workspaceMounted ? (liveSellUnits.length ? liveSellUnits : sampleOverviewUnits) : [];
  const workspaceRef = useRef(null);
  const detailScrollRef = useRef(null);
  const overviewSyncReadyRef = useRef(false);
  function rememberDetailScroll() {
    const root = workspaceRef.current;
    if (!root || mode !== "detail" || screen !== "project") return;
    detailScrollRef.current = {
      projectId: project.id, inventoryId,
      positions: [".unit-sidebar", ".component-stage", ".component-canvas", ".studio-canvas-scroll", ".design-assignment-dock"].map(selector => {
        const node = root.querySelector(selector);
        return [selector, node?.scrollLeft || 0, node?.scrollTop || 0];
      }),
    };
  }

  useEffect(() => {
    if (exclusiveEditor) return undefined;
    if (initialRouteRef.current?.legacy) {
      const route = initialRouteRef.current;
      writeProductRoute(route.screen, route.project, route.mode, { replace: true, basePath, handover: route.handover });
      initialRouteRef.current = { ...initialRouteRef.current, legacy: false };
    }
    function onPopState() {
      const next = readProductRoute(basePath, projects);
      const sameProject = screen === "project" && next.screen === "project" && next.project.id === project.id;
      const switchingView = sameProject && isWorkspaceViewSwitch(mode, next.mode);
      const changingGroup = sameProject && mode === "overview" && next.mode === "overview" && next.handover !== requestedGroup;
      if (!switchingView && (!sameProject || mode !== next.mode || changingGroup)
          && !confirmLeaveDesignDraft({ all: !changingGroup, overview: changingGroup })) {
        writeProductRoute(screen, project, mode, { replace: true, basePath, handover: requestedGroup });
        return;
      }
      if (switchingView) {
        rememberDetailScroll();
        if (mode === "overview") {
          const currentGroup = document.querySelector(".pf-masterplan-stage")?.dataset.overviewGroup;
          if (currentGroup) setRequestedGroup(currentGroup);
        }
      }
      setProject(next.project);
      setScreen(next.screen);
      setMode(next.mode);
      if (switchingView && next.mode === "overview" && !next.project.cmsWorkspace) {
        // A view switch resumes the most recently used Overview, not an old
        // history entry's group (which may have a different draft).
        const rememberedGroup = requestedGroup || next.handover;
        setRequestedGroup(rememberedGroup);
        writeProductRoute(next.screen, next.project, next.mode, { replace: true, basePath, handover: rememberedGroup });
      } else if (next.mode === "overview") setRequestedGroup(next.handover);
      else if (!sameProject) setRequestedGroup("");
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [exclusiveEditor, basePath, screen, project, mode, inventoryId, requestedGroup, projects]);

  useEffect(() => {
    if (!workspaceMounted) return undefined;
    const sync = (event) => {
      if (event.detail?.projectId === project.id) setSalesView(event.detail);
    };
    window.addEventListener(SALES_EVENT, sync);
    return () => window.removeEventListener(SALES_EVENT, sync);
  }, [project.id, workspaceMounted]);

  useLayoutEffect(() => {
    if (exclusiveEditor) return undefined;
    document.body.classList.toggle("pf-product-home", screen === "home");
    document.body.classList.toggle("pf-product-project", screen === "project" && mode === "landing");
    document.body.classList.toggle("pf-product-overview", screen === "project" && mode === "overview");
    document.body.classList.toggle("pf-product-detail", screen === "project" && mode === "detail" && !inventoryWorkspace && (!configuredWorkspace || configuredDetail));
    document.body.classList.toggle("pf-workspace-design", workspaceDesignEnabled && !guest && screen === "project");
    return () => document.body.classList.remove("pf-product-home", "pf-product-project", "pf-product-overview", "pf-product-detail", "pf-workspace-design");
  }, [screen, mode, exclusiveEditor, project.id, inventoryWorkspace, configuredWorkspace, configuredDetail, guest]);
  useEffect(() => {
    if (exclusiveEditor) return;
    window.dispatchEvent(new CustomEvent("plotflow-product-view-changed", {
      detail: { screen, mode, projectId: project.id, legacyWorkspace },
    }));
  }, [screen, mode, exclusiveEditor, project.id, legacyWorkspace, inventoryWorkspace, guest]);

  const developers = useMemo(() => ["All", ...Array.from(new Set(projects.map((item) => item.developer).filter(Boolean)))], [projects]);
  const filteredProjects = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return projects.filter((item) => (
      (developer === "All" || item.developer === developer)
      && (!normalized || [item.code, item.name, item.developer, item.location, item.status].some((value) => String(value).toLowerCase().includes(normalized)))
    ));
  }, [developer, query, projects]);

  const overviewGroups = useMemo(() => {
    const fromSheet = Array.from(new Set(sellUnits.map((item) => canonicalHandoverGroup(item.handover))
      .filter(group => group && group !== ALL_OVERVIEW_GROUP)));
    const groups = fromSheet.length
      ? DEFAULT_OVERVIEW_GROUPS.filter((group) => fromSheet.includes(group)).concat(fromSheet.filter((group) => !DEFAULT_OVERVIEW_GROUPS.includes(group)))
      : DEFAULT_OVERVIEW_GROUPS;
    return [ALL_OVERVIEW_GROUP, ...groups];
  }, [sellUnits]);

  const overviewGroup = overviewGroups.includes(requestedGroup) ? requestedGroup : overviewGroups[1] || ALL_OVERVIEW_GROUP;
  const inventoryLabel = inventories.find(inventory => inventory.id === inventoryId)?.label || inventoryId;
  useLayoutEffect(() => {
    if (!guest) setDesignDraftView({
      mode: exclusiveEditor ? "detail" : screen === "project" ? mode : "landing",
      projectId: project.id, inventoryId, inventoryLabel, group: overviewGroup,
    });
  }, [guest, exclusiveEditor, screen, mode, project.id, inventoryId, inventoryLabel, overviewGroup]);
  const visibleSellUnits = useMemo(
    () => overviewUnitsForGroup(sellUnits, overviewGroup),
    [sellUnits, overviewGroup],
  );

  useEffect(() => {
    if (exclusiveEditor) return undefined;
    if (!workspaceMounted || screen !== "project" || mode !== "overview") {
      overviewSyncReadyRef.current = false;
      return undefined;
    }

    let raf1 = 0;
    let raf2 = 0;
    const dispatchGroup = (source) => {
      window.dispatchEvent(new CustomEvent("pf-overview-group-changed", { detail: { group: overviewGroup, source } }));
    };

    if (!overviewSyncReadyRef.current) {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          overviewSyncReadyRef.current = true;
          dispatchGroup("overview-entry-sync");
        });
      });
    } else {
      raf1 = window.requestAnimationFrame(() => dispatchGroup("overview-selection"));
    }

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [screen, mode, overviewGroup, inventoryId, exclusiveEditor, workspaceMounted]);

  const detailVisible = workspaceMounted && screen === "project" && mode === "detail";

  useLayoutEffect(() => {
    if (exclusiveEditor) return undefined;
    const root = workspaceRef.current;
    if (!root) return undefined;
    if (detailVisible) {
      restoreImages(root);
      const saved = detailScrollRef.current;
      if (saved?.projectId === project.id && saved.inventoryId === inventoryId) {
        const restoreScroll = () => {
          for (const [selector, left, top] of saved.positions) {
            const node = root.querySelector(selector);
            if (node) node.scrollTo({ left, top, behavior: "instant" });
          }
        };
        restoreScroll();
        // The physical poster spacer is recomputed by the Detail runtime on
        // its next animation frame. Restore again after that layout settles;
        // a hidden scroll container can otherwise clamp the saved pan to 0.
        let frame = requestAnimationFrame(() => {
          restoreScroll();
          frame = requestAnimationFrame(restoreScroll);
        });
        return () => cancelAnimationFrame(frame);
      }
    } else {
      hibernateImages(root);
    }
    return undefined;
  }, [detailVisible, exclusiveEditor, project.id, inventoryId]);

  useEffect(() => {
    if (exclusiveEditor) return undefined;
    function onLotHighlightChange(event) {
      const root = workspaceRef.current;
      if (!root) return;
      if (event?.detail?.active) hibernateImages(root, true);
      else if (detailVisible) restoreImages(root);
    }
    window.addEventListener("plotflow-lot-highlight-changed", onLotHighlightChange);
    return () => window.removeEventListener("plotflow-lot-highlight-changed", onLotHighlightChange);
  }, [detailVisible, exclusiveEditor]);

  function openProject(next) {
    if (!confirmLeaveDesignDraft({ all: true })) return;
    writeProductRoute("project", next, "landing", { basePath });
    setProject(next);
    setScreen("project");
    setMode("landing");
    setRequestedGroup("");
  }

  function openProjects() {
    if (!confirmLeaveDesignDraft({ all: true })) return;
    writeProductRoute("home", project, "landing", { basePath });
    setScreen("home");
    setMode("landing");
    setRequestedGroup("");
  }

  function openMode(nextMode) {
    const safeMode = !project.previewOnly && VALID_MODES.has(nextMode) ? nextMode : "landing";
    const switchingView = isWorkspaceViewSwitch(mode, safeMode);
    if (safeMode !== mode && !switchingView && !confirmLeaveDesignDraft({ all: true })) return;
    if (switchingView) {
      rememberDetailScroll();
      if (mode === "overview") setRequestedGroup(overviewGroup);
    }
    writeProductRoute("project", project, safeMode, { basePath, handover: project.cmsWorkspace ? "" : overviewGroup });
    setScreen("project");
    setMode(safeMode);
  }

  function selectOverviewGroup(group) {
    if (mode === "overview" && group !== overviewGroup && !confirmLeaveDesignDraft({ overview: true })) return;
    writeProductRoute("project", project, "overview", { basePath, handover: group });
    setRequestedGroup(group);
  }

  const shell = (
      <div data-active-project={screen === "project" ? project.id : ""} data-legacy-workspace={legacyWorkspace ? "active" : "inactive"} className={`pf-product-root ${exclusiveEditor && (legacyWorkspace || sharedWorkspace) ? "is-exclusive-editor" : ""}`}>
      {!exclusiveEditor && (
        <WorkspaceNav
          screen={screen}
          mode={mode}
          project={project}
          onExitWorkspace={() => { if (confirmLeaveDesignDraft({ all: true })) onExitWorkspace?.(); }}
          onProjects={openProjects}
          onMode={openMode}
          useDesignSystem={workspaceDesignEnabled && !guest}
          onSignIn={guest ? onSignIn : undefined}
        />
      )}

      {exclusiveEditor && <CloudSaveStatus />}

      <div
        ref={workspaceRef}
        hidden={!detailVisible && !exclusiveEditor}
        className={`pf-product-workspace ${(detailVisible || exclusiveEditor) ? "is-visible" : "is-hidden"}`}
      >
        {workspaceMounted ? children : null}
      </div>

      {guest && screen === "project" && mode === "detail" &&
        <GuestDetail onConnect={canMountLegacyWorkspace(project, screen) || project.profile?.inventoryWorkspace ? () => onConnect(project) : undefined} />}
      {configuredWorkspace && <div className={configuredDetail ? "pf-product-workspace is-visible" : "pf-cms-workspace"} data-cms-workspace><Suspense fallback={<p role="status">Đang mở dự án…</p>}>
        <ConfiguredWorkspace key={project.id} api={cmsProjectApi} teamId={project.cmsWorkspace.teamId} projectId={project.cmsWorkspace.projectId} lang={document.documentElement.lang==='en'?'en':'vi'} productMode={mode} onProductMode={openMode}/>
      </Suspense></div>}
      {inventoryWorkspace && (
        <Suspense fallback={<p role="status">Đang mở giỏ hàng…</p>}>
          <ProjectInventoryWorkspace key={project.id} project={project} mode={mode} onMode={openMode} />
        </Suspense>
      )}
      {legacyLoading && <main className="pf-overview"><p role="status">Đang mở dữ liệu dự án…</p></main>}
      {!guest && !legacyProject && !sharedWorkspace && !inventoryWorkspace && !configuredWorkspace && screen === "project" && mode === "detail" && (
        <main className="pf-overview" data-project-detail-unconfigured="true">
          <header className="pf-overview-intro"><div className="pf-overview-intro-copy"><h1>{project.name}</h1></div></header>
          <div className="pf-overview-coming"><strong>{t("Detail chưa được cấu hình")}</strong><span>{t("Dự án này cần bộ dữ liệu, sơ đồ và mẫu thiết kế riêng.")}</span></div>
        </main>
      )}

      {!exclusiveEditor && screen === "home" && (
        <main className="pf-project-hub">
          <section className="pf-hub-intro">
            <div>
              <span>{t("PROJECT WORKSPACE")}</span>
              <h1>{t("All projects.")}<br /><em>{t("One visual system.")}</em></h1>
              <p>{t("Move from project data and masterplan to Overview and Detail without losing context — while keeping every workspace inside the same design language.")}</p>
            </div>
            <div className="pf-hub-stat"><strong>{projects.filter(p=>!p.previewOnly).length}</strong><span>{t("projects in workspace")}</span><small>{t("Project Home → Overview → Detail")}</small></div>
          </section>
          <section className="pf-hub-library">
            <div className="pf-hub-section-head"><div><span>{t("PROJECT LIBRARY")}</span><h2>{t("Your projects")}</h2></div><small>{t("{{1}} shown", filteredProjects.length)}</small></div>
            <div className="pf-hub-tools">
              <label className="pf-hub-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Search projects")} /></label>
              <div className="pf-hub-filters">{developers.map((name) => <button key={name} type="button" className={developer === name ? "active" : ""} onClick={() => setDeveloper(name)}>{t(name)}</button>)}</div>
            </div>
            <div className="pf-hub-project-grid">{filteredProjects.map((item, index) => <HubProjectCard key={item.id} project={item} index={index} onOpen={openProject} />)}</div>
          </section>
        </main>
      )}

      {!exclusiveEditor && screen === "project" && mode === "landing" && <ProjectLanding project={project} onOverview={() => openMode("overview")} onDetail={() => openMode("detail")} onProjects={openProjects} />}
      {!exclusiveEditor && !inventoryWorkspace && !configuredWorkspace && !legacyLoading && screen === "project" && mode === "overview" && (
        <OverviewWorkspace
          project={project}
          overviewGroups={overviewGroups}
          inventoryId={inventoryId}
          inventories={workspaceMounted ? visibleInventories : []}
          zones={workspaceMounted ? zones : []}
          zoneId={activeZoneId}
          onZone={selectZone}
          onInventory={id => {
            if (!selectInventory(id)) return;
            if (workspaceDesignEnabled) selectOverviewGroup(ALL_OVERVIEW_GROUP);
          }}
          overviewGroup={overviewGroup}
          onOverviewGroup={selectOverviewGroup}
          sellUnits={workspaceMounted ? sellUnits : []}
          salesStatus={currentSalesView?.status}
          salesSource={workspaceMounted ? (currentSalesView?.source ?? readSalesSource(project.id, inventoryId).active) : null}
          onManageSource={workspaceDesignEnabled && !guest && workspaceMounted
            ? openInventorySource
            : canMountLegacyWorkspace(project, screen) || (guest && project.profile?.inventoryWorkspace) ? () => openMode("detail") : undefined}
          guest={guest}
          visibleSellUnits={workspaceMounted ? visibleSellUnits : []}
        />
      )}
      </div>
  );
  return guest ? shell : <ProjectProvider project={project} inventoryId={inventoryId} onInventory={selectInventory} zones={zones} zoneId={activeZoneId} onZone={selectZone}>{shell}</ProjectProvider>;
}


