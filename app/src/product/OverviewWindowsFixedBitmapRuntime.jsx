import { getLiveOverviewCamera } from "./overviewCameraSession.js";
import { useEffect } from "react";
import { syncMasterplanHeader, removeMasterplanHeader, syncOverviewPaper } from "./overviewMasterplanHeader.js";

const BASE_WIDTH = 42000;
const BASE_HEIGHT = 29709;
const TILE_SIZE = 512;
const FIXED_LEVEL = 1800;
const SHARP_TILE_LIMIT = 6;
const SHARP_SETTLE_MS = 220;
const TILE_BASE = "/masterplan/generated/page-tiles/page-1";

function readRasterConfig(stage) {
  const tileBase = stage?.dataset?.overviewTileBase || TILE_BASE;
  const tileSize = Math.max(64, Number(stage?.dataset?.overviewTileSize) || TILE_SIZE);
  const tileVersion = stage?.dataset?.overviewTileVersion || "";
  const tileQuery = tileVersion ? `?v=${encodeURIComponent(tileVersion)}` : "";
  const baseWidth = Math.max(1, Number(stage?.dataset?.overviewBaseWidth) || BASE_WIDTH);
  const baseHeight = Math.max(1, Number(stage?.dataset?.overviewBaseHeight) || BASE_HEIGHT);
  const parsedLevels = String(stage?.dataset?.overviewLevels || "")
    .split(",")
    .map((n) => Number(n.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  const levelWidths = parsedLevels.length ? parsedLevels : [1800, 2625, 5250, 10500, 21000, 42000];
  return {
    tileBase,
    tileSize,
    tileQuery,
    baseWidth,
    baseHeight,
    levelWidths,
    fixedLevel: levelWidths[0] || FIXED_LEVEL,
    key: `${tileBase}|${tileSize}|${tileVersion}|${baseWidth}|${baseHeight}|${levelWidths.join(",")}`,
  };
}

function levelInfo(width, baseWidth = BASE_WIDTH, baseHeight = BASE_HEIGHT, tileSize = TILE_SIZE) {
  const height = Math.round(baseHeight * (width / baseWidth));
  return { width, height, cols: Math.ceil(width / tileSize), rows: Math.ceil(height / tileSize) };
}

function isWindows() {
  if (typeof navigator === "undefined") return false;
  const value = String(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || "").toLowerCase();
  return value.includes("win");
}

function sharpLevelForScale(scale, levelWidths) {
  const target = scale >= 12 ? 42000 : scale >= 5 ? 21000 : scale >= 2.2 ? 10500 : 0;
  if (!target) return 0;
  if (!levelWidths?.length) return target;
  const available = levelWidths.filter((w) => w <= target);
  return available.length ? available.at(-1) : levelWidths.at(-1);
}

export default function OverviewWindowsFixedBitmapRuntime() {
  useEffect(() => {
    if (!isWindows()) return undefined;

    let disposed = false;
    let stage = null;
    let activeConfigKey = "";
    let cfg = readRasterConfig(null);
    let canvas = null;
    let ctx = null;
    let observer = null;
    let resizeObserver = null;
    let bounds = null;
    let camera = { scale: 1, tx: 0, ty: 0 };
    let raf = 0;
    let settleTimer = 0;
    let sharpGeneration = 0;
    const bitmaps = new Map();
    const sharpBitmaps = new Map();
    const initialInfo = levelInfo(cfg.fixedLevel, cfg.baseWidth, cfg.baseHeight, cfg.tileSize);
    const totalTiles = initialInfo.cols * initialInfo.rows;

    const stats = {
      mode: "windows-fixed-bitmap-canvas",
      platform: "Windows",
      fixedLevel: cfg.fixedLevel,
      fixedUrlSet: true,
      bitmapCeiling: totalTiles,
      loadedTiles: 0,
      activeBitmaps: 0,
      fetchCount: 0,
      drawCount: 0,
      canvasCount: 1,
      failedTiles: 0,
      pdfRuntimeLoaded: false,
      iframeOpened: false,
      refetchOnCamera: false,
      sharpTileLimit: SHARP_TILE_LIMIT,
      sharpLevel: 0,
      sharpActiveBitmaps: 0,
      sharpFetchTotal: 0,
      sharpPending: 0,
    };
    window.__plotflowOverviewRuntime = stats;

    function publishBounds() {
      if (!stage) return null;
      const rect = { width: stage.clientWidth, height: stage.clientHeight };
      if (rect.width < 2 || rect.height < 2) return null;
      const fit = Math.min(rect.width / cfg.baseWidth, rect.height / cfg.baseHeight);
      const width = cfg.baseWidth * fit;
      const height = cfg.baseHeight * fit;
      const x = (rect.width - width) / 2;
      const y = (rect.height - height) / 2;
      bounds = { x, y, width, height, fit, rectWidth: rect.width, rectHeight: rect.height };
      stage.dataset.pfPdfX = String(x);
      stage.dataset.pfPdfY = String(y);
      stage.dataset.pfPdfWidth = String(width);
      stage.dataset.pfPdfHeight = String(height);
      stage.style.setProperty("--pf-pdf-x", `${x}px`);
      stage.style.setProperty("--pf-pdf-y", `${y}px`);
      stage.style.setProperty("--pf-pdf-width", `${width}px`);
      stage.style.setProperty("--pf-pdf-height", `${height}px`);
      window.dispatchEvent(new CustomEvent("pf-overview-pdf-bounds", { detail: { x, y, width, height } }));
      syncOverviewPaper(stage, bounds, camera);
      syncMasterplanHeader(stage, bounds, camera);
      return bounds;
    }

    function ensureCanvas() {
      if (!stage || canvas?.isConnected) return;
      canvas = document.createElement("canvas");
      canvas.className = "pf-overview-windows-fixed-bitmap-canvas";
      Object.assign(canvas.style, {
        position: "absolute",
        inset: "0",
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: "1",
        transform: "none",
        willChange: "auto",
      });
      ctx = canvas.getContext("2d", { alpha: true });
      stage.prepend(canvas);
      resizeCanvas();
    }

    function resizeCanvas() {
      if (!stage || !canvas || !ctx) return;
      const width = Math.max(1, Math.round(stage.clientWidth || 1));
      const height = Math.max(1, Math.round(stage.clientHeight || 1));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      publishBounds();
      if (raf) window.cancelAnimationFrame(raf);
      drawNow();
      scheduleSharpSettle();
    }

    function drawEntry(entry, levelWidth, overlap = 0) {
      if (!ctx || !canvas || !bounds) return;
      const level = levelInfo(levelWidth, cfg.baseWidth, cfg.baseHeight, cfg.tileSize);
      const levelScaleX = level.width / cfg.baseWidth;
      const levelScaleY = level.height / cfg.baseHeight;
      const tileLeft = entry.col * cfg.tileSize;
      const tileTop = entry.row * cfg.tileSize;
      const tileRight = Math.min(level.width, tileLeft + entry.bitmap.width);
      const tileBottom = Math.min(level.height, tileTop + entry.bitmap.height);
      const baseLeft = bounds.x + (tileLeft / levelScaleX) * bounds.fit;
      const baseTop = bounds.y + (tileTop / levelScaleY) * bounds.fit;
      const baseRight = bounds.x + (tileRight / levelScaleX) * bounds.fit;
      const baseBottom = bounds.y + (tileBottom / levelScaleY) * bounds.fit;
      const left = camera.tx + baseLeft * camera.scale;
      const top = camera.ty + baseTop * camera.scale;
      const right = camera.tx + baseRight * camera.scale;
      const bottom = camera.ty + baseBottom * camera.scale;
      if (right <= 0 || bottom <= 0 || left >= bounds.rectWidth || top >= bounds.rectHeight) return;
      ctx.drawImage(entry.bitmap, left, top, right - left + overlap, bottom - top + overlap);
    }

    function drawNow() {
      raf = 0;
      if (disposed || !ctx || !canvas || !bounds) return;
      ctx.setTransform(
        canvas.width / bounds.rectWidth,
        0,
        0,
        canvas.height / bounds.rectHeight,
        0,
        0
      );
      stats.geometryVersion = "canvas-coordinate-v2";
      stats.geometry = {
        cssWidth: bounds.rectWidth,
        cssHeight: bounds.rectHeight,
        bitmapWidth: canvas.width,
        bitmapHeight: canvas.height,
        pdfX: bounds.x,
        pdfY: bounds.y,
        pdfWidth: bounds.width,
        pdfHeight: bounds.height
      };
      stats.camera = { ...camera };
      ctx.clearRect(0, 0, bounds.rectWidth, bounds.rectHeight);
      ctx.save();
      ctx.beginPath();
      ctx.rect(camera.tx + bounds.x * camera.scale, camera.ty + bounds.y * camera.scale,
        bounds.width * camera.scale, bounds.height * camera.scale);
      ctx.clip();
      for (const entry of bitmaps.values()) drawEntry(entry, cfg.fixedLevel, 1);
      for (const entry of sharpBitmaps.values()) drawEntry(entry, entry.level, 0.5);
      ctx.restore();
      stats.drawCount += 1;
      stats.activeBitmaps = bitmaps.size;
      stats.sharpActiveBitmaps = sharpBitmaps.size;
    }

    function scheduleDraw() {
      if (raf) return;
      raf = window.requestAnimationFrame(drawNow);
    }

    function clearSharpBitmaps() {
      sharpGeneration += 1;
      for (const entry of sharpBitmaps.values()) entry.bitmap.close?.();
      sharpBitmaps.clear();
      stats.sharpActiveBitmaps = 0;
      stats.sharpPending = 0;
      stats.sharpLevel = 0;
    }

    function visibleSharpTiles(levelWidth) {
      if (!bounds || !canvas || camera.scale <= 0) return [];
      const level = levelInfo(levelWidth, cfg.baseWidth, cfg.baseHeight, cfg.tileSize);
      const leftBase = (((0 - camera.tx) / camera.scale) - bounds.x) / Math.max(bounds.fit, 0.000001);
      const topBase = (((0 - camera.ty) / camera.scale) - bounds.y) / Math.max(bounds.fit, 0.000001);
      const rightBase = (((bounds.rectWidth - camera.tx) / camera.scale) - bounds.x) / Math.max(bounds.fit, 0.000001);
      const bottomBase = (((bounds.rectHeight - camera.ty) / camera.scale) - bounds.y) / Math.max(bounds.fit, 0.000001);
      const minBaseX = Math.max(0, Math.min(cfg.baseWidth, Math.min(leftBase, rightBase)));
      const maxBaseX = Math.max(0, Math.min(cfg.baseWidth, Math.max(leftBase, rightBase)));
      const minBaseY = Math.max(0, Math.min(cfg.baseHeight, Math.min(topBase, bottomBase)));
      const maxBaseY = Math.max(0, Math.min(cfg.baseHeight, Math.max(topBase, bottomBase)));
      if (maxBaseX <= minBaseX || maxBaseY <= minBaseY) return [];
      const sx = level.width / cfg.baseWidth;
      const sy = level.height / cfg.baseHeight;
      const minCol = Math.max(0, Math.floor((minBaseX * sx) / cfg.tileSize));
      const maxCol = Math.min(level.cols - 1, Math.floor((maxBaseX * sx) / cfg.tileSize));
      const minRow = Math.max(0, Math.floor((minBaseY * sy) / cfg.tileSize));
      const maxRow = Math.min(level.rows - 1, Math.floor((maxBaseY * sy) / cfg.tileSize));
      const centerCol = ((minBaseX + maxBaseX) * 0.5 * sx) / cfg.tileSize;
      const centerRow = ((minBaseY + maxBaseY) * 0.5 * sy) / cfg.tileSize;
      const candidates = [];
      for (let row = minRow; row <= maxRow; row += 1) {
        for (let col = minCol; col <= maxCol; col += 1) {
          candidates.push({ col, row, distance: Math.hypot(col + 0.5 - centerCol, row + 0.5 - centerRow) });
        }
      }
      return candidates.sort((a, b) => a.distance - b.distance).slice(0, SHARP_TILE_LIMIT);
    }

    async function loadSharpForSettle() {
      if (disposed || !stage || !bounds) return;
      const level = sharpLevelForScale(camera.scale, cfg.levelWidths);
      if (!level) {
        clearSharpBitmaps();
        scheduleDraw();
        return;
      }
      const targets = visibleSharpTiles(level);
      if (!targets.length) return;
      const generation = ++sharpGeneration;
      const next = new Map();
      stats.sharpLevel = level;
      stats.sharpPending = targets.length;
      for (const target of targets) {
        if (disposed || generation !== sharpGeneration) break;
        try {
          stats.sharpFetchTotal += 1;
          const response = await fetch(`${cfg.tileBase}/${level}/${target.col}_${target.row}.webp${cfg.tileQuery}`, { cache: "force-cache" });
          if (!response.ok) throw new Error(`sharp tile ${response.status}`);
          const blob = await response.blob();
          const bitmap = await createImageBitmap(blob);
          if (disposed || generation !== sharpGeneration) {
            bitmap.close?.();
            break;
          }
          next.set(`${target.col}:${target.row}`, { bitmap, col: target.col, row: target.row, level });
          stats.sharpPending = Math.max(0, stats.sharpPending - 1);
        } catch (error) {
          stats.sharpPending = Math.max(0, stats.sharpPending - 1);
          console.debug("Windows sharp settle tile skipped", error);
        }
      }
      if (disposed || generation !== sharpGeneration) {
        for (const entry of next.values()) entry.bitmap.close?.();
        return;
      }
      for (const entry of sharpBitmaps.values()) entry.bitmap.close?.();
      sharpBitmaps.clear();
      for (const [key, entry] of next) sharpBitmaps.set(key, entry);
      stats.sharpActiveBitmaps = sharpBitmaps.size;
      stats.sharpPending = 0;
      scheduleDraw();
    }

    function scheduleSharpSettle() {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(loadSharpForSettle, SHARP_SETTLE_MS);
    }

    async function loadFixedBitmaps() {
      if (bitmaps.size || disposed) return;
      const targetCfg = cfg;
      const info = levelInfo(targetCfg.fixedLevel, targetCfg.baseWidth, targetCfg.baseHeight, targetCfg.tileSize);
      stats.bitmapCeiling = info.cols * info.rows;
      for (let row = 0; row < info.rows && !disposed && activeConfigKey === targetCfg.key; row += 1) {
        for (let col = 0; col < info.cols && !disposed && activeConfigKey === targetCfg.key; col += 1) {
          try {
            stats.fetchCount += 1;
            const response = await fetch(`${targetCfg.tileBase}/${targetCfg.fixedLevel}/${col}_${row}.webp${targetCfg.tileQuery}`, { cache: "force-cache" });
            if (!response.ok) throw new Error(`tile ${response.status}`);
            const blob = await response.blob();
            const bitmap = await createImageBitmap(blob);
            if (disposed || activeConfigKey !== targetCfg.key) {
              bitmap.close?.();
              return;
            }
            bitmaps.set(`${col}:${row}`, { bitmap, col, row });
            stats.loadedTiles = bitmaps.size;
            stats.activeBitmaps = bitmaps.size;
            scheduleDraw();
          } catch (error) {
            stats.failedTiles += 1;
            console.debug("Windows fixed bitmap tile skipped", error);
          }
        }
      }
      stage?.classList.add("pf-pdf-crisp-ready");
    }

    function onCamera(event) {
      const next = event.detail || {};
      if (!Number.isFinite(next.scale)) return;
      camera = { scale: next.scale, tx: next.tx || 0, ty: next.ty || 0 };
      syncOverviewPaper(stage, bounds, camera);
      syncMasterplanHeader(stage, bounds, camera);
      if (raf) window.cancelAnimationFrame(raf);
      drawNow();
      scheduleSharpSettle();
    }

    function detachStage() {
      resizeObserver?.disconnect();
      resizeObserver = null;
      window.removeEventListener("pf-overview-camera", onCamera);
      window.clearTimeout(settleTimer);
      settleTimer = 0;
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      clearSharpBitmaps();
      for (const entry of bitmaps.values()) entry.bitmap.close?.();
      bitmaps.clear();
      stats.activeBitmaps = 0;
      if (canvas) {
        canvas.width = 1;
        canvas.height = 1;
        canvas.remove();
      }
      canvas = null;
      ctx = null;
      if (stage) {
        removeMasterplanHeader(stage);
        stage.querySelector(":scope > .pf-overview-artboard-paper")?.remove();
        stage.classList.remove("pf-pdf-crisp-ready");
        delete stage.dataset.pfPdfX;
        delete stage.dataset.pfPdfY;
        delete stage.dataset.pfPdfWidth;
        delete stage.dataset.pfPdfHeight;
      }
      stage = null;
      activeConfigKey = "";
      bounds = null;
    }

    function attach(nextStage) {
      if (!nextStage || nextStage.dataset.overviewRenderMode !== "raster") return;
      const nextCfg = readRasterConfig(nextStage);
      if (stage === nextStage && canvas?.isConnected && activeConfigKey === nextCfg.key) return;
      detachStage();
      cfg = nextCfg;
      activeConfigKey = nextCfg.key;
      stats.fixedLevel = cfg.fixedLevel;
      stage = nextStage;
      camera = getLiveOverviewCamera(stage);
      ensureCanvas();
      publishBounds();
      window.addEventListener("pf-overview-camera", onCamera);
      resizeObserver = new ResizeObserver(resizeCanvas);
      resizeObserver.observe(stage);
      loadFixedBitmaps();
    }

    function sync() {
      const next = document.querySelector('.pf-masterplan-stage[data-overview-render-mode="raster"]');
      if (next) {
        attach(next);
        syncOverviewPaper(stage, bounds, camera);
        syncMasterplanHeader(stage, bounds, camera);
      } else if (stage) detachStage();
    }

    sync();
    observer = new MutationObserver(sync);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-overview-render-mode", "data-overview-group", "data-overview-project-id", "data-overview-tile-base", "data-overview-frame-url"],
    });

    return () => {
      disposed = true;
      observer?.disconnect();
      detachStage();
      delete window.__plotflowOverviewRuntime;
    };
  }, []);

  return null;
}
