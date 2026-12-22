import { readInventoryPosterMap } from "../project/InventoryPoster.js";
import { useEffect } from "react";
import { matchPageCenter } from "./overviewAutoShapeGeometry.js";
import { normalizeUnitCode, resolveUnitsAgainstIndex } from "../floorplan/unitCodeCompat.js";

const MANIFEST_URL = "/masterplan/generated/manifest.json?v=native-10427-v1";
const FLOORPLAN_OVERRIDE_KEY = "plotflow-floorplan-overrides-v6";

function readJson(key, fallback = {}) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value && typeof value === "object" && !Array.isArray(value) ? value : fallback;
  } catch { return fallback; }
}

function codesFromStage(stage) {
  return Array.from(stage?.querySelectorAll(".pf-live-sales-callout") || [])
    .map((card) => card.dataset.unitCode || card.querySelector(".pf-sell-card-code")?.textContent?.trim() || "")
    .filter(Boolean);
}

function anchorFor(stage, code) {
  return Array.from(stage.querySelectorAll(".pf-live-map-anchor")).find((anchor) =>
    (anchor.dataset.unitCode || anchor.textContent?.trim()) === code
  ) || null;
}

function lineFor(stage, code) {
  return Array.from(stage.querySelectorAll(".pf-live-callout-lines line")).find((line) => line.dataset?.unitCode === code) || null;
}

function markUnresolved(anchor, line, rawCode) {
  if (!anchor) return;
  if (anchor.dataset.saved === "1" || anchor.dataset.pfShapeFallback) return;
  anchor.dataset.located = "0";
  anchor.dataset.anchorMode = "needs-placement";
  anchor.title = `${rawCode} · Needs placement`;
  if (line) {
    line.style.opacity = "";
    line.classList.add("pf-connector-needs-placement");
  }
}

export default function OverviewDetailLocatorBridge() {
  useEffect(() => {
    let disposed = false;
    let observer = null;
    let timer = 0;
    const manifestCache = new Map();
    let lastSignature = "";

    function loadManifest(manifestUrl) {
      if (!manifestCache.has(manifestUrl)) {
        const promise = fetch(manifestUrl, { cache: "no-store" })
          .then((response) => {
            if (!response.ok) throw new Error(`Overview manifest unavailable (${response.status})`);
            return response.json();
          })
          .catch((error) => {
            manifestCache.delete(manifestUrl);
            throw error;
          });
        manifestCache.set(manifestUrl, promise);
      }
      return manifestCache.get(manifestUrl);
    }

    async function sync(force = false) {
      if (disposed) return;
      const stage = document.querySelector(".pf-masterplan-stage.has-real-pdf.has-callouts");
      if (!stage) return;
      const layer = stage.querySelector(".pf-live-overview-callouts:not(.pf-callouts-leaving)");
      if (!layer || layer.dataset.overviewInventory !== stage.dataset.overviewInventory
        || layer.dataset.overviewGroup !== stage.dataset.overviewGroup) return;
      const codes = codesFromStage(layer);
      if (!codes.length) return;

      const manifestUrl = stage.dataset.overviewManifestUrl || MANIFEST_URL;
      const overrides = readInventoryPosterMap(readJson(FLOORPLAN_OVERRIDE_KEY, {}), stage.dataset.overviewInventory);
      const signature = JSON.stringify({
        manifestUrl,
        group: stage.dataset.overviewGroup || "",
        inventory: stage.dataset.overviewInventory || "",
        codes: codes.map((code) => [normalizeUnitCode(code), overrides[normalizeUnitCode(code)]?.selectedMatchIndex ?? 0]),
      });
      if (!force && signature === lastSignature && stage.dataset.pfDetailLocatorBridge === "1") return;

      try {
        const manifest = await loadManifest(manifestUrl);
        if (disposed || !layer.isConnected || layer.dataset.overviewGroup !== stage.dataset.overviewGroup
          || layer.dataset.overviewInventory !== stage.dataset.overviewInventory) return;
        const page = manifest?.pages?.["1"] || manifest?.pages?.[1];
        const pageWidth = Number(page?.width || 0);
        const pageHeight = Number(page?.height || 0);
        const index = manifest?.index || {};
        if (!(pageWidth > 0 && pageHeight > 0)) throw new Error("Overview manifest page geometry missing");

        const resolutions = resolveUnitsAgainstIndex(codes.map((unitCode) => ({ unitCode })), index);
        let located = 0;
        let ambiguous = 0;
        let unresolved = 0;

        for (const rawCode of codes) {
          const code = normalizeUnitCode(rawCode);
          const resolution = resolutions[code];
          const matches = Array.isArray(resolution?.matches) ? resolution.matches : [];
          const override = overrides[code] || {};
          const requestedIndex = Math.max(0, Number(override.selectedMatchIndex) || 0);
          const selectedIndex = matches.length ? Math.min(requestedIndex, matches.length - 1) : -1;
          const match = selectedIndex >= 0 ? matches[selectedIndex] : null;
          const anchor = anchorFor(layer, rawCode);
          const line = lineFor(layer, rawCode);

          if (!anchor || !match) {
            markUnresolved(anchor, line, rawCode);
            unresolved += 1;
            continue;
          }

          let center;
          try { center = matchPageCenter(match,page); } catch {
            markUnresolved(anchor,line,rawCode);
            unresolved += 1;
            continue;
          }
          const parent = anchor.offsetParent || anchor.parentElement;
          const css = getComputedStyle(parent);
          const overlayW = parseFloat(css.width) || stage.clientWidth;
          const overlayH = parseFloat(css.height) || stage.clientHeight;

          const pdfX = Number(stage.dataset.pfPdfX);
          const pdfY = Number(stage.dataset.pfPdfY);
          const pdfW = Number(stage.dataset.pfPdfWidth);
          const pdfH = Number(stage.dataset.pfPdfHeight);

          const u = center.x / pageWidth;
          const v = center.y / pageHeight;

          const valid = [pdfX, pdfY, pdfW, pdfH].every(Number.isFinite)
            && pdfW > 0 && pdfH > 0;

          const x = valid
            ? (pdfX + u * pdfW) / overlayW * 100
            : u * 100;

          const y = valid
            ? (pdfY + v * pdfH) / overlayH * 100
            : v * 100;

          anchor.dataset.pfAutoDetectedX = String(x);
          anchor.dataset.pfAutoDetectedY = String(y);
          anchor.dataset.pfAutoDetectedSource = "prepared-manifest";

          if (anchor.dataset.saved === "1") {
            located += 1;
            continue;
          }

          delete anchor.dataset.pfShapeFallback;
          anchor.style.left = `${x}%`;
          anchor.style.top = `${y}%`;
          anchor.dataset.located = "1";
          anchor.dataset.anchorMode = "prepared-manifest";
          anchor.dataset.selectedMatchIndex = String(selectedIndex);
          anchor.dataset.matchCount = String(matches.length);
          anchor.dataset.pageNumber = String(match.pageNumber || 1);
          anchor.title = `${rawCode} · ${stage.dataset.overviewGroup || "Overview"} · candidate ${selectedIndex + 1}/${matches.length}`;

          if (line) {
            line.classList.remove("pf-connector-needs-placement");
            line.setAttribute("x2", String(x));
            line.setAttribute("y2", String(y));
            line.style.opacity = "";
          }
          located += 1;
          if (matches.length > 1) ambiguous += 1;
        }

        stage.dataset.pfDetailLocatorBridge = "1";
        stage.dataset.pfLocatorSource = "prepared-manifest-compatible";
        lastSignature = signature;
        window.__plotflowOverviewLocator = {
          mode: "prepared-manifest-compatible",
          pdfOpened: false,
          count: codes.length,
          located,
          ambiguous,
          unresolved,
        };
        window.dispatchEvent(new CustomEvent("pf-overview-live-units-ready", {
          detail: { count: codes.length, located, ambiguous, unresolved, source: "prepared-manifest-compatible", anchorMode: "prepared-manifest" },
        }));
      } catch (error) {
        console.warn("Overview prepared locator unavailable", error);
      }
    }

    function schedule(force = false) {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => sync(force), 80);
    }

    function resetAndSchedule() {
      const stage = document.querySelector(".pf-masterplan-stage.has-real-pdf.has-callouts");
      if (stage) delete stage.dataset.pfDetailLocatorBridge;
      lastSignature = "";
      schedule(true);
    }

    observer = new MutationObserver((records) => {
      const relevant = records.some((record) => Array.from(record.addedNodes || []).some((node) =>
        node instanceof Element && (node.matches?.(".pf-live-overview-callouts") || node.querySelector?.(".pf-live-overview-callouts"))
      ));
      if (relevant) schedule(true);
    });
    observer.observe(document.body, { childList: true, subtree: true });

    window.addEventListener("plotflow-floorplan-locator-updated", resetAndSchedule);
    window.addEventListener("pf-overview-group-changed", resetAndSchedule);
    window.addEventListener("pf-overview-pdf-bounds", resetAndSchedule);
    window.addEventListener("plotflow-overview-sell-units", resetAndSchedule);
    schedule(true);

    return () => {
      disposed = true;
      observer?.disconnect();
      window.clearTimeout(timer);
      window.removeEventListener("plotflow-floorplan-locator-updated", resetAndSchedule);
      window.removeEventListener("pf-overview-group-changed", resetAndSchedule);
      window.removeEventListener("pf-overview-pdf-bounds", resetAndSchedule);
      window.removeEventListener("plotflow-overview-sell-units", resetAndSchedule);
      delete window.__plotflowOverviewLocator;
    };
  }, []);

  return null;
}

