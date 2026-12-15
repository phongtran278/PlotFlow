import { getLiveOverviewCamera } from "./overviewCameraSession.js";
import { useEffect } from "react";
import { syncMasterplanHeader, removeMasterplanHeader, syncOverviewPaper } from "./overviewMasterplanHeader.js";
import { getMemoryProfile } from "../runtime/memoryProfile.js";

const BASE_WIDTH = 42000;
const BASE_HEIGHT = 29709;
const TILE_SIZE = 512;
const LEVEL_WIDTHS = [1800,2625,5250,10500,21000,42000];
const TILE_BASE = "/masterplan/generated/page-tiles/page-1";
const SETTLE_MS = 90;
const FIT_EPSILON = 0.02;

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
  const levelWidths = parsedLevels.length ? parsedLevels : LEVEL_WIDTHS;
  return {
    tileBase,
    tileSize,
    tileQuery,
    baseWidth,
    baseHeight,
    levelWidths,
    key: `${tileBase}|${tileSize}|${tileVersion}|${baseWidth}|${baseHeight}|${levelWidths.join(",")}`,
  };
}

function levelInfo(width, baseWidth = BASE_WIDTH, baseHeight = BASE_HEIGHT, tileSize = TILE_SIZE) {
  const height = Math.round(baseHeight * (width / baseWidth));
  return { width, height, cols: Math.ceil(width / tileSize), rows: Math.ceil(height / tileSize) };
}

function chooseLevel(displayWidthPx, levelWidths = LEVEL_WIDTHS) {
  return levelWidths.find((width) => width >= displayWidthPx * 0.82) || levelWidths.at(-1);
}

function tileKey(level, col, row) {
  return `${level}:${col}:${row}`;
}

function releaseImage(image) {
  if (!image) return;
  try { image.onload = null; image.onerror = null; } catch {}
  try { image.src = ""; } catch {}
  try { image.removeAttribute("src"); } catch {}
  try { image.remove(); } catch {}
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.loading = "eager";
    image.draggable = false;
    image.alt = "";
    image.onload = () => image.decode().then(() => resolve(image), () => resolve(image));
    image.onerror = () => reject(new Error(`Overview raster tile failed: ${url}`));
    image.src = url;
  });
}

export default function OverviewRasterRuntime() {
  useEffect(() => {
    const profile = getMemoryProfile();
    const windowsFixedLevel = profile.windows;
    let cfg = readRasterConfig(null);
    const maxDpr = windowsFixedLevel ? 1 : Math.max(1, Number(profile.overviewMaxDpr) || 1);
    const maxVisibleTiles = windowsFixedLevel
      ? levelInfo(cfg.levelWidths[0], cfg.baseWidth, cfg.baseHeight, cfg.tileSize).cols * levelInfo(cfg.levelWidths[0], cfg.baseWidth, cfg.baseHeight, cfg.tileSize).rows
      : Math.max(4, Number(profile.overviewTileTarget) || 8);
    const maxParallelLoads = windowsFixedLevel ? 2 : Math.max(1, Number(profile.overviewParallelLoads) || 1);

    let disposed = false;
    let stage = null;
    let activeConfigKey = "";
    let layer = null;
    let world = null;
    let basePreview = null;
    let observer = null;
    let resizeObserver = null;
    let settleTimer = 0;
    let renderEpoch = 0;
    let currentLevel = 0;
    let currentTileLimit = maxVisibleTiles;
    let camera = { scale: 1, tx: 0, ty: 0 };
    let bounds = null;
    const tiles = new Map();

    const stats = {
      mode: windowsFixedLevel ? "windows-fixed-lowres-raster" : "memory-first-raster",
      source: "prepared-masterplan-page-1",
      group: "",
      platform: profile.platform,
      windowsProfile: profile.windows,
      deviceMemoryGb: profile.deviceMemory,
      pdfRuntimeLoaded: false,
      iframeOpened: false,
      currentLevel: 0,
      activeTiles: 0,
      pendingTiles: 0,
      tileCeiling: maxVisibleTiles,
      parallelLoads: maxParallelLoads,
      maxDpr,
      loadedTiles: 0,
      releasedTiles: 0,
      failedTiles: 0,
      cameraTransformOnRaster: true,
      multiLevelOverlap: false,
      fitComplete: false,
      fixedLevel: windowsFixedLevel ? cfg.levelWidths[0] : null,
      fixedUrlSet: windowsFixedLevel,
    };
    window.__plotflowOverviewRuntime = stats;

    function isFitCamera() {
      return Math.abs(camera.scale - 1) <= FIT_EPSILON
        && Math.abs(camera.tx) <= 1
        && Math.abs(camera.ty) <= 1;
    }

    function updateStats() {
      const baseLevel = cfg.levelWidths[0];
      const baseInfo = levelInfo(baseLevel, cfg.baseWidth, cfg.baseHeight, cfg.tileSize);
      stats.group = stage?.dataset?.overviewGroup || "";
      stats.activeTiles = tiles.size;
      stats.currentLevel = currentLevel;
      stats.tileCeiling = currentTileLimit;
      stats.fitComplete = currentLevel === baseLevel
        ? Array.from(tiles.values()).filter((entry) => entry.level === baseLevel).length >= baseInfo.cols * baseInfo.rows
        : false;
      stats.multiLevelOverlap = new Set(Array.from(tiles.values()).map((entry) => entry.level)).size > 1;
    }

    function ensureLayer() {
      if (!stage || layer?.isConnected) return;
      layer = document.createElement("div");
      layer.className = "pf-overview-raster-viewport";
      Object.assign(layer.style, {
        position: "absolute",
        inset: "0",
        overflow: "hidden",
        pointerEvents: "none",
        zIndex: "1",
        contain: "strict",
      });
      world = document.createElement("div");
      Object.assign(world.style, { position: "absolute", inset: "0", transformOrigin: "0 0" });
      layer.append(world);
      stage.prepend(layer);
    }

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

    function allJobs(level) {
      const info = levelInfo(level, cfg.baseWidth, cfg.baseHeight, cfg.tileSize);
      const jobs = [];
      for (let row = 0; row < info.rows; row += 1) {
        for (let col = 0; col < info.cols; col += 1) jobs.push({ col, row, distance: 0 });
      }
      currentTileLimit = jobs.length;
      return jobs;
    }

    function visibleJobs(level) {
      if (windowsFixedLevel) return allJobs(cfg.levelWidths[0]);
      if (!bounds) return [];
      const info = levelInfo(level, cfg.baseWidth, cfg.baseHeight, cfg.tileSize);
      const scale = Math.max(0.0001, camera.scale);
      const worldLeft = (0 - camera.tx) / scale;
      const worldTop = (0 - camera.ty) / scale;
      const worldRight = (bounds.rectWidth - camera.tx) / scale;
      const worldBottom = (bounds.rectHeight - camera.ty) / scale;
      const sourceLeft = (worldLeft - bounds.x) / bounds.fit;
      const sourceTop = (worldTop - bounds.y) / bounds.fit;
      const sourceRight = (worldRight - bounds.x) / bounds.fit;
      const sourceBottom = (worldBottom - bounds.y) / bounds.fit;
      const sx0 = Math.max(0, Math.min(cfg.baseWidth, sourceLeft));
      const sy0 = Math.max(0, Math.min(cfg.baseHeight, sourceTop));
      const sx1 = Math.max(0, Math.min(cfg.baseWidth, sourceRight));
      const sy1 = Math.max(0, Math.min(cfg.baseHeight, sourceBottom));
      if (sx1 <= sx0 || sy1 <= sy0) return [];

      const levelScaleX = info.width / cfg.baseWidth;
      const levelScaleY = info.height / cfg.baseHeight;
      const firstCol = Math.max(0, Math.floor((sx0 * levelScaleX) / cfg.tileSize));
      const firstRow = Math.max(0, Math.floor((sy0 * levelScaleY) / cfg.tileSize));
      const lastCol = Math.min(info.cols - 1, Math.floor(((sx1 * levelScaleX) - 0.001) / cfg.tileSize));
      const lastRow = Math.min(info.rows - 1, Math.floor(((sy1 * levelScaleY) - 0.001) / cfg.tileSize));
      const centerCol = ((sx0 + sx1) * 0.5 * levelScaleX) / cfg.tileSize;
      const centerRow = ((sy0 + sy1) * 0.5 * levelScaleY) / cfg.tileSize;
      const jobs = [];

      for (let row = firstRow; row <= lastRow; row += 1) {
        for (let col = firstCol; col <= lastCol; col += 1) {
          jobs.push({ col, row, distance: Math.hypot(col - centerCol, row - centerRow) });
        }
      }
      jobs.sort((a, b) => a.distance - b.distance);

      const baseTileCount = info.cols * info.rows;
      const lowZoomBase = level === cfg.levelWidths[0] && camera.scale <= 1.05;
      currentTileLimit = lowZoomBase ? Math.max(maxVisibleTiles, baseTileCount) : maxVisibleTiles;
      return jobs.slice(0, currentTileLimit);
    }

    function positionTile(image, level, col, row) {
      if (!bounds || !image) return;
      const info = levelInfo(level, cfg.baseWidth, cfg.baseHeight, cfg.tileSize);
      const levelScaleX = info.width / cfg.baseWidth;
      const levelScaleY = info.height / cfg.baseHeight;
      const tileLeft = col * cfg.tileSize;
      const tileTop = row * cfg.tileSize;
      const tileRight = Math.min(info.width, tileLeft + cfg.tileSize);
      const tileBottom = Math.min(info.height, tileTop + cfg.tileSize);
      const baseLeft = bounds.x + (tileLeft / levelScaleX) * bounds.fit;
      const baseTop = bounds.y + (tileTop / levelScaleY) * bounds.fit;
      const baseRight = bounds.x + (tileRight / levelScaleX) * bounds.fit;
      const baseBottom = bounds.y + (tileBottom / levelScaleY) * bounds.fit;
      image.className = "pf-overview-raster-tile";
      Object.assign(image.style, {
        position: "absolute",
        left: `${baseLeft}px`,
        top: `${baseTop}px`,
        width: `${baseRight - baseLeft}px`,
        height: `${baseBottom - baseTop}px`,
        maxWidth: "none",
        pointerEvents: "none",
        userSelect: "none",
        display: "block",
        transform: "none",
        willChange: "auto",
      });
    }

    function positionBasePreview() {
      if (!basePreview || !bounds) return;
      Object.assign(basePreview.style, {
        left: `${bounds.x}px`, top: `${bounds.y}px`,
        width: `${bounds.width}px`, height: `${bounds.height}px`,
      });
    }

    function keepBasePreview() {
      if (basePreview || !world || !bounds) return;
      const level = cfg.levelWidths[0];
      const info = levelInfo(level, cfg.baseWidth, cfg.baseHeight, cfg.tileSize);
      const available = [...tiles.values()].filter(tile => tile.level === level);
      if (available.length < info.cols * info.rows) return;
      const canvas = document.createElement("canvas");
      canvas.width = info.width;
      canvas.height = info.height;
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) return;
      context.fillStyle = "#fff";
      context.fillRect(0, 0, info.width, info.height);
      for (const tile of available) context.drawImage(tile.image, tile.col * cfg.tileSize, tile.row * cfg.tileSize);
      canvas.className = "pf-overview-raster-fallback";
      canvas.style.position = "absolute";
      canvas.style.pointerEvents = "none";
      basePreview = canvas;
      positionBasePreview();
      world.prepend(canvas);
    }

    function repositionExistingTiles() {
      for (const entry of tiles.values()) positionTile(entry.image, entry.level, entry.col, entry.row);
    }

    function releaseAllTiles() {
      renderEpoch += 1;
      for (const entry of tiles.values()) releaseImage(entry.image);
      stats.releasedTiles += tiles.size;
      tiles.clear();
      stats.pendingTiles = 0;
      updateStats();
    }

    function releaseExcept(keep) {
      if (windowsFixedLevel) return;
      for (const [key, entry] of tiles) {
        if (keep.has(key)) continue;
        tiles.delete(key);
        releaseImage(entry.image);
        stats.releasedTiles += 1;
      }
      updateStats();
    }

    function releaseOtherLevels(level) {
      if (windowsFixedLevel) return;
      for (const [key, entry] of tiles) {
        if (entry.level === level) continue;
        tiles.delete(key);
        releaseImage(entry.image);
        stats.releasedTiles += 1;
      }
      updateStats();
    }

    async function refreshTiles() {
      if (!stage || !layer || !bounds || disposed) return;
      const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
      const nextLevel = windowsFixedLevel ? cfg.levelWidths[0] : chooseLevel(bounds.width * camera.scale * dpr, cfg.levelWidths);
      const jobs = visibleJobs(nextLevel);
      const keep = new Set(jobs.map((job) => tileKey(nextLevel, job.col, job.row)));
      const fitView = isFitCamera() && nextLevel === cfg.levelWidths[0];
      const lowZoomBase = nextLevel === cfg.levelWidths[0] && camera.scale <= 1.05;
      const changingLevel = nextLevel !== currentLevel;

      if (changingLevel) {
        currentLevel = nextLevel;
        updateStats();
      }

      // Remove obsolete tiles only from the incoming level.
      // Keep previous levels as visual fallback during transition.
      for (const [key, entry] of tiles) {
        if (entry.level !== nextLevel || keep.has(key)) continue;
        tiles.delete(key);
        releaseImage(entry.image);
        stats.releasedTiles += 1;
      }

      const oldTileCount = Array.from(tiles.values())
        .filter((entry) => entry.level !== nextLevel).length;

      const epoch = ++renderEpoch;
      const missing = jobs.filter((job) => !tiles.has(tileKey(nextLevel, job.col, job.row)));
      stats.pendingTiles = Math.min(missing.length, currentTileLimit);
      let cursor = 0;

      async function worker() {
        while (!disposed && epoch === renderEpoch) {
          const job = missing[cursor++];
          if (!job) return;
          const key = tileKey(nextLevel, job.col, job.row);
          let image = null;
          try {
            image = await loadImage(`${cfg.tileBase}/${nextLevel}/${job.col}_${job.row}.webp${cfg.tileQuery}`);
            if (disposed || epoch !== renderEpoch || !layer?.isConnected || !keep.has(key)) {
              releaseImage(image);
              stats.releasedTiles += 1;
              continue;
            }
            const transitionLimit = currentTileLimit + oldTileCount;
            if (tiles.size >= transitionLimit) {
              releaseImage(image);
              stats.releasedTiles += 1;
              continue;
            }
            positionTile(image, nextLevel, job.col, job.row);
            world.appendChild(image);
            tiles.set(key, { image, level: nextLevel, col: job.col, row: job.row });
            stats.loadedTiles += 1;
            updateStats();
          } catch (error) {
            stats.failedTiles += 1;
            console.debug("Overview raster tile skipped", error);
          }
        }
      }

      const parallelLoads = windowsFixedLevel
        ? Math.min(maxParallelLoads, Math.max(1, missing.length))
        : (fitView || lowZoomBase)
          ? Math.min(4, Math.max(1, missing.length))
          : Math.min(maxParallelLoads, Math.max(1, missing.length));
      await Promise.all(Array.from({ length: parallelLoads }, () => worker()));
      if (disposed || epoch !== renderEpoch) return;

      // Switch levels only after every requested visible tile is ready.
      const nextLevelReady = keep.size > 0
        && Array.from(keep).every((key) => tiles.has(key));

      if (nextLevelReady) {
        if (nextLevel === cfg.levelWidths[0]) keepBasePreview();
        releaseOtherLevels(nextLevel);
        releaseExcept(keep);
      }
      // Otherwise retain previous level tiles to prevent blank background.

      stats.pendingTiles = 0;
      repositionExistingTiles();
      updateStats();
      if (tiles.size) stage.classList.add("pf-pdf-crisp-ready");
    }

    function scheduleRefresh(delay = SETTLE_MS) {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(refreshTiles, delay);
    }

    function onCamera(event) {
      const next = event.detail || {};
      if (!Number.isFinite(next.scale)) return;
      camera = { scale: next.scale, tx: next.tx || 0, ty: next.ty || 0 };
      syncOverviewPaper(stage, bounds, camera);
      syncMasterplanHeader(stage, bounds, camera);
      if (world) world.style.transform = `translate3d(${camera.tx}px,${camera.ty}px,0) scale(${camera.scale})`;
      window.clearTimeout(settleTimer);
      if (!windowsFixedLevel && !next.dragging) scheduleRefresh(isFitCamera() ? 0 : SETTLE_MS);
    }

    function releaseAll() {
      window.clearTimeout(settleTimer);
      releaseAllTiles();
      layer?.remove();
      layer = null;
      world = null;
      if (basePreview) basePreview.width = 0;
      basePreview = null;
      currentLevel = 0;
      currentTileLimit = maxVisibleTiles;
      updateStats();
    }

    function detachStage() {
      resizeObserver?.disconnect();
      resizeObserver = null;
      window.removeEventListener("pf-overview-camera", onCamera);
      releaseAll();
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

    function onResize() {
      if (!stage) return;
      publishBounds();
      positionBasePreview();
      repositionExistingTiles();
      if (!windowsFixedLevel) scheduleRefresh(120);
    }

    function attach(nextStage) {
      if (!nextStage || nextStage.dataset.overviewRenderMode !== "raster") return;
      const nextCfg = readRasterConfig(nextStage);
      if (stage === nextStage && layer?.isConnected && activeConfigKey === nextCfg.key) return;
      detachStage();
      cfg = nextCfg;
      activeConfigKey = nextCfg.key;
      stats.source = nextStage.dataset.overviewRasterSource || "prepared-masterplan-page-1";
      stats.fixedLevel = windowsFixedLevel ? cfg.levelWidths[0] : null;
      stage = nextStage;
      camera = getLiveOverviewCamera(stage);
      ensureLayer();
      publishBounds();
      window.addEventListener("pf-overview-camera", onCamera);
      resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(stage);
      scheduleRefresh(0);
      updateStats();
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
