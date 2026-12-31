import { setWorkspaceSymbol } from "../design-system/workspaceDesign.js";
import { isCardInOverviewGroup } from "./overviewHandoverGroups.js";
import { FIT_FRAME_PATH } from "../components/viewportControlIcons.js";
import { getLanguage, localizeRuntime, subscribeLanguage, t as uiText } from "../i18n/language.js";
import { useEffect } from "react";
import "./OverviewControlRailRuntime.css";

// Presentation organizer only: controls may move, but functional runtimes keep behavior ownership.

const ACTION_TITLES = { undo: "Undo the last change", redo: "Redo the last undone change", fit: "Fit PDF to workspace", in: "Zoom in", out: "Zoom out", png: "Export high-resolution PNG", pdf: "Export PDF" };
const TOOL_TITLES = { select: "Select and move cards", hand: "Pan the PDF", zoom: "Drag to zoom (Z)", line: "Draw line", rect: "Draw rectangle", highlight: "Draw highlight area" };
const LAYOUT_TITLES = { same: "Match size to key object", left: "Align left", hcenter: "Align horizontal center", right: "Align right", top: "Align top", vcenter: "Align vertical center", bottom: "Align bottom", "space-v": "Distribute vertically" };
const HIGHLIGHT_OWNER_KEY = "plotflow-overview-highlight-owners-v1";

function readableLabel(element) {
  const action = String(element?.dataset?.action || "").trim().toLowerCase(); if (ACTION_TITLES[action]) return ACTION_TITLES[action];
  const tool = String(element?.dataset?.tool || "").trim().toLowerCase(); if (TOOL_TITLES[tool]) return TOOL_TITLES[tool];
  const layout = String(element?.dataset?.layout || "").trim().toLowerCase(); if (LAYOUT_TITLES[layout]) return LAYOUT_TITLES[layout];
  const aria = element?.getAttribute?.("aria-label")?.trim(); if (aria) return aria;
  const text = element?.textContent?.replace(/\s+/g, " ")?.trim(); return text && text.length <= 48 ? text : "";
}
function ensureGroup(parent, key, label) {
  let group = parent.querySelector(`:scope > [data-overview-function-group="${key}"]`);
  if (group) return group;
  group = document.createElement("section"); group.className = `pf-overview-function-group pf-overview-function-${key}`; group.dataset.overviewFunctionGroup = key;
  const heading = document.createElement("span"); heading.className = "pf-overview-function-label"; heading.textContent = uiText(label); heading.dataset.uiText = label;
  const content = document.createElement("div"); content.className = "pf-overview-function-content"; group.append(heading, content); parent.appendChild(group); return group;
}
function groupContent(group) { return group?.querySelector(":scope > .pf-overview-function-content") || group; }
function moveTo(node, destination) { if (node && destination && node.parentElement !== destination) destination.appendChild(node); }
function ensureDisclosure(content, key, label) {
  if (!content) return null;
  let disclosure = content.querySelector(`:scope > [data-overview-disclosure="${key}"]`);
  if (disclosure) return disclosure.querySelector(":scope > .pf-overview-disclosure-content");
  disclosure = document.createElement("details"); disclosure.className = `pf-overview-disclosure pf-overview-disclosure-${key}`; disclosure.dataset.overviewDisclosure = key;
  disclosure.innerHTML = `<summary><span data-ui-text="${label}"></span><span aria-hidden="true">⌄</span></summary><div class="pf-overview-disclosure-content"></div>`; content.appendChild(disclosure);
  return disclosure.querySelector(":scope > .pf-overview-disclosure-content");
}
function ensureToolbarSection(toolbar, key, label) {
  let section = toolbar.querySelector(`:scope > [data-overview-toolbar-section="${key}"]`);
  if (section) return section.querySelector(":scope > .pf-overview-toolbar-section-content");
  section = document.createElement("section"); section.className = `pf-overview-toolbar-section pf-overview-toolbar-section-${key}`; section.dataset.overviewToolbarSection = key;
  const heading = document.createElement("span"); heading.className = "pf-overview-toolbar-section-label"; heading.textContent = uiText(label); heading.dataset.uiText = label;
  const content = document.createElement("div"); content.className = "pf-overview-toolbar-section-content"; section.append(heading, content); toolbar.appendChild(section); return content;
}
function organizeCanvasToolbar(toolbar) {
  if (!toolbar) return;
  const toolsContent = ensureToolbarSection(toolbar, "tools", "Common");
  const arrangeContent = ensureToolbarSection(toolbar, "arrange", "Arrange");
  const viewContent = ensureToolbarSection(toolbar, "view", "Canvas");
  moveTo(toolbar.querySelector(":scope > .pf-editor-tools"), toolsContent);
  let arrangeDisclosure = arrangeContent.querySelector(":scope > .pf-overview-arrange-disclosure");
  if (!arrangeDisclosure) { arrangeDisclosure = document.createElement("details"); arrangeDisclosure.className = "pf-overview-arrange-disclosure"; arrangeDisclosure.innerHTML = '<summary><span data-ui-text="Align &amp; distribute"></span><span aria-hidden="true">⌄</span></summary><div></div>'; arrangeContent.appendChild(arrangeDisclosure); }
  moveTo(toolbar.querySelector(":scope > .pf-editor-layout-tools"), arrangeDisclosure.querySelector(":scope > div"));
  moveTo(toolbar.querySelector(":scope > .pf-editor-view-tools"), viewContent);
}
function ensureAutoArrangeProxy(destination) {
  if (!destination) return null;
  let button = document.querySelector("[data-auto-arrange-proxy]");
  if (!button) {
    button = document.createElement("button"); button.type = "button"; button.className = "pf-auto-arrange-proxy"; button.dataset.autoArrangeProxy = "1";
    button.innerHTML = '<span aria-hidden="true">✦</span><b data-ui-text="Auto Arrange"></b>'; button.dataset.uiTitle = "Preview and arrange visible cards by their lot positions";
    button.addEventListener("click", () => window.dispatchEvent(new CustomEvent("pf-overview-arrange-preview-request")));
  }
  moveTo(button, destination);
  return button;
}
export default function OverviewControlRailRuntime() {
  useEffect(() => {
    let frame = 0; let startupFrame = 0; let rail = null; let stage = null;
    let selectedConnectorCode = "";

    function setInspectorObject(next) {
      if (!rail) return;
      const value = ["canvas", "card", "connector", "highlight"].includes(next) ? next : "canvas";
      if (rail.dataset.lastInspectorObject === value) return;
      rail.dataset.inspectorObject = value;
      rail.querySelectorAll("details[open]").forEach((details) => {
        if (value === "card" && details.closest(".pf-overview-function-object")) return;
        if (value === "connector" && details.closest(".pf-overview-function-connector")) return;
        if (value === "highlight" && details.closest(".pf-overview-function-highlight")) return;
        details.removeAttribute("open");
      });
      const changed = rail.dataset.lastInspectorObject !== value;
      if (changed && value === "connector") rail.querySelector('.pf-overview-function-connector [data-overview-disclosure="connector"]')?.setAttribute("open", "");
      if (changed && value === "highlight") rail.querySelector(".pf-overview-function-highlight .pf-pen-style-menu")?.setAttribute("open", "");
      rail.dataset.lastInspectorObject = value;
    }
    function currentCards() {
      if (!stage) return [];
      const group = String(stage.dataset.overviewGroup || "").trim();
      return Array.from(stage.querySelectorAll(".pf-live-sales-callout,.pf-sales-callout")).filter((card) => isCardInOverviewGroup(card, group));
    }
    function ensureConnectorDraftControls(content) {
      if (!content) return;
      let controls = content.querySelector(":scope > .pf-connector-route-actions");
      if (!controls) {
        controls = document.createElement("div");
        controls.className = "pf-connector-route-actions";
        controls.innerHTML = `<strong></strong><div>
          <button type="button" data-route="straight" data-ui-text="Straight line"></button>
          <button type="button" data-route="elbow" data-ui-text="Try another elbow"></button>
          <button type="button" data-route="auto" data-ui-text="Automatic route"></button>
        </div><small role="status"></small>`;
        controls.addEventListener("click", (event) => {
          const mode = event.target.closest("button[data-route]")?.dataset.route;
          if (!mode || !selectedConnectorCode) return;
          window.dispatchEvent(new CustomEvent("pf-overview-connector-route-choice", {
            detail: {
              code: selectedConnectorCode,
              mode,
              status: (success) => {
                const message = controls.querySelector("[role=status]");
                message.dataset.uiText = success ? "Route updated"
                  : mode === "straight" ? "A straight wire needs a clear horizontal or vertical path"
                    : "No collision-free route for this option";
                localizeRuntime(controls);
              },
            },
          }));
        });
        content.prepend(controls);
      }
      controls.hidden = !selectedConnectorCode;
      const label = controls.querySelector("strong");
      if (label.textContent !== selectedConnectorCode) {
        label.textContent = selectedConnectorCode;
        const message = controls.querySelector("[role=status]");
        delete message.dataset.uiText;
        message.textContent = "";
      }
    }
    function syncCardSelectionSummary(content) {
      if (!content) return;
      const selectedCards = currentCards().filter((card) => card.classList.contains("pf-card-selected"));
      const count = selectedCards.length;
      if (rail) {
        rail.dataset.cardSelectionCount = String(count);
        rail.dataset.cardSelectionMode = count >= 2 ? "multi" : count === 1 ? "single" : "none";
      }
      let summary = content.querySelector(":scope > .pf-card-selection-summary"); if (!summary) { summary = document.createElement("div"); summary.className = "pf-card-selection-summary"; content.prepend(summary); }
      summary.dataset.multi = count >= 2 ? "1" : "0";
      const selectionLabel = count >= 2 ? uiText("{{1}} cards selected", count) : count === 1 ? uiText("1 card selected") : uiText("Card");
      if (summary.textContent !== selectionLabel) summary.textContent = selectionLabel;
      const soldMode = stage?.dataset?.overviewSoldMode === "true";
      let soldBtn = content.querySelector(":scope > .pf-vip-sold-toggle");
      if (soldMode) {
        if (!soldBtn) {
          soldBtn = document.createElement("button");
          soldBtn.type = "button";
          soldBtn.className = "pf-vip-sold-toggle";
          soldBtn.addEventListener("click", () => {
            const codes = currentCards()
              .filter((card) => card.classList.contains("pf-card-selected"))
              .map((card) => card.dataset.unitCode || "")
              .filter(Boolean);
            if (!codes.length) return;
            window.dispatchEvent(new CustomEvent("pf-overview-toggle-sold", { detail: { codes } }));
          });
          summary.insertAdjacentElement("afterend", soldBtn);
        }
        const allSold = count > 0 && selectedCards.every((card) => card.dataset.sold === "1");
        soldBtn.disabled = count === 0;
        soldBtn.dataset.soldActive = allSold ? "1" : "0";
        soldBtn.textContent = count === 0
          ? "Chọn thẻ để bật Đã bán (VIP)"
          : allSold
            ? `Bỏ trạng thái ĐÃ BÁN (${count})`
            : `Đánh dấu ĐÃ BÁN (${count})`;
      } else {
        soldBtn?.remove();
      }
      const precision = content.querySelector(":scope > .pf-precision-arrange");
      if (precision) { precision.dataset.multiSelection = count >= 2 ? "1" : "0"; if (count >= 2) { precision.open = true; precision.dataset.autoOpened = "1"; } else if (precision.dataset.autoOpened === "1") { precision.open = false; delete precision.dataset.autoOpened; } }
    }
    function syncObjectAudit() {
      if (!stage) return; const panel = document.querySelector(".pf-overview-layer-panel"); if (!panel) return;
      const cardList = currentCards(); const validCodes = new Set(cardList.map((card) => card.dataset.unitCode || card.querySelector(".pf-sell-card-code")?.textContent?.trim() || "").filter(Boolean));
      const lines = Array.from(stage.querySelectorAll(".pf-live-callout-lines line,.pf-callout-lines line")).filter((line) => validCodes.has(line.dataset.unitCode || ""));
      let owners = {}; try { owners = JSON.parse(localStorage.getItem(HIGHLIGHT_OWNER_KEY) || "{}") || {}; } catch { owners = {}; }
      const shapes = Array.from(stage.querySelectorAll(".pf-pen-shape,[data-pen-shape-id]")).filter((shape) => validCodes.has(owners[shape.dataset.penShapeId || ""] || ""));
      const head = panel.querySelector(".pf-layer-panel-head"); const title = head?.querySelector("strong"); if (title && title.textContent !== uiText("Object audit")) title.textContent = uiText("Object audit");
      let audit = panel.querySelector(":scope > .pf-object-audit-counts"); if (!audit) { audit = document.createElement("div"); audit.className = "pf-object-audit-counts"; head?.insertAdjacentElement("afterend", audit); }
      const chip = (label, value, mismatch) => `<span class="pf-object-audit-chip${mismatch ? " is-mismatch" : ""}"><b>${uiText(label)}</b><strong>${value}</strong>${mismatch ? `<i title="${uiText("Count differs from cards")}">!</i>` : ""}</span>`;
      const totals = `${getLanguage()}:${cardList.length}:${lines.length}:${shapes.length}`;
      if (audit.dataset.totals === totals) return;
      audit.dataset.totals = totals;
      audit.innerHTML = chip("Cards", cardList.length, false) + chip("Connectors", lines.length, lines.length !== cardList.length) + chip("Highlights", shapes.length, shapes.length !== cardList.length);
    }
    function organizeHeaderControls(header, toolbar, guideControl) {
      if (!header || !toolbar) return;
      let bar = header.querySelector(":scope > .pf-overview-header-commandbar"); if (!bar) { bar = document.createElement("div"); bar.className = "pf-overview-header-commandbar"; header.appendChild(bar); }
      let guides = header.querySelector(":scope > .pf-overview-header-guides") || bar.querySelector(":scope > .pf-overview-header-guides");
      if (!guides) {
        guides = document.createElement("details");
        guides.className = "pf-overview-header-guides";
        guides.innerHTML = '<summary><b></b><span aria-hidden="true">⌄</span></summary><div></div>';
        guides.addEventListener("toggle", () => {
          if (guides.open) guides.style.setProperty("--pf-guide-menu-top", `${Math.ceil(guides.getBoundingClientRect().bottom + 7)}px`);
        });
      }
      const guideLabel = guides.querySelector("summary b");
      if (guideLabel.textContent !== uiText("Guides")) guideLabel.textContent = uiText("Guides");
      if (guides.open) guides.style.setProperty("--pf-guide-menu-top", `${Math.ceil(guides.getBoundingClientRect().bottom + 7)}px`);
      moveTo(guideControl, guides.querySelector(":scope > div"));
      for (const [selector, label] of [["toggle", "Guides"], ["snap", "Snap"], ["reset", "Reset"]]) {
        const button = guideControl?.querySelector(`[data-guide-${selector}]`);
        if (button && button.textContent !== uiText(label)) button.textContent = uiText(label);
      }
      let view = bar.querySelector(":scope > .pf-overview-header-view");
      if (!view) { view = document.createElement("div"); view.className = "pf-overview-header-view"; view.innerHTML = '<button type="button" data-header-view="fit"><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path/></svg></button><button type="button" data-header-view="out">−</button><output>100%</output><button type="button" data-header-view="in">+</button>'; view.addEventListener("click", (event) => { const action = event.target.closest?.("[data-header-view]")?.dataset?.headerView; if (action) toolbar.querySelector(`[data-action="${action}"]`)?.click(); }); }
      const designSystem = document.body.classList.contains("pf-workspace-design");
      if (designSystem) {
        view.classList.add("pf-glass-control");
        for (const [action, icon] of [["fit", "fit"], ["out", "zoomOut"], ["in", "zoomIn"]]) {
          setWorkspaceSymbol(view.querySelector(`[data-header-view="${action}"]`), icon);
        }
        toolbar.querySelector(".pf-stroke-control")?.classList.add("pf-animated-select");
      } else {
        view.querySelector("svg path").setAttribute("d", FIT_FRAME_PATH);
      }
      for (const [action, label] of [["fit", "Fit"], ["out", "Zoom out"], ["in", "Zoom in"]]) {
        const button = view.querySelector(`[data-header-view="${action}"]`);
        button.title = uiText(label);
        button.setAttribute("aria-label", uiText(label));
      }
      const sourceOutput = toolbar.querySelector(".pf-editor-view-tools output"); const output = view.querySelector("output"); if (sourceOutput && output) output.textContent = sourceOutput.textContent || "100%";
      const tools = toolbar.querySelector(".pf-editor-tools") || header.querySelector(".pf-editor-tools");
      if (designSystem) {
        for (const [selector, icon] of [
          ['[data-tool="select"]', "select"], ['[data-tool="hand"]', "move"], ['[data-tool="zoom"]', "zoomIn"],
          ['[data-action="undo"]', "undo"], ['[data-action="redo"]', "redo"],
        ]) setWorkspaceSymbol(tools?.querySelector(selector), icon);
      }
      const arrange = ensureAutoArrangeProxy(bar);
      const exportMenu = document.querySelector(".pf-export-menu");
      [tools, arrange, guides, view, exportMenu].forEach((node) => moveTo(node, bar));
      localizeRuntime(bar);
      localizeRuntime(toolbar);
      if (rail) localizeRuntime(rail);
      const highlightButton = tools?.querySelector(".pf-pen-tool-button");
      if (highlightButton && highlightButton.dataset.inspectorBound !== "1") {
        highlightButton.dataset.inspectorBound = "1";
        highlightButton.addEventListener("click", () => requestAnimationFrame(() => {
          const hasSelectedHighlight = Boolean(stage?.querySelector(".pf-pen-shape.is-selected"));
          setInspectorObject(highlightButton.classList.contains("active") || hasSelectedHighlight ? "highlight" : "canvas");
          scheduleSync();
        }));
      }
    }
    function applyControlHints() {
      document.querySelectorAll(".pf-overview-control-rail button,.pf-overview-control-rail input,.pf-overview-control-rail select,.pf-overview-control-rail summary,.pf-overview-header-actions button").forEach((control) => { const label = uiText(readableLabel(control)); if (!label) return; if (!control.getAttribute("title") || /^[LCRTMBS]$/.test(control.getAttribute("title") || "")) control.setAttribute("title", label); if (!control.getAttribute("aria-label") && (control.dataset.tool || control.dataset.layout || !control.textContent?.trim())) control.setAttribute("aria-label", label); });
    }
    function distanceToSegment(px, py, x1, y1, x2, y2) { const dx = x2 - x1; const dy = y2 - y1; if (!dx && !dy) return Math.hypot(px - x1, py - y1); const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy))); return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)); }
    function screenConnectorPoints(line) {
      const matrix = line.getScreenCTM();
      if (!matrix || getComputedStyle(line).visibility !== "visible") return [];
      const points = line.tagName === "polyline"
        ? Array.from(line.points)
        : [{ x: line.x1.baseVal.value, y: line.y1.baseVal.value }, { x: line.x2.baseVal.value, y: line.y2.baseVal.value }];
      return points.map(({ x, y }) => new DOMPoint(x, y).matrixTransform(matrix));
    }
    function selectConnector(line) {
      if (!stage || !line?.dataset.unitCode) return false;
      stage.querySelectorAll("[data-pf-connector-selected]").forEach((node) => delete node.dataset.pfConnectorSelected);
      selectedConnectorCode = line.dataset.unitCode;
      line.dataset.pfConnectorSelected = "1";
      setInspectorObject("connector");
      scheduleSync();
      return true;
    }
    function clearConnectorSelection() {
      selectedConnectorCode = "";
      setInspectorObject("canvas");
      scheduleSync();
    }
    function nearestConnector(clientX, clientY, tolerance = 12) {
      if (!stage) return null;
      const valid = new Set(currentCards().map(card => card.dataset.unitCode).filter(Boolean));
      let best = null, bestDistance = tolerance;
      stage.querySelectorAll(".pf-callout-lines :is(line,polyline)").forEach(line => {
        if (line.dataset.unitCode && !valid.has(line.dataset.unitCode)) return;
        const points = screenConnectorPoints(line);
        for (let i = 1; i < points.length; i++) {
          const distance = distanceToSegment(clientX, clientY, points[i - 1].x, points[i - 1].y, points[i].x, points[i].y);
          if (distance <= bestDistance) { best = line; bestDistance = distance; }
        }
      });
      return best;
    }
    function onStageClick(event) {
      if (!stage || !rail) return; const card = event.target.closest?.(".pf-live-sales-callout,.pf-sales-callout"); if (card) { setInspectorObject("card"); requestAnimationFrame(scheduleSync); return; }
      const line = event.target.closest?.(".pf-callout-lines :is(line,polyline)"); if (line && selectConnector(line)) return;
      const highlight = event.target.closest?.(".pf-pen-shape,[data-pen-shape-id]"); if (highlight) { setInspectorObject("highlight"); return; }
      if (!event.target.closest?.(".pf-overview-control-rail,.pf-overview-header-actions")) { const nearby = nearestConnector(event.clientX, event.clientY); if (nearby && selectConnector(nearby)) return; setInspectorObject("canvas"); }
    }
    function groupControls() {
      rail = document.querySelector(".pf-overview-control-rail"); const nextStage = document.querySelector(".pf-masterplan-stage.has-real-pdf.has-callouts"); if (!rail || !nextStage) return false;
      if (stage !== nextStage) { stage?.removeEventListener("click", onStageClick); stage = nextStage; stage.addEventListener("click", onStageClick); }
      if (!rail.dataset.inspectorObject) rail.dataset.inspectorObject = "canvas"; rail.dataset.overviewUiOwner = "control-rail-runtime"; rail.classList.remove("is-fixed-toolbar"); document.querySelectorAll(".pf-overview-control-rail-spacer").forEach((node) => node.remove());
      const primary = rail.querySelector("[data-overview-primary-tools]"); const canvas = rail.querySelector("[data-overview-canvas-tools]"); if (!primary || !canvas) return false;
      const cardContent = groupContent(ensureGroup(primary, "object", "Card"));
      const connectorContent = groupContent(ensureGroup(primary, "connector", "Connector"));
      const highlightContent = groupContent(ensureGroup(primary, "highlight", "Highlight"));
      const unitContent = groupContent(ensureGroup(primary, "unit", "Unit"));
      const viewContent = groupContent(ensureGroup(canvas, "view", "Shared"));
      moveTo(document.querySelector(".pf-card-quick-scale"), cardContent); moveTo(document.querySelector(".pf-precision-arrange"), cardContent); moveTo(document.querySelector(".pf-overview-v2-controls"), cardContent);
      moveTo(document.querySelector(".pf-connector-control"), connectorContent); ensureConnectorDraftControls(connectorContent);
      moveTo(document.querySelector(".pf-pen-style-menu"), highlightContent);
      moveTo(document.querySelector(".pf-unit-navigator"), unitContent);
      const toolbar = document.querySelector(".pf-overview-zoom-toolbar"); organizeCanvasToolbar(toolbar); moveTo(toolbar, viewContent); organizeCanvasToolbar(toolbar);
      organizeHeaderControls(document.querySelector(".pf-overview-header-actions"), toolbar, document.querySelector(".pf-overview-guide-control"));
      syncCardSelectionSummary(cardContent); syncObjectAudit(); ensureConnectorDraftControls(connectorContent);
      // Organizer sync must not reopen a contextual disclosure after outside click or Escape.
      rail.querySelectorAll(".pf-overview-function-group").forEach((group) => { group.hidden = !groupContent(group)?.children.length; }); applyControlHints(); return true;
    }
    function scheduleSync() { cancelAnimationFrame(frame); frame = requestAnimationFrame(groupControls); }
    function scheduleInitialSync(attempt = 0) {
      cancelAnimationFrame(startupFrame);
      startupFrame = requestAnimationFrame(() => {
        if (groupControls() || attempt >= 11) return;
        scheduleInitialSync(attempt + 1);
      });
    }
    function onCardSelection(event) {
      if (event.detail?.codes?.length) {
        selectedConnectorCode = "";
        stage?.querySelectorAll("[data-pf-connector-selected]").forEach((node) => delete node.dataset.pfConnectorSelected);
        setInspectorObject("card");
      }
      scheduleSync();
    }
    function onHighlightsChanged(event) {
      if (event.detail?.automatic) { scheduleSync(); return; }
      if (event.detail?.selectedId || document.querySelector(".pf-pen-tool-button.active")) setInspectorObject("highlight");
      else if (rail?.dataset.inspectorObject === "highlight") setInspectorObject("canvas");
      scheduleSync();
    }
    function onConnectorEndpointSelected() { /* endpoint selection does not rebuild the rail */ }
    function onCameraChanged(event) {
      const output = document.querySelector(".pf-overview-header-view output");
      const scale = event.detail?.scale;
      if (!output || !Number.isFinite(scale)) return;
      const value = `${Math.round(scale * 100)}%`;
      if (output.textContent !== value) output.textContent = value;
    }
    function onProductViewChanged() { scheduleInitialSync(); }
    window.addEventListener("pf-overview-camera", onCameraChanged);
    window.addEventListener("plotflow-product-view-changed", onProductViewChanged);
    window.addEventListener("pf-overview-group-changed", clearConnectorSelection);
    window.addEventListener("pf-overview-selection-cleared", clearConnectorSelection);
    window.addEventListener("pf-overview-card-selection-changed", onCardSelection);
    window.addEventListener("pf-overview-live-units-ready", scheduleSync);
    window.addEventListener("pf-overview-highlights-changed", onHighlightsChanged);
    window.addEventListener("pf-overview-select-highlight", onHighlightsChanged);
    window.addEventListener("pf-overview-select-connector-end", onConnectorEndpointSelected);
    const unsubscribeLanguage = subscribeLanguage(scheduleSync);
    scheduleInitialSync();
    return () => {
      unsubscribeLanguage();
      cancelAnimationFrame(frame); cancelAnimationFrame(startupFrame); stage?.removeEventListener("click", onStageClick);
      window.removeEventListener("pf-overview-camera", onCameraChanged);
      window.removeEventListener("plotflow-product-view-changed", onProductViewChanged);
      window.removeEventListener("pf-overview-group-changed", clearConnectorSelection);
      window.removeEventListener("pf-overview-selection-cleared", clearConnectorSelection);
      window.removeEventListener("pf-overview-card-selection-changed", onCardSelection);
      window.removeEventListener("pf-overview-live-units-ready", scheduleSync);
      window.removeEventListener("pf-overview-highlights-changed", onHighlightsChanged);
      window.removeEventListener("pf-overview-select-highlight", onHighlightsChanged);
      window.removeEventListener("pf-overview-select-connector-end", onConnectorEndpointSelected);
    };
  }, []);
  return null;
}
