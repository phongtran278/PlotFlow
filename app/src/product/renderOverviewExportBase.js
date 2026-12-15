import { t as uiText } from "../i18n/language.js";
import { MASTERPLAN_NATIVE, MASTERPLAN_HEADER_SOURCE_SHA256 } from "./overviewMasterplanHeader.js";

export async function renderOverviewExportBase(width) {
  const stage = typeof document?.querySelector === "function"
    ? document.querySelector('.pf-masterplan-stage[data-overview-render-mode="raster"]')
    : null;
  const manifestUrl = stage?.dataset?.overviewManifestUrl || "/masterplan/generated/manifest.json";
  const manifestResponse = await fetch(manifestUrl);
  if (!manifestResponse.ok) throw new Error(uiText("Không tải được manifest để xuất Overview."));
  const manifest = await manifestResponse.json();
  const tiles = manifest.pages?.["1"]?.tiles;
  const isVspDefault = manifestUrl.startsWith("/masterplan/generated/");
  if (isVspDefault && (manifest.nativeCoordinateSource?.pdfSha256 !== MASTERPLAN_HEADER_SOURCE_SHA256 ||
      tiles?.sourceWidth !== MASTERPLAN_NATIVE.width || tiles?.sourceHeight !== MASTERPLAN_NATIVE.height)) {
    throw new Error(uiText("Nguồn tile không khớp với Header Overview."));
  }
  const level = tiles.levels.find(item => item.width >= width) || tiles.levels.at(-1);
  if (!level) throw new Error(uiText("Thiếu mức tile cho độ phân giải xuất."));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round(width * tiles.sourceHeight / tiles.sourceWidth);
  const ctx = canvas.getContext("2d", { alpha: false });
  const x = col => Math.round(Math.min(col * level.tileSize, level.width) * width / level.width);
  const y = row => Math.round(Math.min(row * level.tileSize, level.height) * canvas.height / level.height);
  let cursor = 0;
  let failure;
  const abort = new AbortController();
  const tileCount = level.rows * level.cols;
  async function paintTiles() {
    while (!failure && cursor < tileCount) {
      const index = cursor++;
      const col = index % level.cols;
      const row = Math.floor(index / level.cols);
      try {
        const response = await fetch(`${tiles.base}/${level.width}/${col}_${row}.webp`, { signal: abort.signal });
        if (!response.ok) throw new Error(uiText("Không tải được tile {{1}}, {{2}} để xuất Overview.", col, row));
        const bitmap = await createImageBitmap(await response.blob());
        try {
          if (!failure) ctx.drawImage(bitmap, x(col), y(row), x(col + 1) - x(col), y(row + 1) - y(row));
        } finally {
          bitmap.close();
        }
      } catch (error) {
        if (!failure) {
          failure = error;
          abort.abort();
        }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, tileCount) }, paintTiles));
  if (failure) throw failure;
  return canvas;
}
