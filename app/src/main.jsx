import { workspaceSessionRedirect } from "./project/workspaceSessionRoute.js";
import SalesLibrary from "./project/SalesLibrary.jsx";
import { canUseWorkspaceRecords, readWorkspaceRecord, salesPath, workspaceProjectId } from "./project/WorkspaceRecords.js";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./styles/plotflow-tokens.css";
import "./design-system/PlotFlowWorkspaceControls.css";
import "./components/CommercialShell.css";
import "./components/WorkspaceReturn.css";
// Historical anchor reset is intentionally not run at boot; migration requires explicit review.
import "./product/DetailHomeLanguage.css";
import "./product/DetailExperience.css";
import "./styles/buttonToneRefinement.css";
import "./styles/locatorWorkflowCleanup.css";
import App from "./App.jsx";
import HomeLanding from "./components/HomeLanding.jsx";
import PricingPage from "./components/PricingPage.jsx";
import { useLanguage } from "./i18n/LanguageSwitch.jsx";
import { t as uiText } from "./i18n/language.js";
import WorkspaceController from "./components/WorkspaceController.jsx";
import WorkspaceScrollSurfaceFix from "./components/WorkspaceScrollSurfaceFix.jsx";
import ProjectSettings from "./components/ProjectSettings.jsx";
import PinScaleControl from "./components/PinScaleControl.jsx";
import AutoFloorplanSource from "./components/AutoFloorplanSource.jsx";
import MemoryGovernor from "./components/MemoryGovernor.jsx";
import LotTileRuntime from "./components/LotTileRuntime.jsx";
import ProductShell from "./product/ProductShell.jsx";
import { getProjectById } from "./product/projectCatalog.js";
import { cmsProductEnabled, isCmsProjectRoute } from "./product/cmsProjectCatalog.mjs";
import { projectRouteId } from "./project/ProjectWorkspacePolicy.js";
import PlotFlowDesignSystem from "./design-system/PlotFlowDesignSystem.jsx";
import DetailModeRecovery from "./product/DetailModeRecovery.jsx";
import OverviewZoomRuntime from "./product/OverviewZoomRuntime.jsx";
import OverviewRasterRuntime from "./product/OverviewRasterRuntime.jsx";
import OverviewWindowsFixedBitmapRuntime from "./product/OverviewWindowsFixedBitmapRuntime.jsx";
import OverviewExportRuntime from "./product/OverviewExportRuntime.jsx";
import OverviewHeaderExportRuntime from "./product/OverviewHeaderExportRuntime.jsx";
import OverviewAnchorRuntime from "./product/OverviewAnchorRuntime.jsx";
import OverviewLiveUnitsRuntime from "./product/OverviewLiveUnitsRuntime.jsx";
import OverviewDetailLocatorBridge from "./product/OverviewDetailLocatorBridge.jsx";
import OverviewControlRailRuntime from "./product/OverviewControlRailRuntime.jsx";
import OverviewPrecisionArrangeRuntime from "./product/OverviewPrecisionArrangeRuntime.jsx";
import OverviewV2Runtime from "./product/OverviewV2Runtime.jsx";
import OverviewArrangeLogicRuntimeV3 from "./product/OverviewArrangeLogicRuntimeV3.jsx";
import OverviewPenRuntime from "./product/OverviewPenRuntime.jsx";
import OverviewHighlightPointEditRuntime from "./product/OverviewHighlightPointEditRuntime.jsx";
import OverviewSimplifiedRuntime from "./product/OverviewSimplifiedRuntime.jsx";
import OverviewGuideRuntime from "./product/OverviewGuideRuntime.jsx";
import OverviewInteractionRuntime from "./product/OverviewInteractionRuntime.jsx";
import OverviewLayerRevealRuntime from "./product/OverviewLayerRevealRuntime.jsx";
import OverviewUnitBadgeRuntime from "./product/OverviewUnitBadgeRuntime.jsx";
import WindowsOverviewViewportRuntime from "./product/WindowsOverviewViewportRuntime.jsx";
import "./product/OverviewControlRailTwoRows.css";
import "./product/OverviewFinalPolish.css";
import { installMemoryProfile } from "./runtime/memoryProfile.js";
import { installPreviewInteractions } from "./previewInteractions.js";
import { bootstrapCloudProjectState } from "./project/CloudProjectState.js";

window.__PLOTFLOW_BUILD__ = __PLOTFLOW_BUILD_COMMIT__;
document.documentElement.dataset.plotflowBuild = __PLOTFLOW_BUILD_COMMIT__;
console.info(`[PlotFlow] build ${__PLOTFLOW_BUILD_COMMIT__}`);

installMemoryProfile();

function isWindowsPlatform() {
  if (typeof navigator === "undefined") return false;
  const value = String(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || "").toLowerCase();
  return value.includes("win");
}

function useExclusiveFloorplanEditing() {
  const [editing, setEditing] = useState(() => document.body.classList.contains("plotflow-floorplan-editing"));
  useEffect(() => {
    const sync = () => setEditing(document.body.classList.contains("plotflow-floorplan-editing"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return editing;
}

function useLotHighlightEditing() {
  const [editing, setEditing] = useState(() => document.body.classList.contains("plotflow-lot-highlight-editing"));
  useEffect(() => {
    const sync = () => setEditing(document.body.classList.contains("plotflow-lot-highlight-editing"));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);
  return editing;
}

function useOverviewActive() {
  const [active, setActive] = useState(() => document.body.classList.contains("pf-product-overview"));
  useEffect(() => {
    function onProductViewChange(event) { setActive(event?.detail?.screen === "project" && event?.detail?.mode === "overview"); }
    window.addEventListener("plotflow-product-view-changed", onProductViewChange);
    return () => window.removeEventListener("plotflow-product-view-changed", onProductViewChange);
  }, []);
  return active;
}

function PreviewInteractionsRuntime({ disabled }) {
  useEffect(() => {
    window.__plotflowPreviewInteractionsCleanup?.();
    window.__plotflowPreviewInteractionsCleanup = null;
    if (disabled) return undefined;
    const cleanup = installPreviewInteractions();
    window.__plotflowPreviewInteractionsCleanup = cleanup;
    return () => {
      cleanup?.();
      if (window.__plotflowPreviewInteractionsCleanup === cleanup) window.__plotflowPreviewInteractionsCleanup = null;
    };
  }, [disabled]);
  return null;
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.__plotflowPreviewInteractionsCleanup?.();
    window.__plotflowPreviewInteractionsCleanup = null;
  });
}

function OverviewMasterplanEngine() {
  const [sourceKey, setSourceKey] = useState("");
  useEffect(() => {
    function sync() {
      const stage = document.querySelector('.pf-masterplan-stage[data-overview-render-mode="raster"]');
      const next = stage?.dataset?.overviewRasterSource || "";
      setSourceKey((current) => current === next ? current : next);
    }
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-overview-render-mode", "data-overview-group", "data-overview-raster-source"] });
    return () => observer.disconnect();
  }, []);
  if (!sourceKey) return null;
  return isWindowsPlatform() ? <OverviewWindowsFixedBitmapRuntime key={`windows-fixed:${sourceKey}`} /> : <OverviewRasterRuntime key={sourceKey} />;
}

function OverviewRuntimes() {
  return <><OverviewZoomRuntime/><WindowsOverviewViewportRuntime/><OverviewMasterplanEngine/><OverviewExportRuntime/><OverviewHeaderExportRuntime/><OverviewAnchorRuntime/><OverviewLiveUnitsRuntime/><OverviewDetailLocatorBridge/><OverviewControlRailRuntime/><OverviewPrecisionArrangeRuntime/><OverviewV2Runtime/><OverviewArrangeLogicRuntimeV3/><OverviewPenRuntime/><OverviewHighlightPointEditRuntime/><OverviewSimplifiedRuntime/><OverviewGuideRuntime/><OverviewInteractionRuntime/><OverviewLayerRevealRuntime/><OverviewUnitBadgeRuntime/></>;
}

function WorkspaceAuxiliaryRuntimes() {
  const overviewActive = useOverviewActive();
  const lotHighlightEditing = useLotHighlightEditing();
  if (lotHighlightEditing) return <MemoryGovernor/>;
  return <><AutoFloorplanSource/><MemoryGovernor/><LotTileRuntime/><WorkspaceController/><WorkspaceScrollSurfaceFix/><ProjectSettings/><PinScaleControl/><DetailModeRecovery/>{overviewActive && <OverviewRuntimes/>}</>;
}

function readPlotFlowView() {
  const { pathname, search } = window.location;
  if (pathname === "/pricing" || pathname === "/pricing/") return "pricing";
  if (/^\/projects(?:\/|$)/.test(pathname)) return "workspace";
  const params = new URLSearchParams(search);
  return params.get("workspace") === "1" || params.get("project") ? "workspace" : "home";
}

function PlotFlowExperience({ legacyReady }) {
  const [view, setView] = useState(readPlotFlowView);
  const floorplanEditing = useExclusiveFloorplanEditing();
  const lotHighlightEditing = useLotHighlightEditing();

  useEffect(() => {
    const onPopState = () => setView(readPlotFlowView());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function openWorkspace(projectId) {
    const url = new URL(window.location.href);
    url.pathname = typeof projectId === "string" ? `/projects/${encodeURIComponent(projectId)}` : "/projects";
    url.searchParams.delete("workspace");
    url.searchParams.delete("project");
    url.searchParams.delete("mode");
    window.history.pushState({ plotflow: true }, "", url);
    setView("workspace");
  }

  function exitWorkspace() {
    if (import.meta.env.VITE_PLOTFLOW_PRIVATE_PRODUCTION === "1") {
      window.location.assign("/");
      return;
    }
    const url = new URL(window.location.href);
    url.pathname = "/";
    url.searchParams.delete("workspace");
    url.searchParams.delete("project");
    url.searchParams.delete("mode");
    window.history.pushState({ plotflow: true }, "", url);
    setView("home");
  }

  function openPricing() {
    const url = new URL(window.location.href);
    url.pathname = "/pricing";
    url.search = "";
    window.history.pushState({ plotflow: true }, "", url);
    setView("pricing");
  }

  function backHome() {
    const url = new URL(window.location.href);
    url.pathname = "/";
    url.search = "";
    window.history.pushState({ plotflow: true }, "", url);
    setView("home");
  }

  if (view === "pricing") return <PricingPage onBack={backHome} onOpenWorkspace={openWorkspace} />;
  if (view === "home") return <HomeLanding onOpenProject={openWorkspace} onViewProject={openWorkspace} onOpenPricing={openPricing} />;
  return <ProductShell onExitWorkspace={exitWorkspace} exclusiveEditor={floorplanEditing} legacyReady={legacyReady} prepareLegacy={prepareLegacyWorkspace}><PreviewInteractionsRuntime disabled={floorplanEditing || lotHighlightEditing}/><App/>{!floorplanEditing && <WorkspaceAuxiliaryRuntimes/>}</ProductShell>;
}

function RootExperience({ salesOnly, legacyReady }) {
  useLanguage();
  if (salesOnly) return <SalesLibrary />;
  const params = new URLSearchParams(window.location.search);
  if (params.get("design-system") === "1") return <PlotFlowDesignSystem/>;
  return <PlotFlowExperience legacyReady={legacyReady} />;
}

function currentProjectSkipsLegacyStartup() {
  const parts = location.pathname.split("/").filter(Boolean);
  const id = parts[0] === "projects" ? projectRouteId(parts[1]) : new URLSearchParams(location.search).get("project");
  const project = getProjectById(id);
  return Boolean(project?.previewOnly || project?.profile?.inventoryWorkspace || (cmsProductEnabled(location.hostname) && isCmsProjectRoute(id)));
}

let legacyStartup;
function prepareLegacyWorkspace() {
  legacyStartup ??= initializeLegacyWorkspace();
  return legacyStartup;
}

async function initializeLegacyWorkspace() {
  if (canUseWorkspaceRecords(workspaceProjectId) && /^\/projects(?:\/|$)/.test(location.pathname)) {
    const profile = await readWorkspaceRecord("profile", { signal: AbortSignal.timeout(4000) }).catch(() => null);
    if (profile?.role === "sales" && !currentProjectSkipsLegacyStartup()) {
      location.replace(salesPath);
      return false;
    }
  }
  await bootstrapCloudProjectState();
  if (import.meta.env.VITE_PLOTFLOW_PRIVATE_PRODUCTION === "1"
    && /^\/projects(?:\/|$)/.test(location.pathname) && !currentProjectSkipsLegacyStartup()) {
    const redirect = workspaceSessionRedirect(window.__plotflowCloudStateStatus?.diagnostic, location);
    if (redirect) {
      location.replace(redirect);
      return false;
    }
  }
  return true;
}

async function startPlotFlow() {
  const salesOnly = canUseWorkspaceRecords(workspaceProjectId)
    && (location.pathname === salesPath || location.pathname === salesPath + "/");
  const skipLegacyStartup = salesOnly || currentProjectSkipsLegacyStartup();
  const root = createRoot(document.getElementById("root"));
  function showReconnect(event) {
    if (event.detail?.status !== "reconnecting") return;
    root.render(<div role="status" aria-live="polite" style={{display:"grid",placeContent:"center",minHeight:"100vh",fontFamily:"system-ui",color:"#485568",fontSize:14}}>
      {uiText("Đang kết nối lại…")}
    </div>);
  }
  window.addEventListener("plotflow-cloud-state-status", showReconnect);
  try {
    const legacyReady = skipLegacyStartup ? false : await prepareLegacyWorkspace();
    if (skipLegacyStartup || legacyReady) root.render(<RootExperience salesOnly={salesOnly} legacyReady={legacyReady} />);
    else root.render(null);
  } finally {
    window.removeEventListener("plotflow-cloud-state-status", showReconnect);
  }
}

void startPlotFlow();

