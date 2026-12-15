import { getActiveProjectStorage } from "../project/ProjectStorage.js";
import { readPosterValue } from "../project/InventoryPoster.js";
import { normalizeUnitCode } from "../floorplan/unitCodeCompat.js";

// Poster coordinates. The upper aerial image ends at the first information row.
export const VGP_TOP_IMAGE_HEIGHT = 590;
export const VGP_PIN_TIP_RATIO = 80 / 84;

export const VGP_DETAIL_SETTINGS_DOMAIN = "vgp-detail-settings";
export const VGP_ASSET_BASE = "/detail/vinhomes-green-paradise/vinh-tien";

export const VGP_RED_PIN_SRC =
  "data:image/svg+xml;charset=UTF-8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="84" viewBox="0 0 64 84">' +
      '<defs><filter id="s" x="-20%" y="-10%" width="140%" height="130%">' +
      '<feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000" flood-opacity="0.38"/></filter></defs>' +
      '<g filter="url(#s)">' +
      '<polygon points="6,4 32,22 32,80" fill="#e01e26"/>' +
      '<polygon points="58,4 32,22 32,80" fill="#9c0d13"/>' +
      '<polygon points="6,4 32,14 58,4 32,22" fill="#ff3b43"/>' +
      "</g></svg>"
  );

export const VGP_DETAIL_BACKGROUNDS = [
  {
    id: "khu-duong-tl-gan-san-golf",
    name: "Đường TL gần sân Golf",
    group: "Vịnh Tiên",
    src: `${VGP_ASSET_BASE}/backgrounds/bg-khu-duong-tl-gan-san-golf.webp`,
  },
  {
    id: "khu-biet-thu",
    name: "Khu Biệt Thự",
    group: "Vịnh Tiên",
    src: `${VGP_ASSET_BASE}/backgrounds/bg-khu-biet-thu.webp`,
  },
  {
    id: "khu-song-xanh-1",
    name: "Khu Sóng Xanh 1",
    group: "Vịnh Tiên",
    src: `${VGP_ASSET_BASE}/backgrounds/bg-khu-song-xanh-1.webp`,
  },
  {
    id: "khu-song-xanh-2",
    name: "Khu Sóng Xanh 2",
    group: "Vịnh Tiên",
    src: `${VGP_ASSET_BASE}/backgrounds/bg-khu-song-xanh-2.webp`,
  },
];

export const VGP_POLICIES = [
  { id: "csbh-5-chi", name: "CSBH · 5 chỉ" },
  { id: "csbh-10-chi", name: "CSBH · 10 chỉ" },
  { id: "csbh-cktt", name: "CSBH · Cam kết tiền thuê" },
];

export function resolveVgpPolicy(id) {
  return VGP_POLICIES.find(policy => policy.id === id) || VGP_POLICIES[0];
}

export const VGP_DETAIL_TAGS = [
  { id: "qcdt", name: "Quỹ căn đặc thù", src: `${VGP_ASSET_BASE}/tags/qcdt.webp` },
  { id: "cktt", name: "Cam kết tiền thuê", src: `${VGP_ASSET_BASE}/tags/cktt.webp` },
  { id: "qcnocs", name: "Quỹ căn nhà ở có sẵn", src: `${VGP_ASSET_BASE}/tags/qcnocs.webp` },
  { id: "vos", name: "VOS", src: `${VGP_ASSET_BASE}/tags/vos.webp` },
  { id: "none", name: "Ẩn tag", src: "" },
];

export const VGP_DETAIL_AMENITY_CATALOG = [
  { id: "vin-wonders", name: "VINWONDERS", metric: "122ha", group: "Điểm nhấn", src: `${VGP_ASSET_BASE}/amenities/vin-wonders.webp` },
  { id: "bo-doi-san-golf", name: "BỘ ĐÔI SÂN GOLF 18 LỖ", metric: "155ha", group: "Điểm nhấn", src: `${VGP_ASSET_BASE}/amenities/bo-oi-san-golf-18-lo.webp` },
  { id: "ga-metro-1", name: "GA METRO DEPOT", metric: "", group: "Hạ tầng", src: `${VGP_ASSET_BASE}/amenities/ga-metro-1.webp` },
  { id: "ga-metro-2", name: "GA METRO 2", metric: "", group: "Hạ tầng", src: `${VGP_ASSET_BASE}/amenities/ga-metro-2.webp` },
  { id: "nha-hat-song-xanh", name: "NHÀ HÁT SÓNG XANH", metric: "", group: "Điểm nhấn", src: `${VGP_ASSET_BASE}/amenities/nha-hat-song-xanh.webp` },
  { id: "vin-school", name: "VIN SCHOOL", metric: "", group: "Giáo dục & Y tế", src: `${VGP_ASSET_BASE}/amenities/vin-school.webp` },
  { id: "cau-than-tien", name: "CẦU THẦN TIÊN", metric: "", group: "Hạ tầng", src: `${VGP_ASSET_BASE}/amenities/cau-than-tien.webp` },
  { id: "cau-vuot-bien-cg", name: "CẦU VƯỢT BIỂN CẦN GIỜ", metric: "", group: "Hạ tầng", src: `${VGP_ASSET_BASE}/amenities/cau-vuot-bien-cg.webp` },
  { id: "cau-vuot-bien-cg-2", name: "CẦU VƯỢT BIỂN CG 2", metric: "", group: "Hạ tầng", src: `${VGP_ASSET_BASE}/amenities/cau-vuot-bien-cg-2.webp` },
  { id: "vinmec-cg-2", name: "VINMEC CẦN GIỜ", metric: "", group: "Giáo dục & Y tế", src: `${VGP_ASSET_BASE}/amenities/vinmec-cg-2.webp` },
  { id: "cv-welcome-park", name: "CV WELCOME PARK", metric: "", group: "Công viên", src: `${VGP_ASSET_BASE}/amenities/cv-welcome-park.webp` },
  { id: "cv-welcome-park-2", name: "CV WELCOME PARK 2", metric: "", group: "Công viên", src: `${VGP_ASSET_BASE}/amenities/cv-welcome-park-2.webp` },
  { id: "cv-duong-lanh", name: "CV DƯỠNG LÀNH", metric: "", group: "Công viên", src: `${VGP_ASSET_BASE}/amenities/cv-duong-lanh.webp` },
  { id: "cv-nang-tien", name: "CV NẮNG TIÊN", metric: "", group: "Công viên", src: `${VGP_ASSET_BASE}/amenities/cv-nang-tien.webp` },
  { id: "cv-suc-khoe", name: "CV SỨC KHOẺ", metric: "", group: "Công viên", src: `${VGP_ASSET_BASE}/amenities/cv-suc-khoe.webp` },
  { id: "cv-tien-canh", name: "CV TIÊN CẢNH", metric: "", group: "Công viên", src: `${VGP_ASSET_BASE}/amenities/cv-tien-canh.webp` },
  { id: "cv-vuon-dia-dang", name: "CV VƯỜN ĐỊA ĐÀNG", metric: "", group: "Công viên", src: `${VGP_ASSET_BASE}/amenities/cv-vuon-ia-ang.webp` },
  { id: "cum-khach-san", name: "CỤM KHÁCH SẠN", metric: "", group: "Nghỉ dưỡng", src: `${VGP_ASSET_BASE}/amenities/cum-khach-san.webp` },
  { id: "ks-mini-2", name: "KHÁCH SẠN MINI", metric: "", group: "Nghỉ dưỡng", src: `${VGP_ASSET_BASE}/amenities/ks-mini-2.webp` },
  { id: "forest-highway", name: "FOREST HIGHWAY", metric: "", group: "Hạ tầng", src: `${VGP_ASSET_BASE}/amenities/forest-highway-masterplan-rendering.webp` },
  { id: "view-5", name: "TRUNG TÂM HỘI NGHỊ", metric: "", group: "Điểm nhấn", src: `${VGP_ASSET_BASE}/amenities/view-5.webp` },
];

export const VGP_DEFAULT_AMENITY_IDS = [
  "vin-wonders",
  "bo-doi-san-golf",
  "ga-metro-1",
  "nha-hat-song-xanh",
  "vin-school",
  "cau-than-tien",
];

export const VGP_DETAIL_HOUSES = [
  { id: "lk-ch01-1", arch: "LK-CH01", name: "LK CH01 · Cổ điển có mái", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch01-1.webp` },
  { id: "lk-ch02-1", arch: "LK-CH02", name: "LK CH02 · Cổ điển không mái", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch02-1.webp` },
  { id: "lk-ch03-1", arch: "LK-CH03", name: "LK CH03 · Cổ điển không mái", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch03-1.webp` },
  { id: "lk-ch04-1", arch: "LK-CH04", name: "LK CH04 · Cổ điển không mái", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch04-1.webp` },
  { id: "lk-ch06-1", arch: "LK-CH06", name: "LK CH06 · Cổ điển có mái (1)", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch06-1.webp` },
  { id: "lk-ch06-2", arch: "LK-CH06", name: "LK CH06 · Cổ điển có mái (2)", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch06-2.webp` },
  { id: "lk-ch07-1", arch: "LK-CH07", name: "LK CH07 · Tân cổ điển không mái (1)", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch07-1.webp` },
  { id: "lk-ch07-2", arch: "LK-CH07", name: "LK CH07 · Tân cổ điển không mái (2)", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch07-2.webp` },
  { id: "lk-ch08-1", arch: "LK-CH08", name: "LK CH08 · Cổ điển có mái", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch08-1.webp` },
  { id: "lk-ch22-1", arch: "LK-CH22", name: "LK CH22 · Tân cổ điển không mái (1)", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch22-1.webp` },
  { id: "lk-ch22-2", arch: "LK-CH22", name: "LK CH22 · Tân cổ điển không mái (2)", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch22-2.webp` },
  { id: "lk-ch27-1", arch: "LK-CH27", name: "LK CH27 · Tân cổ điển không mái", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch27-1.webp` },
  { id: "lk-ch31-1", arch: "LK-CH31", name: "LK CH31 · Nhật Bản điểm nhấn", group: "Liền kề", src: `${VGP_ASSET_BASE}/houses/lk-ch31-1.webp` },
  { id: "bt-ch01-1", arch: "BT-CH01", name: "BT CH01 · Cổ điển có mái (1)", group: "Biệt thự", src: `${VGP_ASSET_BASE}/houses/bt-ch01-1.webp` },
  { id: "bt-ch01-2", arch: "BT-CH01", name: "BT CH01 · Cổ điển có mái (2)", group: "Biệt thự", src: `${VGP_ASSET_BASE}/houses/bt-ch01-2.webp` },
  { id: "bt-ch03-1", arch: "BT-CH03", name: "BT CH03 · Cổ điển không mái", group: "Biệt thự", src: `${VGP_ASSET_BASE}/houses/bt-ch03-1.webp` },
  { id: "bt-pctt-1", arch: "BT-CH22", name: "BT · Phối cảnh tổng thể 1", group: "Biệt thự", src: `${VGP_ASSET_BASE}/houses/bt-pctt-1.webp` },
  { id: "bt-pctt-2", arch: "BT-CH27", name: "BT · Phối cảnh tổng thể 2", group: "Biệt thự", src: `${VGP_ASSET_BASE}/houses/bt-pctt-2.webp` },
];

export const VGP_ARCH_DEFAULT_HOUSE = {
  "LK-CH01": "lk-ch01-1",
  "LK-CH02": "lk-ch02-1",
  "LK-CH03": "lk-ch03-1",
  "LK-CH04": "lk-ch04-1",
  "LK-CH06": "lk-ch06-1",
  "LK-CH07": "lk-ch07-1",
  "LK-CH08": "lk-ch08-1",
  "LK-CH22": "lk-ch22-1",
  "LK-CH27": "lk-ch27-1",
  "LK-CH31": "lk-ch31-1",
  "BT-CH01": "bt-ch01-1",
  "BT-CH02": "bt-ch03-1",
  "BT-CH03": "bt-ch03-1",
  "BT-CH08": "bt-ch01-2",
  "BT-CH22": "bt-pctt-1",
  "BT-CH27": "bt-pctt-2",
};

let archMapPromise;
export function loadVgpArchMap() {
  if (!archMapPromise) {
    archMapPromise = fetch(`${VGP_ASSET_BASE}/architecture-map.json`, { cache: "force-cache" })
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}));
  }
  return archMapPromise;
}

export function defaultVgpBgForUnit(unitCode) {
  const code = normalizeUnitCode(unitCode);
  if (code.startsWith("SX")) return "khu-song-xanh-1";
  if (code.startsWith("TL") || code.startsWith("VT47")) return "khu-duong-tl-gan-san-golf";
  return "khu-biet-thu";
}

export function readVgpUnitSettings(posterCode) {
  const storage = getActiveProjectStorage();
  const all = storage.readJson(VGP_DETAIL_SETTINGS_DOMAIN, { fallback: {} }) || {};
  return readPosterValue(all, posterCode) || {};
}

export function writeVgpUnitSettings(posterCode, patch) {
  if (!posterCode) return;
  const storage = getActiveProjectStorage();
  const all = storage.readJson(VGP_DETAIL_SETTINGS_DOMAIN, { fallback: {} }) || {};
  const next = { ...all, [posterCode]: { ...(all[posterCode] || {}), ...patch } };
  storage.writeJson(VGP_DETAIL_SETTINGS_DOMAIN, next);
  window.dispatchEvent(new CustomEvent("plotflow-vgp-detail-updated", { detail: { posterCode } }));
}
