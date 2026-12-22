import { OVERVIEW_CONNECTORS, readArtworkCoverage, visibleOverviewConnector } from "./overviewArtworkCoverage.js";
import { t as uiText } from "../i18n/language.js";
import { useEffect } from "react";
import { headerSpec, MASTERPLAN_NATIVE } from "./overviewMasterplanHeader.js";
import { renderOverviewExportBase } from "./renderOverviewExportBase.js";
import { toCanvas } from "html-to-image";
import { isRetiredOverviewLine } from "./overviewLegacyMarkup.js";
import * as pdfjsLib from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.mjs?url";

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

const MAX_EXPORT_WIDTH = 7000;

function imageFromDataUrl(dataUrl) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = dataUrl;
  });
}

function canvasBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Export canvas could not be encoded.")), type, quality);
  });
}

function download(url, filename) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  try {
    download(url, filename);
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1800);
  }
}

function currentStage() {
  return document.querySelector(".pf-masterplan-stage.has-real-pdf.has-callouts");
}

function currentToolbar() {
  return document.querySelector(".pf-overview-zoom-toolbar");
}

function groupPdfSource(group = "") {
  const normalized = String(group).toLowerCase();
  if (normalized.includes("giãn") || normalized.includes("gian")) return "/overview-masterplan/gian-xay.pdf";
  if (normalized.includes("thô") || normalized.includes("tho")) return "/overview-masterplan/xay-tho.pdf";
  return "/overview-masterplan/hoan-thien.pdf";
}

function currentPdfSource(stage) {
  const group = stage?.dataset?.overviewGroup || "";
  return stage?.dataset?.overviewPdfUrl
    || groupPdfSource(group)
    || stage?.querySelector?.(".pf-masterplan-pdf")?.getAttribute?.("src")
    || "";
}

function exportBounds(stage) {
  const x = Number(stage.dataset.pfPdfX);
  const y = Number(stage.dataset.pfPdfY);
  const width = Number(stage.dataset.pfPdfWidth);
  const height = Number(stage.dataset.pfPdfHeight);
  if ([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0) return { x, y, width, height };
  return { x: 0, y: 0, width: stage.clientWidth, height: stage.clientHeight };
}

async function renderSourcePdf(source, targetWidth) {
  const loadingTask = pdfjsLib.getDocument({ url: source, isEvalSupported: false, disableAutoFetch: true });
  const pdf = await loadingTask.promise;
  try {
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const scale = targetWidth / Math.max(1, base.width);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, background: "#fff", intent: "print" }).promise;
    page.cleanup?.();
    return canvas;
  } finally {
    await pdf.destroy?.();
  }
}

function isBackgroundNode(node) {
  const element = node instanceof Element ? node : null;
  if (!element) return false;
  if (isRetiredOverviewLine(element)) return true;
  return Boolean(element.closest(
    ".pf-overview-masterplan-header,.pf-overview-masterplan-frame,.pf-overview-windows-fixed-bitmap-canvas,.pf-overview-pdf-canvas,.pf-masterplan-pdf,.pf-overview-raster-viewport,.pf-overview-raster-tile-layer,.pf-overview-pdf-trim-frame,.pf-overview-guide-line,.pf-pen-screen-anchor-layer,.pf-live-callout-lines,.pf-overview-artboard-paper,.pf-callouts-leaving,.pf-lot-shape-source"
  ));
}

// html-to-image clones SVG viewBoxes into a foreignObject. In that path
// Chromium can interpret non-scaling strokes in viewBox units. Measure the
// live endpoints and paint the screen stroke once at output resolution.
function readConnectors(stage, bounds) {
  const rect = stage.getBoundingClientRect();
  const scaleX = rect.width / stage.clientWidth;
  const scaleY = rect.height / stage.clientHeight;
  const page = {
    x: rect.left + bounds.x * scaleX,
    y: rect.top + bounds.y * scaleY,
    width: bounds.width * scaleX,
    height: bounds.height * scaleY,
  };
  return [...stage.querySelectorAll(OVERVIEW_CONNECTORS)].flatMap(line => {
    const style = visibleOverviewConnector(line);
    const matrix = line.getScreenCTM();
    if (!style || !matrix) return [];
    const width = parseFloat(style.strokeWidth);
    const opacity = Number(style.opacity) * Number(style.strokeOpacity);
    const point = (x, y) => {
      const screen = new DOMPoint(x, y).matrixTransform(matrix);
      return [(screen.x - page.x) / page.width, (screen.y - page.y) / page.height];
    };
    return [{
      code: line.dataset.unitCode,
      points: line.tagName === "polyline" ? Array.from(line.points, p => point(p.x, p.y))
        : [point(line.x1.baseVal.value, line.y1.baseVal.value), point(line.x2.baseVal.value, line.y2.baseVal.value)],
      width: width / page.width,
      stroke: style.stroke,
      opacity,
      cap: style.strokeLinecap,
    }];
  });
}

function paintConnectors(ctx, connectors) {
  const { width, height } = ctx.canvas;
  ctx.save();
  for (const connector of connectors) {
    ctx.strokeStyle = connector.stroke;
    ctx.globalAlpha = connector.opacity;
    ctx.lineWidth = connector.width * width;
    ctx.lineCap = connector.cap;
    ctx.beginPath();
    const [first, ...rest] = connector.points;
    ctx.moveTo(first[0] * width, first[1] * height);
    for (const [x, y] of rest) ctx.lineTo(x * width, y * height);
    ctx.stroke();
  }
  ctx.restore();
}

async function captureComposite(stage, requestedWidth) {
  const bounds = exportBounds(stage);
  const targetWidth = Math.min(MAX_EXPORT_WIDTH, Math.max(1000, Math.round(Number(requestedWidth) || 4000)));
  const pixelRatio = targetWidth / Math.max(1, bounds.width);
  const group = stage.dataset.overviewGroup;
  const projectId = stage.dataset.overviewProjectId;
  const header = headerSpec(projectId, group);
  const frameUrl = stage.dataset.overviewFrameUrl || "";
  const hasRasterManifest = Boolean(stage.dataset.overviewManifestUrl || frameUrl);
  const connectors = readConnectors(stage, bounds);
  const [composite, headerImage, frameImage, overlay] = await Promise.all([
    header || hasRasterManifest || group === ALL_OVERVIEW_GROUP ? renderOverviewExportBase(targetWidth) : renderSourcePdf(currentPdfSource(stage), targetWidth),
    header ? imageFromDataUrl(header.src) : null,
    frameUrl ? imageFromDataUrl(frameUrl) : null,
    toCanvas(stage, {
      pixelRatio,
      filter: (node) => !isBackgroundNode(node),
      style: { background: "transparent", border: "0", boxShadow: "none", borderRadius: "0" },
    }),
  ]);
  if (stage.dataset.overviewGroup !== group || stage.dataset.overviewProjectId !== projectId || !stage.isConnected) {
    throw new Error("Overview changed during export. Please retry.");
  }

  const ctx = composite.getContext("2d", { alpha: false });
  if (headerImage) {
    const { x, y, width, height } = header.rect;
    const sx = composite.width / MASTERPLAN_NATIVE.width;
    const sy = composite.height / MASTERPLAN_NATIVE.height;
    const b = header.backing.rect;
    ctx.fillStyle = header.backing.color;
    ctx.fillRect(b.x * sx, b.y * sy, b.width * sx, b.height * sy);
    ctx.drawImage(headerImage, x * sx, y * sy, width * sx, height * sy);
  }
  if (frameImage) {
    ctx.drawImage(frameImage, 0, 0, composite.width, composite.height);
  }
  paintConnectors(ctx, connectors);
  const sx = overlay.width / Math.max(1, stage.clientWidth);
  const sy = overlay.height / Math.max(1, stage.clientHeight);
  ctx.drawImage(overlay, bounds.x * sx, bounds.y * sy, bounds.width * sx, bounds.height * sy,
    0, 0, composite.width, composite.height);
  overlay.width = 0;
  overlay.height = 0;
  return composite;
}

function readVectorSnapshot(stage) {
  const bounds = exportBounds(stage);
  const stageRect = stage.getBoundingClientRect();
  const scaleX = stageRect.width / stage.clientWidth;
  const scaleY = stageRect.height / stage.clientHeight;
  const page = {
    x: stageRect.left + bounds.x * scaleX,
    y: stageRect.top + bounds.y * scaleY,
    width: bounds.width * scaleX,
    height: bounds.height * scaleY,
  };
  const point = (x, y) => [(x - page.x) / page.width, (y - page.y) / page.height];
  const localRect = (rect) => {
    const [x, y] = point(rect.left, rect.top);
    return { x, y, width: rect.width / page.width, height: rect.height / page.height };
  };
  const hasArea = rect => rect.width > 0 && rect.height > 0;
  const isVisible = (node, style) => !node.closest(".pf-callouts-leaving") &&
    style.display !== "none" && style.visibility === "visible" && Number(style.opacity) > 0;

  const cards = [...stage.querySelectorAll(".pf-live-sales-callout")].flatMap(card => {
    const style = getComputedStyle(card);
    const rect = card.getBoundingClientRect();
    if (!isVisible(card, style) || !hasArea(rect)) return [];
    const box = (el, elStyle, fill) => ({
      ...localRect(el.getBoundingClientRect()),
      radius: (Number.parseFloat(elStyle.borderTopLeftRadius) || 0) *
        (el.getBoundingClientRect().width / Math.max(1, el.offsetWidth)) / page.width,
      fill,
    });
    const price = card.querySelector(".pf-sell-card-pricebox");
    const gradientTop = style.getPropertyValue("--pf-sell-card-gradient-top").trim();
    const gradientBottom = style.getPropertyValue("--pf-sell-card-gradient-bottom").trim();
    const cardColor = gradientTop || style.getPropertyValue("--pf-sell-card-color").trim()
      || style.getPropertyValue("--pf-v2-card-a").trim() || "#0a4842";
    const cardBox = box(card, style, cardColor);
    if (gradientTop && gradientBottom) cardBox.verticalGradient = [gradientTop, gradientBottom];
    const boxes = [cardBox];
    if (price && hasArea(price.getBoundingClientRect())) boxes.push(box(price, getComputedStyle(price), "#f7e4d3"));
    const lotBadge = card.querySelector(".pf-card-lot-number");
    if (lotBadge) boxes.push(box(lotBadge, getComputedStyle(lotBadge), "#fff"));
    const labels = card.querySelectorAll(".pf-sell-card-code, .pf-sell-card-lot-number, .pf-sell-card-specs > *, .pf-sell-card-pricebox > *");
    const text = [...labels].flatMap(element => {
      const computed = getComputedStyle(element);
      const range = document.createRange();
      if (element.classList.contains("pf-sell-card-code") && lotBadge) range.selectNode(element.lastChild);
      else range.selectNodeContents(element);
      const rect = range.getBoundingClientRect();
      if (!isVisible(element, computed) || !hasArea(rect)) return [];
      const raw = element.classList.contains("pf-sell-card-code") && lotBadge
        ? element.lastChild.textContent.trim() : element.textContent.trim();
      const value = computed.textTransform === "uppercase" ? raw.toLocaleUpperCase("vi") : raw;
      return value ? [{
        ...localRect(rect), value,
        size: Number.parseFloat(computed.fontSize) * (element.getBoundingClientRect().width / Math.max(1, element.offsetWidth)) / page.height,
        color: computed.color, bold: Number(computed.fontWeight) >= 600,
      }] : [];
    });
    const badge = card.querySelector(".pf-overview-vos-tag");
    const badgeRect = badge?.getBoundingClientRect();
    const vosTag = badgeRect && hasArea(badgeRect) && isVisible(badge, getComputedStyle(badge)) ? localRect(badgeRect) : null;
    return [{ boxes, text, vosTag }];
  });

  const colorOpacity = color => {
    const alpha = /rgba\([^)]*,\s*([\d.]+)\)$/.exec(color);
    return alpha ? Number(alpha[1]) : 1;
  };
  const shapes = [...stage.querySelectorAll(".pf-pen-shape, .pf-overview-markup-layer > rect, .pf-numbered-lot > line, .pf-numbered-lot > circle")].flatMap(node => {
    const style = getComputedStyle(node);
    const matrix = node.getScreenCTM();
    if (!matrix || !isVisible(node, style)) return [];
    const local = (x, y) => {
      const screen = new DOMPoint(x, y).matrixTransform(matrix);
      return point(screen.x, screen.y);
    };
    let points;
    const closed = node.tagName !== "line";
    const circle = node.tagName === "circle";
    if (node.tagName === "polygon") {
      points = Array.from(node.points, p => local(p.x, p.y));
    } else if (circle) {
      const { cx, cy, r } = node;
      const radius = r.baseVal.value;
      points = Array.from({ length: 32 }, (_, i) => {
        const angle = i * Math.PI / 16;
        return local(cx.baseVal.value + Math.cos(angle) * radius, cy.baseVal.value + Math.sin(angle) * radius);
      });
    } else if (closed) {
      const x = node.x.baseVal.value, y = node.y.baseVal.value;
      const right = x + node.width.baseVal.value, bottom = y + node.height.baseVal.value;
      points = [local(x, y), local(right, y), local(right, bottom), local(x, bottom)];
    } else {
      points = [local(node.x1.baseVal.value, node.y1.baseVal.value), local(node.x2.baseVal.value, node.y2.baseVal.value)];
    }
    return points.length >= 2 ? [{
      points, closed, width: (Number.parseFloat(style.strokeWidth) || 0) / page.width,
      fill: closed && style.fill !== "none" ? style.fill : null,
      stroke: style.stroke === "none" ? null : style.stroke,
      fillOpacity: Number(style.fillOpacity) * Number(style.opacity) * colorOpacity(style.fill),
      strokeOpacity: Number(style.strokeOpacity) * Number(style.opacity) * colorOpacity(style.stroke),
    }] : [];
  });

  for (const label of stage.querySelectorAll(".pf-numbered-lot > text")) {
    const rect = label.getBoundingClientRect();
    const style = getComputedStyle(label);
    const matrix = label.getScreenCTM();
    if (!matrix || !isVisible(label, style) || !hasArea(rect)) continue;
    cards.push({ boxes: [], text: [{
      ...localRect(rect), value: label.textContent, size: Number.parseFloat(style.fontSize) * Math.hypot(matrix.c, matrix.d) / page.height,
      color: "#fff", bold: true,
    }] });
  }
  return {
    header: headerSpec(stage.dataset.overviewProjectId, stage.dataset.overviewGroup),
    cards, shapes, connectors: readConnectors(stage, bounds),
  };
}

function exportPdfOffThread(snapshot) {
  const worker = new Worker(new URL("./overviewVectorPdf.worker.js", import.meta.url), { type: "module" });
  return new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.blob);
    worker.onerror = event => reject(new Error(event.message || "PDF worker failed."));
    worker.postMessage(snapshot);
  }).finally(() => worker.terminate());
}

function installResolutionControl() {
  const toolbar = currentToolbar();
  const pngButton = toolbar?.querySelector?.("[data-action='png']");
  if (!toolbar || !pngButton) return false;
  if (toolbar.querySelector("[data-png-width]")) return true;

  const label = document.createElement("label");
  label.className = "pf-png-resolution-control";
  label.hidden = true;
  label.innerHTML = `<input data-png-width type="hidden" value="4000">`;
  pngButton.after(label);
  return true;
}

export default function OverviewExportRuntime() {
  useEffect(() => {
    let observer = null;

    function syncResolutionControl() {
      installResolutionControl();
    }

    async function onClick(event) {
      const button = event.target.closest?.(".pf-overview-editor-toolbar [data-action='pdf'],.pf-overview-editor-toolbar [data-action='png']");
      if (!button) return;
      const stage = currentStage();
      if (!stage) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      if (stage.classList.contains("is-exporting-overview")) return;
      const action = button.dataset.action;
      const toolbar = currentToolbar();
      const fit = toolbar?.querySelector("[data-action='fit']");
      const targetWidth = Math.max(1000, Math.min(MAX_EXPORT_WIDTH, Number(toolbar?.querySelector("[data-png-width]")?.value || 4000)));
      const group = stage.dataset.overviewGroup === ALL_OVERVIEW_GROUP ? "Tat-ca"
        : String(stage.dataset.overviewGroup || "Overview").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");

      const exportMenu = document.querySelector(".pf-export-menu");
      const status = exportMenu?.querySelector("[data-overview-export-status]");
      const controls = exportMenu?.querySelectorAll("[data-export-proxy], [data-export-width-preset], [data-export-width-input]");
      const format = action.toUpperCase();
      controls?.forEach((control) => { control.disabled = true; });
      if (status) status.textContent = uiText("Đang xuất {{1}}…", format);
      button.disabled = true;
      window.dispatchEvent(new Event("pf-overview-clear-selection-request"));
      stage.classList.add("is-exporting-overview");
      try {
        fit?.click();
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const { numbered, total, connectors: missing } = readArtworkCoverage(stage);
        if (missing.length) {
          const message = uiText(numbered ? "{{1}}/{{2}} numbered lots. Missing: {{3}}. Check their positions before exporting."
            : "{{1}}/{{2}} connectors. Missing: {{3}}. Fix the missing connectors before exporting.",
            total - missing.length, total, missing.join(", "));
          if (status) status.textContent = message;
          else window.alert(message);
          return;
        }
        if (action === "png") {
          const composite = await captureComposite(stage, targetWidth);
          const blob = await canvasBlob(composite, "image/png");
          downloadBlob(blob, `PlotFlow-${group || "Overview"}-${composite.width}x${composite.height}.png`);
          if (status) status.textContent = uiText("Đã tạo PNG.");
          return;
        }

        const snapshot = readVectorSnapshot(stage);
        const pdfBlob = await exportPdfOffThread(snapshot);
        downloadBlob(pdfBlob, `PlotFlow-${group || "Overview"}-vector.pdf`);
        if (status) status.textContent = uiText("Đã tạo PDF.");
      } catch (error) {
        console.error(`Overview ${action.toUpperCase()} export failed`, error);
        const message = uiText("Không xuất được {{1}}. Hãy thử lại.", format);
        if (status) status.textContent = message;
        else window.alert(message);
      } finally {
        stage.classList.remove("is-exporting-overview");
        controls?.forEach((control) => { control.disabled = false; });
        button.disabled = false;
      }
    }

    syncResolutionControl();
    observer = new MutationObserver(syncResolutionControl);
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("click", onClick, true);

    return () => {
      observer?.disconnect();
      document.removeEventListener("click", onClick, true);
      document.querySelector("[data-png-width]")?.closest(".pf-png-resolution-control")?.remove();
    };
  }, []);

  return null;
}
import { ALL_OVERVIEW_GROUP } from "./overviewHandoverGroups.js";
