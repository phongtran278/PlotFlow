import { subscribeLanguage, t as uiText } from "../i18n/language.js";
import { canonicalHandoverGroup } from "../core/sales/overviewRow.js";
import { readUnitProfiles } from "../core/sales/unitProfiles.js";
import { useEffect } from "react";
import { canonicalUnitType, formatPriceBillions } from "../components/UnitInfoCard.jsx";
import "./OverviewLiveUnitsRuntime.css";

import { overviewSalesUnits, readSalesSource, SALES_EVENT } from "../core/sales/projectSalesSource.js";
import { headerSpec, MASTERPLAN_NATIVE } from "./overviewMasterplanHeader.js";
import { useProjectContext } from "../project/ProjectContext.jsx";
const CARD_LAYOUT_KEY = "phongflow-overview-card-layout-v2";
const GROUP_STYLE_KEY = "plotflow-overview-group-style-v1";

function readSavedCardLayout() {
  try {
    const value = JSON.parse(localStorage.getItem(CARD_LAYOUT_KEY) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

function readGroupScale(group) {
  try {
    const styles = JSON.parse(localStorage.getItem(GROUP_STYLE_KEY) || "{}") || {};
    const raw = Number(styles?.[group]?.scale);
    return Number.isFinite(raw) ? clamp(raw / 100, 0.2, 2.2) : null;
  } catch { return null; }
}

function saveCardLayout(value) {
  try { localStorage.setItem(CARD_LAYOUT_KEY, JSON.stringify(value)); } catch { /* noop */ }
}

function escapeHtml(value = "") {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}

function formatArea(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "—";
  if (/m\s*[²2]/i.test(raw)) return raw.replace(/m\s*2/ig, "M²");
  return `${raw} M²`;
}

function formatUnitType(unit) {
  const type = canonicalUnitType(unit.type);
  if (type !== "LIỀN KỀ") return type;
  const feature = String(unit.sourceFeature ?? "").toLocaleLowerCase("vi-VN");
  if (feature.includes("xẻ khe")) return "LK XẺ KHE";
  if (feature.includes("căn góc")) return "LK - GÓC";
  return type;
}

function formatPrice(value) {
  const text = formatPriceBillions(value);
  return text === "—" ? text : uiText("{{1}} tỷ", text);
}

function signature(units, group) { return JSON.stringify({ group, units }); }
function makeNode(tag, className = "") { const node = document.createElement(tag); if (className) node.className = className; return node; }
function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function objectScale(card) {
  const value = Number(card?.dataset?.pfObjectScale || card?.style?.scale || 1);
  return Number.isFinite(value) ? clamp(value, 0.2, 2.2) : 1;
}

export default function OverviewLiveUnitsRuntime() {
  const { projectId } = useProjectContext();
  useEffect(() => {
    let stage = null;
    let layer = null;
    let observer = null;
    let timer = 0;
    let clampTimer = 0;
    let handoffTimer = 0;
    let groupRaf = 0;
    let integrityTimer = 0;
    let lastSignature = "";
    let disposed = false;
    const cardUnits = new WeakMap();

    function localizeCard(card) {
      const unit = cardUnits.get(card);
      if (!unit) return;
      card.querySelectorAll("[data-sales-copy]").forEach((node) => {
        node.textContent = uiText(node.dataset.salesCopy) + (node.tagName === "SPAN" ? ":" : "");
      });
      card.querySelector(".pf-sales-callout-hit").setAttribute("aria-label", uiText("Select {{1}}", unit.code));
      card.querySelector("[data-sales-type]").textContent = uiText(formatUnitType(unit));
      card.querySelector("[data-sales-handover]").textContent = uiText(canonicalHandoverGroup(unit.handover || "—"));
      card.querySelector("[data-sales-price-before]").textContent = formatPrice(unit.priceBeforeVat);
      card.querySelector("[data-sales-price-all]").textContent = formatPrice(unit.priceAllIn);
    }

    const unsubscribeLanguage = subscribeLanguage(() => {
      layer?.querySelectorAll(".pf-live-sales-callout").forEach(localizeCard);
    });

    function currentGroup() {
      return canonicalHandoverGroup(stage?.dataset?.overviewGroup || document.querySelector(".pf-overview-groups button.active")?.textContent?.trim() || "");
    }

    let sourceUnits = overviewSalesUnits(readSalesSource(projectId), readUnitProfiles(projectId));

    function visibleUnits() {
      const all = sourceUnits;
      const group = currentGroup();
      if (!group || !all.some((item) => item.handover)) return all;
      return all.filter((item) => canonicalHandoverGroup(item.handover) === group);
    }

    function syncConnectorStarts() {
      window.dispatchEvent(new CustomEvent("pf-overview-connector-geometry-request"));
    }

    function clampCardsInsidePdf({ arrangeUnsaved = true } = {}) {
      if (!stage || !layer) return false;
      const pdfX = Number(stage.dataset.pfPdfX);
      const pdfY = Number(stage.dataset.pfPdfY);
      const pdfWidth = Number(stage.dataset.pfPdfWidth);
      const pdfHeight = Number(stage.dataset.pfPdfHeight);
      if (![pdfX, pdfY, pdfWidth, pdfHeight].every(Number.isFinite) || pdfWidth < 2 || pdfHeight < 2) return false;

      const savedLayout = readSavedCardLayout();
      const inset = 14;
      const cards = Array.from(layer.querySelectorAll(".pf-live-sales-callout"));
      const leftCards = cards.filter((card) => card.classList.contains("side-left"));
      const rightCards = cards.filter((card) => card.classList.contains("side-right"));
      let changed = false;
      let layoutDirty = false;
      const rows = Math.max(leftCards.length, rightCards.length);
      const group = currentGroup();
      const denselyPacked = rows >= 4 && readGroupScale(group) === null;
      const headerHeight = denselyPacked
        ? (headerSpec(projectId, group)?.rect.height ?? 0) * pdfWidth / MASTERPLAN_NATIVE.width
        : 0;
      const stackTop = pdfY + headerHeight + inset;
      const stackHeight = Math.max(0, pdfHeight - headerHeight - inset * 2);
      if (denselyPacked && arrangeUnsaved) {
        const maxCardHeight = Math.max(...cards.map((card) => card.offsetHeight || 140));
        const fitScale = clamp((stackHeight - 4 * (rows - 1)) / (rows * maxCardHeight), 0.2, 1);
        cards.forEach((card) => {
          if (savedLayout[card.dataset.unitCode]) return;
          card.dataset.pfObjectScale = String(fitScale);
          card.style.scale = String(fitScale);
        });
      }

      function targetTop(index, count, cardHeight) {
        const lastTop = Math.max(stackTop, stackTop + stackHeight - cardHeight);
        const fraction = count <= 1 ? 0.5 : index / (count - 1);
        return stackTop + (lastTop - stackTop) * fraction;
      }

      function place(list, side) {
        list.forEach((card, index) => {
          const code = card.dataset.unitCode || "";
          const saved = code ? savedLayout[code] : null;
          card.style.removeProperty("--pf-card-width");
          card.style.removeProperty("--pf-card-height");
          card.style.removeProperty("width");
          card.style.removeProperty("height");
          card.style.removeProperty("min-height");

          const scale = objectScale(card);
          const cardWidth = (card.offsetWidth || 192) * scale;
          const cardHeight = (card.offsetHeight || 140) * scale;
          const minLeft = pdfX + inset;
          const maxLeft = Math.max(minLeft, pdfX + pdfWidth - inset - cardWidth);
          const minTop = pdfY + inset;
          const maxTop = Math.max(minTop, pdfY + pdfHeight - inset - cardHeight);

          let nextLeft;
          let nextTop;
          if (saved) {
            nextLeft = clamp(Number(saved.left) || card.offsetLeft, minLeft, maxLeft);
            nextTop = clamp(Number(saved.top) || card.offsetTop, minTop, maxTop);
          } else if (arrangeUnsaved) {
            nextLeft = side === "left" ? minLeft : maxLeft;
            nextTop = targetTop(index, list.length, cardHeight);
          } else {
            nextLeft = clamp(card.offsetLeft, minLeft, maxLeft);
            nextTop = clamp(card.offsetTop, minTop, maxTop);
          }

          if (Math.abs(card.offsetLeft - nextLeft) > 0.5 || Math.abs(card.offsetTop - nextTop) > 0.5) changed = true;
          card.style.left = `${nextLeft}px`;
          card.style.right = "auto";
          card.style.top = `${nextTop}px`;

          if (code && !saved && !denselyPacked) {
            savedLayout[code] = { left: nextLeft, top: nextTop };
            layoutDirty = true;
          }
        });
      }

      place(leftCards, "left");
      place(rightCards, "right");
      if (layoutDirty) saveCardLayout(savedLayout);
      syncConnectorStarts();
      return changed;
    }

    function enforcePdfBoundsSoon() {
      window.clearTimeout(clampTimer);
      requestAnimationFrame(() => clampCardsInsidePdf({ arrangeUnsaved: true }));
      clampTimer = window.setTimeout(() => clampCardsInsidePdf({ arrangeUnsaved: false }), 220);
    }

    function scheduleInitialIntegrityCheck(attempt = 0) {
      window.clearTimeout(integrityTimer);
      integrityTimer = window.setTimeout(() => {
        if (disposed || !stage || !layer?.isConnected) return;

        // First-load card percentages can be calculated before raster/PDF bounds exist.
        // Always reconcile against real bounds once they are available instead of only
        // fixing cards that are completely outside the stage.
        const bounded = clampCardsInsidePdf({ arrangeUnsaved: true });
        if (!bounded && attempt < 5) {
          scheduleInitialIntegrityCheck(attempt + 1);
          return;
        }
        if (bounded) clampCardsInsidePdf({ arrangeUnsaved: false });

        const expected = visibleUnits().map((unit) => String(unit.code || "").trim()).filter(Boolean);
        if (!expected.length) return;
        const actual = new Set(Array.from(layer.querySelectorAll(".pf-live-sales-callout")).map((card) => String(card.dataset.unitCode || "").trim()));
        if (expected.some((code) => !actual.has(code))) render(true);
      }, attempt ? 120 : 260);
    }

    function render(force = false) {
      if (!stage || disposed) return;
      const group = currentGroup();
      const units = visibleUnits();
      const nextSignature = signature(units, group);
      if (!force && nextSignature === lastSignature && layer?.isConnected) return;
      lastSignature = nextSignature;

      if (!units.length) {
        window.clearTimeout(handoffTimer);
        stage.querySelectorAll(".pf-live-overview-callouts").forEach((node) => node.remove());
        layer = null;
        stage.classList.remove("pf-live-overview-ready");
        window.dispatchEvent(new CustomEvent("pf-overview-live-units-ready", { detail: { count: 0, located: 0, group } }));
        return;
      }

      window.clearTimeout(handoffTimer);
      stage.querySelectorAll(".pf-live-overview-callouts.pf-callouts-leaving").forEach((node) => node.remove());
      const savedLayout = readSavedCardLayout();
      const groupScale = readGroupScale(group) ?? 1;
      const previousLayer = layer;
      const nextLayer = makeNode("div", "pf-callout-layer pf-live-overview-callouts pf-callouts-entering");
      nextLayer.dataset.overviewGroup = group;
      nextLayer.style.visibility = "hidden";
      nextLayer.setAttribute("aria-label", `Overview sell cards · ${group || "all"}`);
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "pf-callout-lines pf-live-callout-lines");
      svg.setAttribute("viewBox", "0 0 100 100");
      svg.setAttribute("preserveAspectRatio", "none");
      nextLayer.appendChild(svg);

      const split = Math.ceil(units.length / 2);
      units.forEach((unit, index) => {
        const side = index < split ? "left" : "right";
        const row = side === "left" ? index : index - split;
        const sideCount = side === "left" ? split : units.length - split;
        const topPct = sideCount <= 1 ? 46 : 4 + (row * 90) / (sideCount - 1);

        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.dataset.unitCode = unit.code;
        line.setAttribute("x1", side === "left" ? "16" : "84");
        line.setAttribute("y1", String(topPct + 5));
        line.setAttribute("x2", "50");
        line.setAttribute("y2", "50");
        line.style.opacity = "0";
        svg.appendChild(line);

        const anchor = makeNode("button", "pf-map-anchor pf-live-map-anchor");
        anchor.type = "button";
        anchor.dataset.unitCode = unit.code;
        anchor.dataset.located = "0";
        anchor.dataset.anchorMode = "detail-pending";
        anchor.textContent = unit.code;
        anchor.style.left = "50%";
        anchor.style.top = "50%";
        nextLayer.appendChild(anchor);

        const card = makeNode("article", `pf-sales-callout pf-live-sales-callout pf-sell-reference-card side-${side}`);
        const saved = savedLayout[unit.code];
        card.dataset.unitCode = unit.code;
        card.dataset.handover = canonicalHandoverGroup(unit.handover || "");
        card.dataset.pfObjectScale = String(groupScale);
        card.style.transformOrigin = "0 0";
        card.style.scale = String(groupScale);
        if (saved) {
          card.style.left = `${Number(saved.left) || 0}px`;
          card.style.right = "auto";
          card.style.top = `${Number(saved.top) || 0}px`;
        } else {
          card.style.top = `${topPct}%`;
          if (side === "left") card.style.left = "5.5%";
          else card.style.right = "5.5%";
        }
        card.innerHTML = `
          <button type="button" class="pf-sales-callout-hit"></button>
          <div class="pf-sell-card-code">${escapeHtml(unit.code)}</div>
          <div class="pf-sell-card-specs">
            <span data-sales-copy="LAND AREA"></span><b>${escapeHtml(formatArea(unit.land))}</b>
            <span data-sales-copy="FLOOR AREA"></span><b>${escapeHtml(formatArea(unit.floor))}</b>
            <span data-sales-copy="LOẠI HÌNH"></span><b data-sales-type></b>
            <span data-sales-copy="HANDOVER"></span><b data-sales-handover></b>
          </div>
          <div class="pf-sell-card-pricebox">
            <small data-sales-copy="PRICE EXCL. VAT"></small><strong data-sales-price-before></strong>
            <small data-sales-copy="ALL-IN PRICE"></small><strong data-sales-price-all></strong>
          </div>`;
        cardUnits.set(card, unit);
        localizeCard(card);
        nextLayer.appendChild(card);
      });

      stage.appendChild(nextLayer);
      layer = nextLayer;
      stage.classList.add("pf-live-overview-ready");
      clampCardsInsidePdf({ arrangeUnsaved: true });
      clampCardsInsidePdf({ arrangeUnsaved: false });
      nextLayer.style.visibility = "";
      previousLayer?.classList.add("pf-callouts-leaving");
      window.dispatchEvent(new CustomEvent("pf-overview-live-units-ready", { detail: { count: units.length, located: 0, group, source: "sell-sheet" } }));
      syncConnectorStarts();

      requestAnimationFrame(() => {
        if (disposed || layer !== nextLayer || !nextLayer.isConnected) return;
        nextLayer.classList.remove("pf-callouts-entering");
        clampCardsInsidePdf({ arrangeUnsaved: false });
        syncConnectorStarts();
        scheduleInitialIntegrityCheck();
      });

      if (previousLayer?.isConnected) {
        handoffTimer = window.setTimeout(() => {
          previousLayer.remove();
          handoffTimer = 0;
        }, 170);
      }
    }

    function attach(nextStage) {
      if (!nextStage || nextStage === stage) return;
      window.clearTimeout(handoffTimer);
      window.clearTimeout(integrityTimer);
      stage?.querySelectorAll(".pf-live-overview-callouts").forEach((node) => node.remove());
      layer = null;
      stage = nextStage;
      lastSignature = "";
      render(true);
    }

    function sync(force = false) {
      const nextStage = document.querySelector(".pf-masterplan-stage.has-real-pdf.has-callouts");
      if (nextStage && nextStage !== stage) attach(nextStage);
      else if (stage) render(force);
    }

    function schedule(force = false, delay = 80) {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => sync(force), delay);
    }

    const onSell = (event) => {
      if (event.detail?.projectId !== projectId) return;
      sourceUnits = event.detail.units;
      schedule(false);
    };
    const onGroup = () => {
      window.clearTimeout(timer);
      window.clearTimeout(clampTimer);
      if (groupRaf) window.cancelAnimationFrame(groupRaf);
      groupRaf = window.requestAnimationFrame(() => {
        groupRaf = 0;
        if (disposed) return;
        sync(true);
      });
    };
    const onPdfBounds = () => enforcePdfBoundsSoon();

    window.addEventListener(SALES_EVENT, onSell);
    window.addEventListener("pf-overview-group-changed", onGroup);
    window.addEventListener("pf-overview-pdf-bounds", onPdfBounds);

    observer = new MutationObserver((records) => {
      const relevant = records.some((record) => {
        const target = record.target instanceof Element ? record.target : record.target?.parentElement;
        if (target?.closest?.(".pf-live-overview-callouts")) return false;
        return !stage?.isConnected || Array.from(record.addedNodes || []).some((node) => node instanceof Element && (node.matches?.(".unit-select") || node.querySelector?.(".unit-select")));
      });
      if (relevant) schedule(false);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    schedule(true);

    return () => {
      disposed = true;
      unsubscribeLanguage();
      observer?.disconnect();
      window.removeEventListener(SALES_EVENT, onSell);
      window.removeEventListener("pf-overview-group-changed", onGroup);
      window.removeEventListener("pf-overview-pdf-bounds", onPdfBounds);
      window.clearTimeout(timer);
      window.clearTimeout(clampTimer);
      window.clearTimeout(handoffTimer);
      window.clearTimeout(integrityTimer);
      if (groupRaf) window.cancelAnimationFrame(groupRaf);
      stage?.querySelectorAll(".pf-live-overview-callouts").forEach((node) => node.remove());
      layer = null;
      stage?.classList.remove("pf-live-overview-ready");
    };
  }, [projectId]);

  return null;
}
