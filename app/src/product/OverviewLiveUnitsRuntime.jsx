import { workspaceDesignEnabled } from "../design-system/workspaceDesign.js";
import { readFreestyleUnits } from "../core/sales/freestyleUnits.js";
import vosBadgeUrl from "./overviewVosBadge.png";
import { applyOverviewCardCorners } from "./overviewCardCorners.js";
import { canonicalHandoverGroup } from "../core/sales/overviewRow.js";
import { readUnitProfiles } from "../core/sales/unitProfiles.js";
import { useEffect } from "react";
import { displayUnitType, formatPriceBillions } from "../components/UnitInfoCard.jsx";
import "./OverviewLiveUnitsRuntime.css";

import { overviewSalesUnits, readSalesSource, SALES_EVENT } from "../core/sales/projectSalesSource.js";
import { artworkContentBounds } from "./overviewMasterplanHeader.js";
import { useProjectContext } from "../project/ProjectContext.jsx";
import { ALL_OVERVIEW_GROUP, overviewCardLayoutKey, overviewGroupStyleKey, overviewUnitsForGroup } from "./overviewHandoverGroups.js";

function readSavedCardLayout(stage) {
  try {
    const value = JSON.parse(localStorage.getItem(overviewCardLayoutKey(stage)) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

function readGroupScale(stage, group) {
  try {
    const styles = JSON.parse(localStorage.getItem(overviewGroupStyleKey(stage)) || "{}") || {};
    const raw = Number(styles?.[group]?.scale);
    return Number.isFinite(raw) ? clamp(raw / 100, 0.2, 2.2) : null;
  } catch { return null; }
}

function saveCardLayout(stage, value) {
  try { localStorage.setItem(overviewCardLayoutKey(stage), JSON.stringify(value)); } catch { /* noop */ }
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

function formatUnitPrice(value) {
  const price = formatPriceBillions(value);
  return price === "—" ? price : `${price} tỷ`;
}

function formatVgpArea(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "—";
  if (/m\s*[²2]/i.test(raw)) return raw.replace(/m\s*[²2]/ig, "M2").toUpperCase();
  return `${raw} M2`;
}

function formatVgpPrice(value) {
  const price = formatPriceBillions(value);
  if (price === "—") return price;
  return `${String(price).replace(".", ",")} TỶ`;
}

function readSoldMap(storage, inventoryId) {
  if (!storage || !inventoryId) return {};
  const all = storage.readJson("overview-sold-units", { version: 1, fallback: {} });
  const scoped = all && typeof all === "object" ? all[inventoryId] : null;
  return scoped && typeof scoped === "object" ? scoped : {};
}

function writeSoldMap(storage, inventoryId, nextScoped) {
  if (!storage || !inventoryId) return;
  const all = storage.readJson("overview-sold-units", { version: 1, fallback: {} });
  const base = all && typeof all === "object" && !Array.isArray(all) ? all : {};
  storage.writeJson("overview-sold-units", { ...base, [inventoryId]: nextScoped }, { version: 1 });
}

function isUnitSold(unit, soldMap, soldMode) {
  if (!soldMode) return false;
  if (Object.hasOwn(soldMap, unit.code)) return Boolean(soldMap[unit.code]);
  return Boolean(unit.sold || /đã\s*bán|sold/i.test(String(unit.status || "")));
}

function signature(units, group, inventory, soldFlags = {}) {
  return JSON.stringify({ group, inventory, units, soldFlags });
}
function makeNode(tag, className = "") { const node = document.createElement(tag); if (className) node.className = className; return node; }
function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function readGroupLayoutStyles(stage) {
  try { return JSON.parse(localStorage.getItem(overviewGroupStyleKey(stage)) || "{}") || {}; }
  catch { return {}; }
}

function objectScale(card) {
  const value = Number(card?.dataset?.pfObjectScale || card?.style?.scale || 1);
  return Number.isFinite(value) ? clamp(value, 0.2, 2.2) : 1;
}

export default function OverviewLiveUnitsRuntime() {
  const { projectId, profile, storage } = useProjectContext();
  useEffect(() => {
    let stage = null;
    let layer = null;
    let observer = null;
    let timer = 0;
    let clampTimer = 0;
    let groupRaf = 0;
    let integrityTimer = 0;
    let lastSignature = "";
    let disposed = false;

    function currentGroup() {
      return canonicalHandoverGroup(stage?.dataset?.overviewGroup || document.querySelector(".pf-overview-groups button.active")?.textContent?.trim() || "");
    }

    let salesView = null;
    function currentInventory() { return stage?.dataset.overviewInventory || ""; }

    function visibleUnits() {
      const inventoryId = currentInventory();
      const drafts = workspaceDesignEnabled && projectId === "vinhomes-saigon-park" && inventoryId === "common"
        ? readFreestyleUnits(projectId, inventoryId) : [];
      const liveSnapshot = salesView?.inventoryId === inventoryId
        ? salesView.units
        : overviewSalesUnits(readSalesSource(projectId, inventoryId), readUnitProfiles(projectId));
      const activeZoneId = profile?.sales?.inventories?.find(({ id }) => id === inventoryId)?.zoneId || "";
      const sampleSnapshot = !liveSnapshot.length && activeZoneId
        ? (profile?.sales?.sampleUnitsByZone?.[activeZoneId] || []).map((unit) => unit.overview).filter(Boolean)
        : [];
      const snapshot = liveSnapshot.length ? liveSnapshot : sampleSnapshot;
      const byCode = new Map(snapshot.filter(unit => !unit.freestyle).map(unit => [unit.code, unit]));
      for (const draft of drafts) byCode.set(draft.unitCode, draft.overview);
      const all = [...byCode.values()];
      const group = currentGroup();
      if (!group || (group !== ALL_OVERVIEW_GROUP && !all.some((item) => item.handover))) return all;
      return overviewUnitsForGroup(all, group);
    }

    function syncConnectorStarts() {
      window.dispatchEvent(new CustomEvent("pf-overview-connector-geometry-request"));
    }

    function clampCardsInsidePdf({ arrangeUnsaved = true } = {}) {
      if (!stage || !layer || layer.dataset.overviewGroup !== currentGroup()) return false;
      const pdfX = Number(stage.dataset.pfPdfX);
      const pdfY = Number(stage.dataset.pfPdfY);
      const pdfWidth = Number(stage.dataset.pfPdfWidth);
      const pdfHeight = Number(stage.dataset.pfPdfHeight);
      if (![pdfX, pdfY, pdfWidth, pdfHeight].every(Number.isFinite) || pdfWidth < 2 || pdfHeight < 2) return false;

      const savedLayout = readSavedCardLayout(stage);
      const cards = Array.from(layer.querySelectorAll(".pf-live-sales-callout"));
      const leftCards = cards.filter((card) => card.classList.contains("side-left"));
      const rightCards = cards.filter((card) => card.classList.contains("side-right"));
      let changed = false;
      let layoutDirty = false;
      const rows = Math.max(leftCards.length, rightCards.length);
      const group = currentGroup();
      const cornerStyle = readGroupLayoutStyles(stage)[group];
      const denselyPacked = rows >= 4 && readGroupScale(stage, group) === null;
      const content = artworkContentBounds(stage);
      const stackTop = content.y;
      const stackHeight = content.height;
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

          applyOverviewCardCorners(card, cornerStyle);
          const scale = objectScale(card);
          const cardWidth = (card.offsetWidth || 192) * scale;
          const cardHeight = (card.offsetHeight || 140) * scale;
          const minLeft = pdfX;
          const maxLeft = Math.max(minLeft, pdfX + pdfWidth - cardWidth);
          const minTop = stackTop;
          const maxTop = Math.max(minTop, stackTop + stackHeight - cardHeight);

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

          if (code && !saved && !denselyPacked && group !== ALL_OVERVIEW_GROUP) {
            savedLayout[code] = { left: nextLeft, top: nextTop };
            layoutDirty = true;
          }
        });
      }

      place(leftCards, "left");
      place(rightCards, "right");
      if (layoutDirty) saveCardLayout(stage, savedLayout);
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
      const inventoryId = currentInventory();
      const units = visibleUnits();
      const activeInventory = profile?.sales?.inventories?.find((item) => item.id === inventoryId) || null;
      const isVgpTheme = profile?.overview?.cardTheme === "vgp-blue";
      const priceMode = activeInventory?.priceMode || "dual";
      const soldMode = Boolean(activeInventory?.soldMode);
      const soldMap = soldMode ? readSoldMap(storage, inventoryId) : {};
      const soldFlags = soldMode
        ? Object.fromEntries(units.map((unit) => [unit.code, isUnitSold(unit, soldMap, soldMode)]))
        : {};
      const nextSignature = signature(units, group, inventoryId, soldFlags);
      if (!force && nextSignature === lastSignature && layer?.isConnected) return;
      lastSignature = nextSignature;

      if (!units.length) {
        stage.querySelectorAll(".pf-live-overview-callouts").forEach((node) => node.remove());
        layer = null;
        stage.classList.remove("pf-live-overview-ready");
        window.dispatchEvent(new CustomEvent("pf-overview-live-units-ready", { detail: { count: 0, located: 0, group } }));
        return;
      }

      stage.querySelectorAll(".pf-live-overview-callouts.pf-callouts-leaving").forEach((node) => node.remove());
      const savedLayout = readSavedCardLayout(stage);
      const groupScale = readGroupScale(stage, group) ?? 1;
      const previousLayer = layer;
      const nextLayer = makeNode("div", "pf-callout-layer pf-live-overview-callouts");
      nextLayer.dataset.overviewGroup = group;
      nextLayer.dataset.overviewInventory = inventoryId;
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
        if (unit.freestyle) anchor.dataset.freestyle = "1";
        anchor.dataset.located = "0";
        anchor.dataset.anchorMode = "detail-pending";
        anchor.textContent = unit.code;
        anchor.style.left = "50%";
        anchor.style.top = "50%";
        nextLayer.appendChild(anchor);

        const unitSold = Boolean(soldFlags[unit.code]);
        const cardClass = isVgpTheme
          ? `pf-sales-callout pf-live-sales-callout pf-vgp-reference-card side-${side}${unitSold ? " pf-vgp-card-sold" : ""}`
          : `pf-sales-callout pf-live-sales-callout pf-sell-reference-card side-${side}`;
        const card = makeNode("article", cardClass);
        card.lang = "vi";
        const saved = savedLayout[unit.code];
        card.dataset.unitCode = unit.code;
        if (unitSold) card.dataset.sold = "1";
        const codeScale = Math.min(1, 7 / String(unit.code).length);
        card.style.setProperty("--pf-card-code-scale", String(codeScale));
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

        if (isVgpTheme) {
          const handoverText = String(unit.handoverRaw || unit.handover || "—").trim() || "—";
          const priceHtml = priceMode === "dual"
            ? `<div class="pf-vgp-pricebox is-dual">
                <div class="pf-vgp-price-row">
                  <div class="pf-vgp-price-label"><b>GIÁ THUẦN</b><em>*Chưa VAT - Chưa Chiết Khấu</em></div>
                  <strong data-sales-price-before></strong>
                </div>
                <div class="pf-vgp-price-row">
                  <div class="pf-vgp-price-label"><b>GIÁ ALL IN</b><em>*Đã bao gồm VAT</em></div>
                  <strong data-sales-price-all></strong>
                </div>
              </div>`
            : `<div class="pf-vgp-pricebox is-single">
                <b>GIÁ ALL IN</b>
                <em>*Đã bao gồm VAT &amp; KPBT</em>
                <strong data-sales-price-all></strong>
              </div>`;
          card.innerHTML = `
            <button type="button" class="pf-sales-callout-hit"></button>
            <div class="pf-sell-card-code">${escapeHtml(unit.code)}</div>
            <div class="pf-sell-card-specs">
              <span>LOẠI CĂN:</span><b class="pf-vgp-type" data-sales-type></b>
              <span>TCBG:</span><b data-sales-handover></b>
              <span>DT ĐẤT:</span><b>${escapeHtml(formatVgpArea(unit.land))}</b>
              <span>DT XÂY DỰNG:</span><b>${escapeHtml(formatVgpArea(unit.floor))}</b>
            </div>
            ${priceHtml}
            ${unitSold ? '<div class="pf-vgp-sold-overlay" aria-label="Đã bán"><span>ĐÃ BÁN</span></div>' : ""}`;
          card.querySelector(".pf-sales-callout-hit").setAttribute("aria-label", `Chọn ${unit.code}`);
          card.querySelector("[data-sales-type]").textContent = String(unit.type || unit.unitType || displayUnitType(unit) || "—");
          card.querySelector("[data-sales-handover]").textContent = handoverText;
          const beforeEl = card.querySelector("[data-sales-price-before]");
          if (beforeEl) beforeEl.textContent = formatVgpPrice(unit.priceBeforeVat);
          card.querySelector("[data-sales-price-all]").textContent = formatVgpPrice(unit.priceAllIn);
        } else {
          card.innerHTML = `
            <button type="button" class="pf-sales-callout-hit"></button>
            <div class="pf-sell-card-code">${escapeHtml(unit.code)}</div>
            <div class="pf-sell-card-specs">
              <span>DIỆN TÍCH ĐẤT:</span><b>${escapeHtml(formatArea(unit.land))}</b>
              <span>DIỆN TÍCH SÀN:</span><b>${escapeHtml(formatArea(unit.floor))}</b>
              <span>LOẠI HÌNH:</span><b data-sales-type></b>
              <span>TCBG:</span><b data-sales-handover></b>
            </div>
            <div class="pf-sell-card-pricebox">
              <small>GIÁ CHƯA VAT</small><strong data-sales-price-before></strong>
              <small>GIÁ ALL-IN</small><strong data-sales-price-all></strong>
            </div>`;
          card.querySelector(".pf-sales-callout-hit").setAttribute("aria-label", `Chọn ${unit.code}`);
          card.querySelector("[data-sales-type]").textContent = displayUnitType(unit);
          card.querySelector("[data-sales-handover]").textContent = canonicalHandoverGroup(unit.handover || "—");
          card.querySelector("[data-sales-price-before]").textContent = formatUnitPrice(unit.priceBeforeVat);
          card.querySelector("[data-sales-price-all]").textContent = formatUnitPrice(unit.priceAllIn);
          if (unit.freestyle) card.querySelector(".pf-sell-card-pricebox").remove();
          if (unit.isVos) {
            const badge = makeNode("img", "pf-overview-vos-tag");
            badge.src = vosBadgeUrl;
            badge.alt = "VOS";
            badge.draggable = false;
            card.classList.add("pf-overview-card-with-vos");
            card.appendChild(badge);
          }
        }
        nextLayer.appendChild(card);
      });

      stage.appendChild(nextLayer);
      layer = nextLayer;
      stage.classList.add("pf-live-overview-ready");
      clampCardsInsidePdf({ arrangeUnsaved: true });
      clampCardsInsidePdf({ arrangeUnsaved: false });
      nextLayer.style.visibility = "";
      previousLayer?.remove();
      window.dispatchEvent(new CustomEvent("pf-overview-live-units-ready", { detail: { count: units.length, located: 0, group, source: "sell-sheet" } }));
      syncConnectorStarts();

      requestAnimationFrame(() => {
        if (disposed || layer !== nextLayer || !nextLayer.isConnected) return;
        clampCardsInsidePdf({ arrangeUnsaved: false });
        syncConnectorStarts();
        scheduleInitialIntegrityCheck();
      });


    }

    function attach(nextStage) {
      if (!nextStage || nextStage === stage) return;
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
      salesView = event.detail;
      schedule(false);
    };
    const onGroup = () => {
      window.clearTimeout(timer);
      window.clearTimeout(clampTimer);
      window.clearTimeout(integrityTimer);
      if (groupRaf) window.cancelAnimationFrame(groupRaf);
      groupRaf = window.requestAnimationFrame(() => {
        groupRaf = 0;
        if (disposed) return;
        sync(false);
      });
    };
    const onPdfBounds = () => enforcePdfBoundsSoon();
    function onShowCard(event) {
      const code = event.detail?.code;
      if (!visibleUnits().some(unit => unit.code === code)) return;
      const card = layer?.querySelector(`.pf-live-sales-callout[data-unit-code="${CSS.escape(code)}"]`);
      if (!card) render(true);
    }
    function onToggleSold(event) {
      const codes = Array.isArray(event.detail?.codes) ? event.detail.codes.filter(Boolean) : [];
      if (!codes.length) return;
      const inventoryId = currentInventory();
      const activeInventory = profile?.sales?.inventories?.find((item) => item.id === inventoryId);
      if (!activeInventory?.soldMode) return;
      const units = visibleUnits();
      const currentMap = readSoldMap(storage, inventoryId);
      const allCurrentlySold = codes.every((code) => {
        const unit = units.find((item) => item.code === code) || { code };
        return isUnitSold(unit, currentMap, true);
      });
      const nextMap = { ...currentMap };
      for (const code of codes) nextMap[code] = !allCurrentlySold;
      writeSoldMap(storage, inventoryId, nextMap);
      render(true);
    }

    window.addEventListener(SALES_EVENT, onSell);
    window.addEventListener("pf-overview-group-changed", onGroup);
    window.addEventListener("pf-overview-pdf-bounds", onPdfBounds);
    window.addEventListener("pf-overview-show-card", onShowCard);
    window.addEventListener("pf-overview-toggle-sold", onToggleSold);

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
      observer?.disconnect();
      window.removeEventListener(SALES_EVENT, onSell);
      window.removeEventListener("pf-overview-group-changed", onGroup);
      window.removeEventListener("pf-overview-pdf-bounds", onPdfBounds);
      window.removeEventListener("pf-overview-show-card", onShowCard);
      window.removeEventListener("pf-overview-toggle-sold", onToggleSold);
      window.clearTimeout(timer);
      window.clearTimeout(clampTimer);
      window.clearTimeout(integrityTimer);
      if (groupRaf) window.cancelAnimationFrame(groupRaf);
      stage?.querySelectorAll(".pf-live-overview-callouts").forEach((node) => node.remove());
      layer = null;
      stage?.classList.remove("pf-live-overview-ready");
    };
  }, [projectId, profile, storage]);

  return null;
}
