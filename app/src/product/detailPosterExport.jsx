import { resolveVgpPolicy, readVgpUnitSettings } from "../components/vgpDetailCatalog.js";
import { createRoot } from "react-dom/client";
import { loadPolicyImageForExport } from "../components/PolicyImageOverlay.jsx";
import PosterCanvas from "../components/PosterCanvas";
import { assetLibrary } from "../data/assetLibrary";
import {
  amenityCatalog,
  badgeCatalog,
  houseCatalog,
  logoCatalog,
  pinAssets,
} from "../data/assetCatalog";
import { normalizeUnitCode } from "../floorplan/pdfLocator";
import { t as uiText } from "../i18n/language.js";

const ARTWORK_VERSION_MAX_BYTES = 8 * 1024 * 1024;

export function getAssetsForUnit(unit, floorplanImages = {}, assignment = {}) {
  if (!unit?.unitCode) {
    return { houseImage: null, floorplanImage: null, amenity1Image: null, amenity2Image: null, logoImage: null, badges: [], pin3D: null, pin2D: pinAssets.pin2D };
  }
  const code = normalizeUnitCode(unit.unitCode);
  const house = houseCatalog.find((item) => item.id === assignment.houseId);
  const amenity1 = amenityCatalog.find((item) => item.id === assignment.amenity1Id);
  const amenity2 = amenityCatalog.find((item) => item.id === assignment.amenity2Id);
  const logo = logoCatalog.find((item) => item.id === assignment.logoId);
  const badges = (assignment.badges || []).map((id) => badgeCatalog.find((item) => item.id === id)).filter(Boolean);
  return {
    houseImage: house?.src ?? (unit.houseModel ? assetLibrary.houses[unit.houseModel] : null) ?? null,
    floorplanImage: floorplanImages[code] ?? (unit.floorplan ? assetLibrary.floorplans[unit.floorplan] : null) ?? null,
    amenity1Image: amenity1?.src ?? (unit.amenity1 ? assetLibrary.amenities[unit.amenity1] : null) ?? null,
    amenity2Image: amenity2?.src ?? (unit.amenity2 ? assetLibrary.amenities[unit.amenity2] : null) ?? null,
    logoImage: logo?.src ?? null,
    badges,
    pin3D: assignment.pin3DVisible ? pinAssets.pin3D : null,
    pin2D: pinAssets.pin2D,
  };
}

function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function waitTwoFrames() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

async function waitForImages(container) {
  const images = Array.from(container.querySelectorAll("img"));
  await Promise.all(images.map((img) => {
    if (img.complete) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => resolve();
      img.addEventListener("load", done, { once: true });
      img.addEventListener("error", done, { once: true });
    });
  }));
}

function encodeDetailPng(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error(uiText("Xuất PNG thất bại."))), "image/png");
  });
}

async function renderUnitToCanvas(projectId, unit, floorplanImages, assignment, lotOverlay, exportScale, reusable) {
  const { toCanvas, getFontEmbedCSS } = await import("html-to-image");
  const { getProjectById } = await import("./projectCatalog.js");
  const isVgpBlue = getProjectById(projectId)?.profile?.detail?.template === "vgp-blue";
  const savedPolicyId = isVgpBlue ? readVgpUnitSettings(unit.posterCode || unit.unitCode).policyId : null;
  const policyExportImage = isVgpBlue && savedPolicyId != null && !resolveVgpPolicy(savedPolicyId) ? null : await loadPolicyImageForExport(unit.handover, {
    vgpPolicy: resolveVgpPolicy(savedPolicyId),
    fallbackToDefault: isVgpBlue && savedPolicyId == null,
  });
  reusable.policyPreviewOnly ||= policyExportImage?.previewOnly === true;
  const exportHost = document.createElement("div");
  Object.assign(exportHost.style, {
    position: "fixed", left: "-100000px", top: "0", width: "1080px", height: "1920px",
    overflow: "visible", pointerEvents: "none", opacity: "1", zIndex: "-9999",
  });
  document.body.appendChild(exportHost);
  const root = createRoot(exportHost);

  try {
    root.render(
      <PosterCanvas
        projectId={projectId}
        unit={unit}
        assets={getAssetsForUnit(unit, floorplanImages, assignment)}
        lotOverlay={lotOverlay}
        isEditing={false}
        previewZoom={1}
        exportMode
        policyExportImage={policyExportImage}
      />
    );
    await waitTwoFrames();
    exportHost.querySelectorAll("img[loading=lazy]").forEach(image => { image.loading = "eager"; });
    await Promise.all([waitForImages(exportHost), document.fonts?.ready]);
    await waitTwoFrames();
    const posterNode = exportHost.querySelector(".poster-canvas");
    if (!posterNode) throw new Error(uiText("Không tìm thấy PosterCanvas của {{1}}.", unit.unitCode));
    const scale = Math.max(1, Math.min(5, Number(exportScale) || 1));
    reusable.fontEmbedCSS ??= getFontEmbedCSS(posterNode);
    return await toCanvas(posterNode, {
      width: 1080,
      height: 1920,
      canvasWidth: 1080 * scale,
      canvasHeight: 1920 * scale,
      pixelRatio: 1,
      fontEmbedCSS: await reusable.fontEmbedCSS,
      backgroundColor: isVgpBlue ? "#0069b4" : "#087665",
      style: { transform: "none", margin: "0", boxShadow: "none", borderRadius: "0" },
    });
  } finally {
    root.unmount();
    exportHost.remove();
  }
}

export async function renderArtworkVersionBlob({ projectId, unit, assignment, floorplanForExport }) {
  const { images, overlay } = await floorplanForExport(unit, 3);
  const canvas = await renderUnitToCanvas(projectId, unit, images, assignment, overlay, 3, {});
  let smaller;
  try {
    let blob = await encodeDetailPng(canvas);
    if (blob.size <= ARTWORK_VERSION_MAX_BYTES) return blob;
    smaller = document.createElement("canvas");
    for (const scale of [2, 1]) {
      smaller.width = 1080 * scale;
      smaller.height = 1920 * scale;
      const context = smaller.getContext("2d");
      context.imageSmoothingQuality = "high";
      context.drawImage(canvas, 0, 0, smaller.width, smaller.height);
      blob = await encodeDetailPng(smaller);
      if (blob.size <= ARTWORK_VERSION_MAX_BYTES) return blob;
    }
    return blob;
  } finally {
    canvas.width = 0;
    if (smaller) smaller.width = 0;
  }
}

export async function exportDetailPngBatch({
  projectId,
  targets,
  exportScale,
  manifest,
  assignmentForExport,
  floorplanForExport,
  onProgress,
  onMessage,
}) {
  const total = targets.length;
  const zip = total > 1 ? new (await import("jszip")).default() : null;
  const reusable = {};
  for (const [index, unit] of targets.entries()) {
    onProgress({ current: index + 1, total });
    onMessage(uiText("Đang xuất {{1}}/{{2}} · {{3}}", index + 1, total, unit.unitCode));
    const assignment = assignmentForExport(unit, manifest);
    const { images, overlay } = await floorplanForExport(unit, exportScale);
    const filename = `${unit.unitCode}.png`;
    const canvas = await renderUnitToCanvas(projectId, unit, images, assignment, overlay, exportScale, reusable);
    const blob = await encodeDetailPng(canvas).finally(() => { canvas.width = 0; });
    if (zip) zip.file(filename, blob);
    else {
      downloadBlob(blob, filename);
      onMessage(uiText("Đã xuất {{1}}", filename));
    }
  }
  if (zip) {
    onMessage(uiText("Đang đóng gói ZIP…"));
    const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
    downloadBlob(blob, `PlotFlow_Export_${total}_Units.zip`);
    onMessage(uiText("Đã xuất {{1}} PNG", total));
  }
  if (reusable.policyPreviewOnly) {
    onMessage(current => current + " " + uiText("Ảnh chính sách đang dùng bản xem trước. Tải lại ảnh gốc trên trình duyệt này để xuất nét hơn."));
  }
}
