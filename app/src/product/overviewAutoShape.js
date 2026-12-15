import { posterUnitCode, readPosterValue } from "../project/InventoryPoster.js";
import { detectLotShapeFromImageData } from "../floorplan/autoLotShape.js";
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

/**
 * Narrow colored lots (e.g. Vịnh Tiên townhouses) have dark code text spanning almost the full
 * lot width, which splits the interior into tiny fragments during barrier flood-fill.
 * Inpainting the core of the known text box (inset heavily on the narrow axis so lot borders stay
 * intact) and lifting pixels matching the lot's solid fill color to near-white lets autoLotShape
 * recover exact lot boundaries across both narrow townhouses and colored villas.
 */
function preprocessLotCrop(imageData, textBox) {
  const { data, width: w, height: h } = imageData;
  const out = new Uint8ClampedArray(data);
  if (!textBox) return { data: out, width: w, height: h };
  const [tx0, ty0, tx1, ty1] = textBox;
  const tw = tx1 - tx0;
  const th = ty1 - ty0;
  if (!(tw > 1 && th > 1)) return { data: out, width: w, height: h };

  const padX = tw <= th ? tw * 0.28 : tw * 0.04;
  const padY = th < tw ? th * 0.28 : th * 0.04;
  const ix0 = Math.max(1, Math.floor(tx0 + padX));
  const iy0 = Math.max(1, Math.floor(ty0 + padY));
  const ix1 = Math.min(w - 2, Math.ceil(tx1 - padX));
  const iy1 = Math.min(h - 2, Math.ceil(ty1 - padY));

  const rs = [];
  const gs = [];
  const bs = [];
  for (let py = iy0; py <= iy1; py += 1) {
    for (let px = ix0; px <= ix1; px += 1) {
      const i = (py * w + px) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (0.2126 * r + 0.7152 * g + 0.0722 * b > 105) {
        rs.push(r);
        gs.push(g);
        bs.push(b);
      }
    }
  }
  if (rs.length < 8) return { data: out, width: w, height: h };
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length * 0.65);
  const fr = rs[mid];
  const fg = gs[mid];
  const fb = bs[mid];

  for (let py = iy0; py <= iy1; py += 1) {
    for (let px = ix0; px <= ix1; px += 1) {
      const i = (py * w + px) * 4;
      out[i] = fr;
      out[i + 1] = fg;
      out[i + 2] = fb;
    }
  }
  if (0.2126 * fr + 0.7152 * fg + 0.0722 * fb < 225) {
    for (let i = 0; i < out.length; i += 4) {
      if (Math.hypot(out[i] - fr, out[i + 1] - fg, out[i + 2] - fb) < 42) {
        out[i] = 248;
        out[i + 1] = 248;
        out[i + 2] = 248;
      }
    }
  }
  return { data: out, width: w, height: h };
}

async function detectShapeFromRasterTiles(page, match, x, y, tileVersion, isCurrent) {
  const tiles = page?.tiles;
  const level = tiles?.levels?.at(-1);
  if (!tiles?.base || !level) throw Error("Masterplan tiles unavailable");
  const width = Number(page.width);
  const height = Number(page.height);
  const halfW = 16;
  const halfH = 13;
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
  try {
    const rawImageData = ctx.getImageData(0, 0, outW, outH);
    const anchor = {
      x: (x - crop.x) / crop.w,
      y: (y - crop.y) / crop.h,
    };
    const textBox = match?.bbox
      ? [
          ((Number(match.bbox.x0) - crop.x) / crop.w) * outW,
          ((Number(match.bbox.y0) - crop.y) / crop.h) * outH,
          ((Number(match.bbox.x1) - crop.x) / crop.w) * outW,
          ((Number(match.bbox.y1) - crop.y) / crop.h) * outH,
        ]
      : [
          ((Number(match.x) - crop.x) / crop.w) * outW,
          ((height - Number(match.y) - Number(match.height) - crop.y) / crop.h) * outH,
          ((Number(match.x) + Number(match.width) - crop.x) / crop.w) * outW,
          ((height - Number(match.y) - crop.y) / crop.h) * outH,
        ];
    const preprocessed = preprocessLotCrop(rawImageData, textBox);
    let result = await detectLotShapeFromImageData(preprocessed, anchor);
    if (!result?.accepted && isCurrent()) {
      result = await detectLotShapeFromImageData(rawImageData, anchor);
    }
    return isCurrent() ? { result, crop } : null;
  } finally {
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
    detection = await detectShapeFromRasterTiles(page, match, x, y, stage?.dataset?.overviewTileVersion || "", isCurrent);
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
