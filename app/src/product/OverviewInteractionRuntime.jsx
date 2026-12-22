import { normalizeUnitCode } from "../floorplan/unitCodeCompat.js";
import { isCardInOverviewGroup } from "./overviewHandoverGroups.js";
import { subscribeLanguage, t as uiText } from "../i18n/language.js";
import { useEffect } from "react";
import { useProjectContext } from "../project/ProjectContext.jsx";
import "./OverviewInteractionRuntime.css";

const HIDDEN_KEY = "plotflow-overview-hidden-layers-v1";
const HIGHLIGHT_OWNER_KEY = "plotflow-overview-highlight-owners-v1";
const BADGE_KEY = "plotflow-overview-unit-badges-v1";

function readJson(key, fallback = {}) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value && typeof value === "object" ? value : fallback;
  } catch { return fallback; }
}

function saveJson(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function codeFor(card) { return card?.dataset?.unitCode || card?.querySelector(".pf-sell-card-code")?.textContent?.trim() || ""; }
function clamp(value, min, max) { return Math.max(min, Math.min(max, Number(value) || 0)); }

export default function OverviewInteractionRuntime() {
  const { storage } = useProjectContext();
  useEffect(() => {
    let disposed = false;
    let frame = 0;
    let attempts = 0;
    let panel = null;
    let stage = null;
    let openUnit = "";
    let selectedUnitCode = "";
    const hidden = readJson(HIDDEN_KEY, {});
    const highlightOwners = storage.readJson("overview-highlight-owners", { legacyKey: HIGHLIGHT_OWNER_KEY, fallback: {} }) || {};
    let badges = readJson(BADGE_KEY, {});
    const sourceFeedback = new Map();
    const sourceLabels = {auto:"Auto", manual:"Manual highlight source", missing:"Needs highlight", pending:"Detecting shape…", waiting:"Awaiting Auto Shape"};
    const sourceTitles = {auto:"Automatically detected lot boundary · click to edit", manual:"Manual lot boundary · Auto will not overwrite it", missing:"Auto could not find a reliable boundary · click to draw manually", pending:"Automatically detecting the lot boundary", waiting:"Waiting for automatic lot detection"};

    const cards = () => {
      if (!stage) return [];
      const group = String(stage.dataset.overviewGroup || "").trim();
      return Array.from(stage.querySelectorAll(".pf-live-sales-callout")).filter((card) => isCardInOverviewGroup(card, group));
    };
    const codes = () => Array.from(new Set(cards().map(codeFor).filter(Boolean)));
    const currentLines = () => {
      if (!stage) return [];
      const validCodes = new Set(codes());
      return Array.from(stage.querySelectorAll(".pf-live-callout-lines line")).filter((line) => validCodes.has(line.dataset.unitCode || ""));
    };
    const currentShapes = () => {
      if (!stage) return [];
      const validCodes = new Set(codes());
      return Array.from(stage.querySelectorAll(".pf-pen-shape")).filter((shape) => validCodes.has(highlightOwners[shape.dataset.penShapeId || ""] || ""));
    };

    function unitNodes(code) {
      if (!stage) return {};
      const cardList = cards();
      const anchors = Array.from(stage.querySelectorAll(".pf-live-map-anchor"));
      const lines = currentLines();
      return {
        card: cardList.find((node) => codeFor(node) === code) || null,
        connector: lines.find((node) => node.dataset.unitCode === code) || null,
        anchor: anchors.find((node) => (node.dataset.unitCode || node.textContent?.trim()) === code) || null,
      };
    }

    function shapeCenter(shape) {
      try {
        const box = shape.getBBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width, height: box.height };
      } catch {
        const points = String(shape.getAttribute("points") || "").split(/\s+/).map((pair) => pair.split(",").map(Number)).filter((pair) => pair.length === 2 && pair.every(Number.isFinite));
        if (!points.length) return null;
        const xs = points.map((point) => point[0]); const ys = points.map((point) => point[1]);
        const minX = Math.min(...xs); const maxX = Math.max(...xs); const minY = Math.min(...ys); const maxY = Math.max(...ys);
        return { x: (minX + maxX) / 2, y: (minY + maxY) / 2, width: maxX - minX, height: maxY - minY };
      }
    }

    function associateUnownedHighlights(selectedId = "") {
      if (!stage) return;
      const validCodes = new Set(codes());
      const anchors = Array.from(stage.querySelectorAll(".pf-live-map-anchor"));
      const activeCode = stage.dataset.pfActiveAnchor || selectedUnitCode;
      let changed = false;
      stage.querySelectorAll(".pf-pen-shape").forEach((shape) => {
        const id = String(shape.dataset.penShapeId || "");
        if (id && validCodes.has(shape.dataset.unitCode) && highlightOwners[id] !== shape.dataset.unitCode) {
          highlightOwners[id] = shape.dataset.unitCode;
          changed = true;
        }
        if (!id || (highlightOwners[id] && validCodes.has(highlightOwners[id]))) return;
        if (highlightOwners[id] && !validCodes.has(highlightOwners[id])) return;
        if (id === String(selectedId) && activeCode && validCodes.has(activeCode)) {
          highlightOwners[id] = activeCode; changed = true; return;
        }
        const center = shapeCenter(shape);
        if (!center || !anchors.length) return;
        let nearest = null; let nearestDistance = Number.POSITIVE_INFINITY;
        anchors.forEach((anchor) => {
          const code = anchor.dataset.unitCode || anchor.textContent?.trim() || "";
          if (!validCodes.has(code)) return;
          const x = Number.parseFloat(anchor.style.left || "50"); const y = Number.parseFloat(anchor.style.top || "50");
          const distance = Math.hypot(center.x - x, center.y - y);
          if (distance < nearestDistance) { nearestDistance = distance; nearest = code; }
        });
        if (nearest && nearestDistance <= 28) { highlightOwners[id] = nearest; changed = true; }
      });
      if (changed) storage.writeJson("overview-highlight-owners", highlightOwners);
    }

    function syncLinkedUnitSelection() {
      if (!stage) return;
      const code = selectedUnitCode;
      stage.querySelectorAll(".pf-pen-shape").forEach((shape) => {
        const id = shape.dataset.penShapeId || "";
        shape.classList.toggle("pf-linked-active", Boolean(code) && highlightOwners[id] === code);
      });
      panel?.querySelectorAll(".pf-layer-unit[data-unit-code]").forEach((group) => {
        group.classList.toggle("is-selected", Boolean(code) && group.dataset.unitCode === code);
      });
    }

    function applyHidden() {
      if (!stage) return;
      Object.entries(hidden).forEach(([code, types]) => {
        const nodes = unitNodes(code);
        ["card", "connector", "anchor"].forEach((type) => {
          if (nodes[type]) nodes[type].style.display = types?.[type] ? "none" : "";
        });
      });
    }

    function pointForNode(code, type) {
      if (!stage) return null;
      const nodes = unitNodes(code);
      if (type === "connector" && nodes.connector) {
        const x1 = Number(nodes.connector.getAttribute("x1")); const y1 = Number(nodes.connector.getAttribute("y1"));
        const x2 = Number(nodes.connector.getAttribute("x2")); const y2 = Number(nodes.connector.getAttribute("y2"));
        return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
      }
      if (type === "connector-start" && nodes.connector) return { x: Number(nodes.connector.getAttribute("x1")), y: Number(nodes.connector.getAttribute("y1")) };
      if (type === "connector-end" && nodes.connector) return { x: Number(nodes.connector.getAttribute("x2")), y: Number(nodes.connector.getAttribute("y2")) };
      if (type === "card" && nodes.card) {
        const w = stage.clientWidth || 1; const h = stage.clientHeight || 1;
        return { x: ((nodes.card.offsetLeft + nodes.card.offsetWidth / 2) / w) * 100, y: ((nodes.card.offsetTop + nodes.card.offsetHeight / 2) / h) * 100 };
      }
      if (nodes.anchor) return { x: Number.parseFloat(nodes.anchor.style.left || "50"), y: Number.parseFloat(nodes.anchor.style.top || "50") };
      return null;
    }

    function zoomToUnit(code, type = "anchor") {
      const point = pointForNode(code, type);
      if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
      window.dispatchEvent(new CustomEvent("pf-overview-focus-request", { detail: { code, x: point.x, y: point.y, scale: 58 } }));
      if (type === "connector-end") window.dispatchEvent(new CustomEvent("pf-overview-select-connector-end", { detail: { code } }));
    }

    function zoomToHighlight(id) {
      const shape = stage?.querySelector(`[data-pen-shape-id="${CSS.escape(String(id))}"]`);
      const center = shape ? shapeCenter(shape) : null;
      if (!center) return;
      const scale = clamp(70 / Math.max(2, center.width, center.height), 12, 58);
      window.dispatchEvent(new CustomEvent("pf-overview-focus-request", { detail: { code: highlightOwners[id] || "", x: center.x, y: center.y, scale } }));
      window.dispatchEvent(new CustomEvent("pf-overview-select-highlight", { detail: { id } }));
    }

    function inspectUnit(code, type) {
      const nodes = unitNodes(code);
      const node = type.startsWith("connector-") ? nodes.connector : nodes[type] || nodes.card || nodes.anchor;
      if (!node) return;
      stage.querySelectorAll(".pf-layer-inspect-active").forEach((item) => item.classList.remove("pf-layer-inspect-active"));
      node.classList.add("pf-layer-inspect-active");
      window.setTimeout(() => node.classList.remove("pf-layer-inspect-active"), 1200);
    }

    function setLayerVisible(code, type, visible) {
      hidden[code] ||= {};
      hidden[code][type] = !visible;
      saveJson(HIDDEN_KEY, hidden);
      applyHidden();
      renderPanel();
    }

    function onShowCard(event) {
      const code = event.detail?.code;
      if (!codes().includes(code)) return;
      setLayerVisible(code, "card", true);
      window.dispatchEvent(new Event("pf-overview-connector-geometry-request"));
    }

    function row(label, type, visible = true) {
      return `<div class="pf-layer-row" data-layer-row="${type}"><button type="button" class="pf-layer-eye ${visible ? "is-visible" : ""}" data-layer-eye="${type}" title="${uiText(visible ? "Hide {{1}}" : "Show {{1}}", uiText(label))}">${visible ? "◉" : "○"}</button><button type="button" class="pf-layer-name" data-layer-focus="${type}" title="${uiText("Double-click to zoom")}">${uiText(label)}</button><button type="button" class="pf-layer-remove" data-layer-remove="${type}" title="${uiText("Hide {{1}}", uiText(label))}">×</button></div>`;
    }

    function connectorBlock(visible = true) {
      return `<div class="pf-layer-connector-block">${row("Connector", "connector", visible)}<div class="pf-layer-subrows"><button type="button" data-layer-focus="connector-start" title="${uiText("Double-click to zoom connector start")}"><i></i><span>${uiText("Start \u00b7 card edge")}</span></button><button type="button" data-layer-focus="connector-end" title="${uiText("Double-click to zoom connector end")}"><i></i><span>${uiText("End \u00b7 lot point")}</span></button></div></div>`;
    }

    function applyOpenState() {
      if (!panel) return;
      panel.querySelectorAll(".pf-layer-unit[data-unit-code]").forEach((group) => {
        const open = group.dataset.unitCode === openUnit;
        group.classList.toggle("is-open", open);
        group.querySelector("[data-layer-toggle]")?.setAttribute("aria-expanded", String(open));
        const body = group.querySelector(".pf-layer-unit-body");
        if (body) body.hidden = !open;
      });
    }

    function renderPanel() {
      if (!panel || !stage) return;
      associateUnownedHighlights();
      const unitCodes = codes();
      const validCodes = new Set(unitCodes);
      const shapes = currentShapes();
      let sources = {};
      try { sources=JSON.parse(stage.dataset.pfLotSources || "{}"); } catch { /* ignore malformed status */ }
      const lines = currentLines();
      const orphanLines = lines.filter((line, index) => {
        const code = line.dataset.unitCode || "";
        return code && validCodes.has(code) && lines.findIndex((item) => item.dataset.unitCode === code) !== index;
      });
      const orphanShapes = [];
      badges = readJson(BADGE_KEY, {});
      if (openUnit && !validCodes.has(openUnit)) openUnit = "";

      panel.innerHTML = `<div class="pf-layer-panel-head"><div><span>${uiText("AUDIT")}</span><strong>${uiText("Object audit")}</strong></div><div class="pf-layer-panel-head-actions"><small>${uiText("{{1}} units", unitCodes.length)}</small><button type="button" data-layer-action="edit-label">${uiText("Map label")}</button></div></div><div class="pf-layer-panel-list"></div>`;
      const list = panel.querySelector(".pf-layer-panel-list");

      unitCodes.forEach((code) => {
        const nodes = unitNodes(code);
        const unitShapes = shapes.filter((shape) => highlightOwners[shape.dataset.penShapeId || ""] === code);
        const needsPlacement = nodes.anchor && nodes.anchor.dataset.located !== "1" && nodes.anchor.dataset.saved !== "1";
        const group = document.createElement("section");
        group.className = `pf-layer-unit${needsPlacement ? " is-unresolved" : ""}${selectedUnitCode === code ? " is-selected" : ""}`;
        group.dataset.unitCode = code;
        group.innerHTML = '<button type="button" class="pf-layer-unit-toggle" data-layer-toggle><span></span><small></small></button><div class="pf-layer-unit-body"></div>';
        const toggle = group.querySelector("[data-layer-toggle]");
        toggle.title = uiText("Click to expand · double-click to zoom {{1}}", code);
        toggle.querySelector("span").textContent = code;
        const source=sources[normalizeUnitCode(code)] || (unitShapes.length ?
          (unitShapes.some(shape=>shape.dataset.highlightSource!=="auto") ? "manual" : "auto") : "waiting");
        const sourceBadge=toggle.querySelector("small");
        sourceBadge.className="pf-lot-source-badge";
        sourceBadge.dataset.source=source;
        sourceBadge.textContent=(needsPlacement?"⚠ ":"")+uiText(sourceLabels[source] || sourceLabels.waiting);
        sourceBadge.title=(needsPlacement?uiText("Needs placement")+" · ":"")+uiText(sourceTitles[source] || sourceTitles.waiting);
        sourceBadge.setAttribute("aria-label",sourceBadge.title);
        const body = group.querySelector(".pf-layer-unit-body");
        if (source==="auto" || source==="missing" || source==="manual") {
          const actions=document.createElement("div");
          actions.className="pf-lot-source-actions";
          const retry=document.createElement("button");
          retry.type="button"; retry.dataset.lotSourceAction=source==="manual"?"reset":"retry";
          retry.textContent=uiText(source==="manual"?"Reset to Auto Shape":"Retry Auto Shape");
          actions.appendChild(retry);
          if (source==="missing") {
            const draw=document.createElement("button");
            draw.type="button"; draw.dataset.lotSourceAction="manual";
            draw.textContent=uiText("Draw manually"); actions.appendChild(draw);
          }
          body.appendChild(actions);
        }
        const feedback=document.createElement("div");
        feedback.className="pf-lot-source-feedback";
        feedback.setAttribute("role","status");
        feedback.textContent=uiText(sourceFeedback.get(code) || "");
        feedback.hidden=!feedback.textContent;
        body.appendChild(feedback);
        body.insertAdjacentHTML("beforeend", row("Info card", "card", !hidden[code]?.card));
        body.insertAdjacentHTML("beforeend", connectorBlock(!hidden[code]?.connector));
        unitShapes.forEach((shape, index) => {
          const id = shape.dataset.penShapeId || "";
          const item = document.createElement("div");
          item.className = "pf-layer-row pf-layer-highlight-row";
          item.innerHTML = '<span class="pf-layer-shape-dot"></span><button type="button" class="pf-layer-name" data-highlight-focus title="Double-click to zoom"></button><button type="button" class="pf-layer-link-highlight" data-highlight-link></button><button type="button" class="pf-layer-remove" data-highlight-remove title="Delete highlight">×</button>';
          const focus = item.querySelector("[data-highlight-focus]");
          focus.dataset.highlightFocus = id;
          focus.textContent = uiText("Highlight {{1}}", String(index + 1).padStart(2, "0"));
          const link = item.querySelector("[data-highlight-link]");
          link.dataset.highlightLink = id;
          link.disabled = nodes.anchor?.dataset.pfLinkedHighlight === id;
          link.textContent = uiText(link.disabled ? "Connector linked" : "Link connector to highlight");
          item.querySelector("[data-highlight-remove]").dataset.highlightRemove = id;
          body.appendChild(item);
        });
        body.insertAdjacentHTML("beforeend", `<label class="pf-layer-badge-row"><span>${uiText("Label")}</span><input type="text" data-unit-badge placeholder="${uiText("VOS / Về ở sớm")}"></label>`);
        const badge = body.querySelector("[data-unit-badge]");
        badge.dataset.unitBadge = code;
        badge.value = String(badges[code] || "");
        list.appendChild(group);
      });

      if (orphanLines.length || orphanShapes.length) {
        const exceptions = document.createElement("section");
        exceptions.className = "pf-layer-unit pf-layer-exceptions is-open";
        exceptions.innerHTML = `<div class="pf-layer-unit-toggle"><span>${uiText("Exceptions")}</span><small>${uiText("{{1}} objects", orphanLines.length + orphanShapes.length)}</small></div><div class="pf-layer-unit-body"></div>`;
        const body = exceptions.querySelector(".pf-layer-unit-body");
        orphanLines.forEach((line, index) => {
          const item = document.createElement("div"); item.className = "pf-layer-row";
          item.innerHTML = `<span class="pf-layer-warning">!</span><button type="button" class="pf-layer-name" data-exception-line="${index}"></button><button type="button" class="pf-layer-remove" data-exception-remove-line="${index}">×</button>`;
          item.querySelector("[data-exception-line]").textContent = uiText("Extra connector · {{1}}", line.dataset.unitCode);
          body.appendChild(item);
        });
        list.appendChild(exceptions);
      }
      applyOpenState();
      syncLinkedUnitSelection();
    }

    function installPanel() {
      const side = document.querySelector(".pf-overview-side");
      stage = document.querySelector(".pf-masterplan-stage.has-real-pdf.has-callouts");
      if (!side || !stage) return false;
      if (!selectedUnitCode) {
        const selectedCard = cards().find((card) => card.classList.contains("pf-card-key"))
          || cards().find((card) => card.classList.contains("pf-card-selected"));
        selectedUnitCode = codeFor(selectedCard);
      }
      if (!panel?.isConnected) { panel = document.createElement("section"); panel.className = "pf-overview-layer-panel pf-overview-context-card"; side.prepend(panel); }
      applyHidden(); renderPanel(); return true;
    }

    function scheduleInstall() {
      cancelAnimationFrame(frame); attempts = 0;
      const run = () => { if (disposed || installPanel()) return; attempts += 1; if (attempts < 12) frame = requestAnimationFrame(run); };
      frame = requestAnimationFrame(run);
    }

    function closeOtherDetails(current) {
      document.querySelectorAll(".pf-overview details[open]").forEach((node) => { if (node !== current) node.removeAttribute("open"); });
    }

    function onPointerDown(event) {
      const overview = document.querySelector(".pf-overview"); if (!overview) return;
      Array.from(overview.querySelectorAll("details[open]")).forEach((detail) => { if (!detail.contains(event.target)) detail.removeAttribute("open"); });
    }

    function onKeyDown(event) {
      if (event.key !== "Escape") return;
      document.querySelectorAll(".pf-overview details[open]").forEach((node) => {
        const containsFocus = node.contains(document.activeElement);
        node.open = false;
        if (containsFocus) node.querySelector(":scope > summary")?.focus();
      });
    }

    function onPanelClick(event) {
      if (!panel?.contains(event.target)) return;
      const group = event.target.closest(".pf-layer-unit[data-unit-code]"); const code = group?.dataset.unitCode || "";
      const toggle = event.target.closest("[data-layer-toggle]"); const eye = event.target.closest("[data-layer-eye]"); const focus = event.target.closest("[data-layer-focus]");
      const remove = event.target.closest("[data-layer-remove]"); const highlightFocus = event.target.closest("[data-highlight-focus]"); const highlightRemove = event.target.closest("[data-highlight-remove]");
      const highlightLink = event.target.closest("[data-highlight-link]");
      const exceptionRemove = event.target.closest("[data-exception-remove-line]"); const action = event.target.closest("[data-layer-action]");
      const lotAction=event.target.closest("[data-lot-source-action]");
      if (lotAction && code) {
        event.preventDefault();
        const retry=lotAction.dataset.lotSourceAction==="retry";
        const reset=lotAction.dataset.lotSourceAction==="reset";
        if(reset && !window.confirm(uiText("Replace manual highlight with Auto Shape if detection succeeds?"))) return;
        const status=message=>{
          sourceFeedback.set(code,message);
          const row=[...panel.querySelectorAll(".pf-layer-unit")].find(el=>el.dataset.unitCode===code);
          const feedback=row?.querySelector(".pf-lot-source-feedback");
          if(feedback){feedback.textContent=uiText(message);feedback.hidden=false;}
        };
        window.dispatchEvent(new CustomEvent(retry||reset?"pf-overview-auto-shape-request":"pf-overview-draw-highlight-request",{detail:{code,retryExisting:retry,resetManualToAuto:reset,status}}));
        return;
      }
      if (toggle && group && code) {
        event.preventDefault();
        openUnit = openUnit === code ? "" : code;
        window.dispatchEvent(new CustomEvent("pf-overview-select-unit-request", { detail: { code, source: "layers" } }));
        applyOpenState();
        return;
      }
      if (eye && code) setLayerVisible(code, eye.dataset.layerEye, Boolean(hidden[code]?.[eye.dataset.layerEye]));
      if (focus && code) inspectUnit(code, focus.dataset.layerFocus);
      if (remove && code) setLayerVisible(code, remove.dataset.layerRemove, false);
      if (highlightLink && code && highlightOwners[highlightLink.dataset.highlightLink] === code) {
        window.dispatchEvent(new CustomEvent("pf-overview-link-highlight", { detail: { code, id: highlightLink.dataset.highlightLink } }));
        const linked = unitNodes(code).anchor?.dataset.pfLinkedHighlight === highlightLink.dataset.highlightLink;
        if (linked) {
          highlightLink.disabled = true;
          highlightLink.textContent = uiText("Connector linked");
          group.querySelectorAll("[data-highlight-link]").forEach(button => {
            if (button === highlightLink) return;
            button.disabled = false;
            button.textContent = uiText("Link connector to highlight");
          });
        }
      }
      if (highlightFocus) window.dispatchEvent(new CustomEvent("pf-overview-select-highlight", { detail: { id: highlightFocus.dataset.highlightFocus } }));
      if (highlightRemove) window.dispatchEvent(new CustomEvent("pf-overview-delete-highlight", { detail: { id: highlightRemove.dataset.highlightRemove } }));
      if (exceptionRemove) {
        const lines = currentLines();
        const duplicates = lines.filter((line, index) => {
          const code = line.dataset.unitCode || "";
          return code && lines.findIndex((item) => item.dataset.unitCode === code) !== index;
        });
        duplicates[Number(exceptionRemove.dataset.exceptionRemoveLine)]?.remove();
        renderPanel();
      }
      if (action?.dataset.layerAction === "edit-label") window.dispatchEvent(new CustomEvent("pf-overview-edit-map-label"));
    }

    function onPanelDoubleClick(event) {
      if (!panel?.contains(event.target)) return;
      const group = event.target.closest(".pf-layer-unit[data-unit-code]"); const code = group?.dataset.unitCode || "";
      const focus = event.target.closest("[data-layer-focus]"); const highlight = event.target.closest("[data-highlight-focus]");
      if (highlight) { event.preventDefault(); zoomToHighlight(highlight.dataset.highlightFocus); return; }
      if (code) { event.preventDefault(); zoomToUnit(code, focus?.dataset.layerFocus || "anchor"); }
    }

    function onPanelChange(event) {
      const input = event.target.closest("[data-unit-badge]"); if (!input) return;
      const code = input.dataset.unitBadge; const label = input.value.trim();
      if (label) badges[code] = label; else delete badges[code];
      saveJson(BADGE_KEY, badges);
      window.dispatchEvent(new CustomEvent("pf-overview-unit-badge-set", { detail: { code, label } }));
    }

    function onHighlightsChanged(event) {
      associateUnownedHighlights(event.detail?.selectedId || "");
      syncLinkedUnitSelection();
      requestAnimationFrame(renderPanel);
    }
    function onCardSelectionChanged(event) {
      const selectedCodes = Array.isArray(event.detail?.codes) ? event.detail.codes.filter(Boolean) : [];
      const preferred = String(event.detail?.key || (selectedCodes.length === 1 ? selectedCodes[0] : ""));
      selectedUnitCode = codes().includes(preferred) ? preferred : "";
      syncLinkedUnitSelection();
    }
    function onGroupChanged() {
      sourceFeedback.clear();
      selectedUnitCode = "";
      openUnit = "";
    }
    function refreshPanel() { requestAnimationFrame(() => { if (!installPanel()) scheduleInstall(); }); }

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("click", onPanelClick);
    document.addEventListener("dblclick", onPanelDoubleClick);
    document.addEventListener("change", onPanelChange);
    window.addEventListener("pf-overview-live-units-ready", refreshPanel);
    window.addEventListener("pf-overview-show-card", onShowCard);
    window.addEventListener("pf-overview-highlights-changed", onHighlightsChanged);
    function onLotSourcesChanged(){requestAnimationFrame(renderPanel);}
    window.addEventListener("pf-overview-lot-sources-changed",onLotSourcesChanged);
    window.addEventListener("pf-overview-card-selection-changed", onCardSelectionChanged);
    window.addEventListener("pf-overview-annotations-changed", refreshPanel);
    window.addEventListener("pf-overview-group-changed", onGroupChanged);
    window.addEventListener("plotflow-product-view-changed", refreshPanel);
    scheduleInstall();

    const unsubscribeLanguage = subscribeLanguage(() => {
      panel?.querySelectorAll(".pf-lot-source-badge").forEach(badge=>{const unresolved=badge.closest(".pf-layer-unit")?.classList.contains("is-unresolved");badge.textContent=(unresolved?"⚠ ":"")+uiText(sourceLabels[badge.dataset.source] || sourceLabels.waiting);badge.title=(unresolved?uiText("Needs placement")+" · ":"")+uiText(sourceTitles[badge.dataset.source] || sourceTitles.waiting);badge.setAttribute("aria-label",badge.title);});
      panel?.querySelectorAll("[data-lot-source-action]").forEach(button=>{button.textContent=uiText(button.dataset.lotSourceAction==="reset"?"Reset to Auto Shape":button.dataset.lotSourceAction==="retry"?"Retry Auto Shape":"Draw manually");});
      panel?.querySelectorAll("[data-unit-badge]").forEach((input) => {
        input.placeholder = uiText("VOS / Về ở sớm");
      });
      panel?.querySelectorAll("[data-highlight-link]").forEach(button => {
        button.textContent = uiText(button.disabled ? "Connector linked" : "Link connector to highlight");
      });
    });
    return () => {
      unsubscribeLanguage();
      disposed = true; cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onPointerDown, true); document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("click", onPanelClick); document.removeEventListener("dblclick", onPanelDoubleClick); document.removeEventListener("change", onPanelChange);
      window.removeEventListener("pf-overview-show-card", onShowCard);
      window.removeEventListener("pf-overview-live-units-ready", refreshPanel); window.removeEventListener("pf-overview-highlights-changed", onHighlightsChanged);
      window.removeEventListener("pf-overview-lot-sources-changed",onLotSourcesChanged);
      window.removeEventListener("pf-overview-card-selection-changed", onCardSelectionChanged);
      window.removeEventListener("pf-overview-annotations-changed", refreshPanel); window.removeEventListener("pf-overview-group-changed", onGroupChanged); window.removeEventListener("plotflow-product-view-changed", refreshPanel);
      panel?.remove();
    };
  }, [storage]);

  return null;
}
