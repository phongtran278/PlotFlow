import { posterUnitCode, readPosterValue } from "../project/InventoryPoster.js";
import { detectOverviewCrop } from "./overviewAutoShapeCrop.js";
import { resolveUnitsAgainstIndex, normalizeUnitCode } from "../floorplan/unitCodeCompat.js";
import { mergeTlHyphenIndex } from "../floorplan/mergeTlHyphenIndex.js";
import { cropToPagePoints, matchPageCenter, buildNativeLotVectorIndex, resolveNativeLotVector } from "./overviewAutoShapeGeometry.js";

let defaultManifestPromise;
let nativeVectorsPromise;
function loadNativeLotVectors(expectedHash) {
  if (!expectedHash) throw Error("Native Masterplan required");
  if (!nativeVectorsPromise || nativeVectorsPromise.hash !== expectedHash) {
    const entry = { hash: expectedHash, promise: null };
    entry.promise = fetch("/masterplan/generated/native-lot-vectors.json?v=" + encodeURIComponent(expectedHash), {cache:"force-cache"})
      .then(r => { if (!r.ok) throw Error("Native lot vectors unavailable"); return r.json(); })
      .then(data => buildNativeLotVectorIndex(data, expectedHash))
      .catch(error => { if (nativeVectorsPromise === entry) nativeVectorsPromise = null; throw error; });
    nativeVectorsPromise = entry;
  }
  return nativeVectorsPromise.promise;
}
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

async function detectShapeFromRasterTiles(page, match, x, y, tileVersion, isCurrent, custom) {
  const tiles = page?.tiles;
  const level = tiles?.levels?.at(-1);
  if (!tiles?.base || !level) throw Error("Masterplan tiles unavailable");
  const width = Number(page.width);
  const height = Number(page.height);
  const halfW = custom ? 16 : 12;
  const halfH = custom ? 13 : 9;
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
  const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  if (!ctx) throw Error("Canvas unavailable");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, outW, outH);

  const query = tileVersion ? `?v=${encodeURIComponent(tileVersion)}` : "";
  const scaleX = outW / Math.max(1, px1 - px0);
  const scaleY = outH / Math.max(1, py1 - py0);

  try {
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
    const rawImageData = ctx.getImageData(0, 0, outW, outH);
    const result = await detectOverviewCrop(rawImageData, match, page, crop, {custom, isCurrent});
    return isCurrent() ? { result, crop } : null;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export async function detectOverviewShape(rawCode, isCurrent, inventoryId, sourceStage) {
  const code=normalizeUnitCode(rawCode);
  const stage = sourceStage;
  if (!stage || stage.dataset.overviewRenderMode !== "raster") throw Error("Overview source unavailable");
  const customManifestUrl = stage.dataset.overviewManifestUrl || "";
  const tileVersion = stage.dataset.overviewTileVersion || "";
  const tileBase = stage.dataset.overviewTileBase || "/masterplan/generated/page-tiles/page-1";
  const manifest = customManifestUrl ? await loadCustomManifest(customManifestUrl) : await loadDefaultManifest();
  if(!isCurrent()) return null;
  const page=manifest.pages["1"];
  const matches=resolveUnitsAgainstIndex([{unitCode:code}],manifest.index)[code]?.matches||[];
  let overrides={};
  try { overrides=JSON.parse(localStorage.getItem("plotflow-floorplan-overrides-v6")||"{}")||{}; } catch {}
  const index=Math.min(matches.length-1,Math.max(0,Math.trunc(Number(readPosterValue(overrides, posterUnitCode(inventoryId, code))?.selectedMatchIndex)||0)));
  const match=matches[index];
  if(!match || Number(match.pageNumber||1)!==1) throw Error("Unit not located");
  const {x,y} = matchPageCenter(match,page);
  const width=Number(page.width),height=Number(page.height);
  if (!customManifestUrl && !manifest.nativeCoordinateSource) throw Error("Native Masterplan required");
  if (page.tiles?.base !== tileBase ||
      (!customManifestUrl && stage.dataset.overviewBaseWidth && Number(stage.dataset.overviewBaseWidth) !== Number(page.tiles.sourceWidth || page.tiles.levels?.at(-1)?.width)) ||
      (!customManifestUrl && stage.dataset.overviewBaseHeight && Number(!customManifestUrl && stage.dataset.overviewBaseHeight) !== Number(page.tiles.sourceHeight || page.tiles.levels?.at(-1)?.height))) {
    throw Error("Overview tile source does not match index");
  }
  // Saigon Park uses the exact source PDF vector path; no raster guess if
  // the source cannot be matched uniquely. Other projects keep their raster path.
  if (!customManifestUrl) {
    const cells = await loadNativeLotVectors(manifest.nativeCoordinateSource.pdfSha256);
    if (!isCurrent()) return null;
    const points = resolveNativeLotVector(cells, match, page, manifest.index, code);
    if (!points) throw Error("No reliable vector boundary; use manual Highlight");
    return points;
  }
  // Custom Overview crops from the same tiles it displays.
  const detection = await detectShapeFromRasterTiles(page, match, x, y, tileVersion, isCurrent, Boolean(customManifestUrl));
  if (!detection) return null;
  if (!detection.result?.accepted) throw Error("No reliable closed boundary; use manual Highlight");
  const points = cropToPagePoints(detection.result.shape.points, detection.crop, { width, height });
  return points;
}

