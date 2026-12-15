import { posterUnitCode, readPosterValue } from "../project/InventoryPoster.js";
import { detectLotShape } from "../floorplan/autoLotShape.js";
import { detectNativeLotShape } from "../floorplan/detectNativeLotShape.js";
import { resolveUnitsAgainstIndex, normalizeUnitCode } from "../floorplan/unitCodeCompat.js";
import { mergeTlHyphenIndex } from "../floorplan/mergeTlHyphenIndex.js";
import { cropToPagePoints } from "./overviewAutoShapeGeometry.js";

let defaultManifestPromise;
const customManifestCache = new Map();

function loadDefaultManifest() {
  if (!defaultManifestPromise) defaultManifestPromise=Promise.all(["/masterplan/generated/manifest.json?v=native-10427-v1","/masterplan/generated/tl-hyphen-index.json"].map(async url=>{
    const r=await fetch(url,{cache:"no-store"});
    if(!r.ok) throw Error("Masterplan manifest unavailable");
    return r.json();
  })).then(([m,t])=>mergeTlHyphenIndex(m,t)).catch(e=>{defaultManifestPromise=null;throw e;});
  return defaultManifestPromise;
}

function loadCustomManifest(url) {
  if (!customManifestCache.has(url)) {
    const promise = fetch(url, { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw Error("Masterplan manifest unavailable");
        return r.json();
      })
      .catch((e) => {
        customManifestCache.delete(url);
        throw e;
      });
    customManifestCache.set(url, promise);
  }
  return customManifestCache.get(url);
}

async function detectShapeFromRasterTiles(manifest, page, x, y, tileVersion, isCurrent) {
  const tiles = page?.tiles;
  const level = tiles?.levels?.at(-1);
  if (!tiles?.base || !level) throw Error("Masterplan tiles unavailable");
  const width = Number(page.width);
  const height = Number(page.height);
  const halfW = 18;
  const halfH = 14;
  const left = Math.max(0, x - halfW);
  const top = Math.max(0, y - halfH);
  const crop = {
    x: left,
    y: top,
    w: Math.min(width, x + halfW) - left,
    h: Math.min(height, y + halfH) - top,
  };
  const sx = level.width / width;
  const sy = level.height / height;
  const px0 = crop.x * sx;
  const py0 = crop.y * sy;
  const px1 = (crop.x + crop.w) * sx;
  const py1 = (crop.y + crop.h) * sy;
  const tileSize = Number(level.tileSize || tiles.tileSize || 512);
  const minCol = Math.max(0, Math.floor(px0 / tileSize));
  const maxCol = Math.min(level.cols - 1, Math.floor((px1 - 0.001) / tileSize));
  const minRow = Math.max(0, Math.floor(py0 / tileSize));
  const maxRow = Math.min(level.rows - 1, Math.floor((py1 - 0.001) / tileSize));

  const outW = 720;
  const outH = Math.max(64, Math.round(outW * (crop.h / crop.w)));
  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outW, outH);

  const query = tileVersion ? `?v=${encodeURIComponent(tileVersion)}` : "";
  const scaleX = outW / Math.max(1, px1 - px0);
  const scaleY = outH / Math.max(1, py1 - py0);

  for (let row = minRow; row <= maxRow; row += 1) {
    for (let col = minCol; col <= maxCol; col += 1) {
      if (!isCurrent()) return null;
      const resp = await fetch(`${tiles.base}/${level.width}/${col}_${row}.webp${query}`, { cache: "force-cache" });
      if (!resp.ok) throw Error(`Tile ${col}_${row} unavailable`);
      const bitmap = await createImageBitmap(await resp.blob());
      try {
        const dx = (col * tileSize - px0) * scaleX;
        const dy = (row * tileSize - py0) * scaleY;
        ctx.drawImage(bitmap, dx, dy, bitmap.width * scaleX, bitmap.height * scaleY);
      } finally {
        bitmap.close?.();
      }
    }
  }
  if (!isCurrent()) return null;
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw Error("Lot crop unavailable");
  const dataUrl = URL.createObjectURL(blob);
  try {
    const result = await detectLotShape(dataUrl, {
      x: (x - crop.x) / crop.w,
      y: (y - crop.y) / crop.h,
    });
    return isCurrent() ? { result, crop } : null;
  } finally {
    URL.revokeObjectURL(dataUrl);
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function detectOverviewShape(rawCode, isCurrent, inventoryId) {
  const code=normalizeUnitCode(rawCode);
  const stage = typeof document?.querySelector === "function"
    ? document.querySelector('.pf-masterplan-stage[data-overview-render-mode="raster"]')
    : null;
  const customManifestUrl = stage?.dataset?.overviewManifestUrl || "";
  const manifest = customManifestUrl ? await loadCustomManifest(customManifestUrl) : await loadDefaultManifest();
  if(!isCurrent()) return null;
  const page=manifest.pages["1"];
  const matches=resolveUnitsAgainstIndex([{unitCode:code}],manifest.index)[code]?.matches||[];
  let overrides={};
  try { overrides=JSON.parse(localStorage.getItem("plotflow-floorplan-overrides-v6")||"{}")||{}; } catch {}
  const index=Math.min(matches.length-1,Math.max(0,Math.trunc(Number(readPosterValue(overrides, posterUnitCode(inventoryId, code))?.selectedMatchIndex)||0)));
  const match=matches[index];
  if(!match || Number(match.pageNumber||1)!==1) throw Error("Unit not located");
  const x=match.bbox?(Number(match.bbox.x0)+Number(match.bbox.x1))/2:Number(match.x)+Number(match.width)/2;
  const y=match.bbox?(Number(match.bbox.y0)+Number(match.bbox.y1))/2:Number(page.height)-Number(match.y)-Number(match.height)/2;
  const width=Number(page.width),height=Number(page.height);

  let detection;
  if (customManifestUrl) {
    detection = await detectShapeFromRasterTiles(manifest, page, x, y, stage?.dataset?.overviewTileVersion || "", isCurrent);
  } else {
    if(!manifest.nativeCoordinateSource) throw Error("Native Masterplan required");
    detection = await detectNativeLotShape({
      __plotflowPrepared: true, pageNumber: 1, width, height, scale: 1, anchorX: x, anchorY: y, unitCode: code,
    }, isCurrent);
  }
  if (!detection) return null;
  if (!detection.result.accepted) throw Error("No reliable closed boundary; use manual Highlight");
  return cropToPagePoints(detection.result.shape.points, detection.crop, { width, height });
}
