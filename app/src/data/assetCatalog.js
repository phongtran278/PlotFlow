import { generatedHouseCatalog } from "./generatedHouseCatalog.js";

const A = "/assets";
const DECIMAL_SENTINEL = "\u200B";

function parseCsvRows(text = "") {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (quoted) {
      if (char === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }

  if (cell.length || row.length) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }

  return rows;
}

function serializeCsvRows(rows = []) {
  return rows
    .map((row) => row.map((value) => {
      const text = String(value ?? "");
      if (!/[",\r\n]/.test(text)) return text;
      return `"${text.replace(/"/g, '""')}"`;
    }).join(","))
    .join("\r\n");
}

function protectDecimalCells(csvText = "") {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return csvText;

  const decimalLike = /^[-+]?\d+[.,]\d+$/;
  const protectedRows = rows.map((row, rowIndex) => row.map((value) => {
    if (rowIndex === 0) return value;
    const text = String(value ?? "");
    const trimmed = text.trim();
    if (!decimalLike.test(trimmed)) return value;
    // SheetJS may auto-coerce 4.997 -> 4997 and 148.1 -> 1481.
    // The zero-width sentinel forces text parsing while remaining visually invisible.
    return `${text}${DECIMAL_SENTINEL}`;
  }));

  return serializeCsvRows(protectedRows);
}

async function protectCsvResponse(response) {
  try {
    const text = await response.text();
    const headers = new Headers(response.headers);
    headers.set("content-type", "text/csv; charset=utf-8");
    return new Response(protectDecimalCells(text), {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch {
    return response;
  }
}

function installGoogleSheetFetchFallback() {
  if (typeof window === "undefined" || typeof window.fetch !== "function") return;
  if (window.__plotflowGoogleSheetFetchPatched) return;

  const nativeFetch = window.fetch.bind(window);
  const sheetExportPattern = /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9-_]+)\/export(?:\?|$)/i;

  async function looksLikeCsv(response) {
    if (!response?.ok) return false;
    const contentType = String(response.headers?.get?.("content-type") || "").toLowerCase();
    if (contentType.includes("text/csv") || contentType.includes("text/plain") || contentType.includes("application/csv")) return true;
    try {
      const sample = (await response.clone().text()).slice(0, 500).trim().toLowerCase();
      if (!sample) return false;
      if (sample.startsWith("<!doctype html") || sample.startsWith("<html") || sample.includes("accounts.google.com")) return false;
      return sample.includes(",") || sample.includes("\n");
    } catch {
      return false;
    }
  }

  window.fetch = async function plotFlowFetch(input, init) {
    const rawUrl = typeof input === "string" ? input : input?.url;
    const match = String(rawUrl || "").match(sheetExportPattern);
    if (!match) return nativeFetch(input, init);

    let primaryResponse;
    try {
      primaryResponse = await nativeFetch(input, init);
      if (await looksLikeCsv(primaryResponse)) return protectCsvResponse(primaryResponse);
    } catch {
      primaryResponse = null;
    }

    const sheetId = match[1];
    let gid = "0";
    try {
      const parsed = new URL(String(rawUrl));
      gid = parsed.searchParams.get("gid") || "0";
    } catch {
      // Keep default first-tab gid.
    }

    const fallbackUrls = [
      `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&gid=${encodeURIComponent(gid)}`,
      `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv&sheet=UNITS`,
      `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv`,
    ];

    for (const fallbackUrl of fallbackUrls) {
      try {
        const response = await nativeFetch(fallbackUrl, init);
        if (await looksLikeCsv(response)) return protectCsvResponse(response);
        primaryResponse = response;
      } catch {
        // Try the next Google Sheets endpoint.
      }
    }

    if (primaryResponse) return primaryResponse;
    return nativeFetch(input, init);
  };

  window.__plotflowGoogleSheetFetchPatched = true;
}

// Do not erase saved house selections at module import. Legacy migration is a separate approved operation.
installGoogleSheetFetchFallback();

// Single source of truth: app/tools/sync-assets.mjs scans assets/houses/
// and regenerates generatedHouseCatalog.js. Do not append legacy/static houses.
export const houseCatalog = generatedHouseCatalog;

export const amenityCatalog = [
  { id: "AMENITY_VINWONDERS", name: "VinWonders", fileName: "vinwonders.jpg", src: `${A}/amenities/vinwonders.jpg`, group: "Lifestyle" },
  { id: "AMENITY_BROCHURE_19", name: "Tiện ích Brochure 19", fileName: "Brochure Vinhomes Saigon Park_Page_19_Image_0001.jpg", src: `${A}/amenities/Brochure Vinhomes Saigon Park_Page_19_Image_0001.jpg`, group: "Featured" },
  { id: "AMENITY_HONGKONG", name: "Hong Kong", fileName: "hongkong.jpg", src: `${A}/amenities/hongkong.jpg`, group: "Lifestyle" },
  { id: "AMENITY_VINCOM", name: "Vincom", fileName: "vincom.jpg", src: `${A}/amenities/vincom.jpg`, group: "Retail" },
  { id: "AMENITY_BROCHURE_25", name: "Tiện ích Brochure 25", fileName: "Brochure Vinhomes Saigon Park_Page_25_Image_0001.jpg", src: `${A}/amenities/Brochure Vinhomes Saigon Park_Page_25_Image_0001.jpg`, group: "Featured" },
  { id: "AMENITY_GOLF", name: "Golf", fileName: "golf.jpg", src: `${A}/amenities/golf.jpg`, group: "Lifestyle" },
  { id: "AMENITY_UNIVERSITY", name: "University", fileName: "uni.jpg", src: `${A}/amenities/uni.jpg`, group: "Education" },
  { id: "AMENITY_SCHOOL", name: "School", fileName: "school.jpg", src: `${A}/amenities/school.jpg`, group: "Education" },
  { id: "AMENITY_CULTURE", name: "Culture", fileName: "culture.jpg", src: `${A}/amenities/culture.jpg`, group: "Culture" },
  { id: "AMENITY_VSP_CONG_VIEN_TRI_THUC", name: "Công viên Tri Thức", fileName: "vsp-cong-vien-tri-thuc.webp", src: `${A}/amenities/vsp-cong-vien-tri-thuc.webp`, group: "Education" },
  { id: "AMENITY_VSP_CAU_ANH_SAO_BAN_DEM", name: "Cầu Ánh Sao ban đêm", fileName: "vsp-cau-anh-sao-ban-dem.webp", src: `${A}/amenities/vsp-cau-anh-sao-ban-dem.webp`, group: "Lifestyle" },
  { id: "AMENITY_VSP_CHEERS_TOWN", name: "Làng ẩm thực Cheers Town", fileName: "vsp-cheers-town.webp", src: `${A}/amenities/vsp-cheers-town.webp`, group: "Lifestyle" },
  { id: "AMENITY_VSP_LANG_NHAT_BAN", name: "Làng cổ văn hóa và ẩm thực Nhật Bản", fileName: "vsp-lang-nhat-ban.webp", src: `${A}/amenities/vsp-lang-nhat-ban.webp`, group: "Culture" },
  { id: "AMENITY_VSP_LANG_KHOI_NGHIEP", name: "Làng khởi nghiệp", fileName: "vsp-lang-khoi-nghiep.webp", src: `${A}/amenities/vsp-lang-khoi-nghiep.webp`, group: "Culture" },
  { id: "AMENITY_VSP_FASHION_TOWN", name: "Làng thời trang Fashion Town", fileName: "vsp-fashion-town.webp", src: `${A}/amenities/vsp-fashion-town.webp`, group: "Retail" },
  { id: "AMENITY_VSP_LITTLE_HONG_KONG", name: "Phố thương mại Little Hong Kong", fileName: "vsp-little-hong-kong.webp", src: `${A}/amenities/vsp-little-hong-kong.webp`, group: "Retail" },
  { id: "AMENITY_VSP_GLOBAL_VILLAGE", name: "Trung tâm ẩm thực quốc tế Global Village", fileName: "vsp-global-village.webp", src: `${A}/amenities/vsp-global-village.webp`, group: "Lifestyle" },
];

export const logoCatalog = [
  { id: "LOGO_GOLD", name: "Saigon Park · Gold", src: "/assets/ui/logo_gold.png", group: "Logo" },
  { id: "LOGO_BLACK", name: "Saigon Park · Black", src: "/assets/ui/logo_black.png", group: "Logo" },
  { id: "LOGO_BLUE", name: "Saigon Park · Blue", src: "/assets/ui/logo_blue.png", group: "Logo" },
  { id: "LOGO_RED", name: "Saigon Park · Red", src: "/assets/ui/logo_red.png", group: "Logo" },
  { id: "LOGO_WHITE", name: "Saigon Park · White", src: "/assets/ui/logo_white.png", group: "Logo" },
  { id: "LOGO_ROSE_GOLD", name: "Saigon Park · Rose Gold", src: "/assets/ui/logo_rose_gold.png", group: "Logo" },
];

export const badgeCatalog = [
  { id: "BADGE_HOT_DEAL", name: "Hot Deal", src: "/assets/ui/badge_hotdeal.png", group: "Primary" },
  { id: "BADGE_VE_O_SOM", name: "Về ở sớm", src: "/assets/ui/badge_veosom.png", group: "Primary" },
];

export const pinAssets = {
  pin3D: "/assets/ui/pin_3d.png",
  pin2D: "/assets/ui/pin_2d.png",
};

export const templateAsset = `${A}/template/template.png`;
export const floorplanCompassAsset = `${A}/template/map-overlays/compass-rose.webp`;

function stripDiacritics(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

export function normalizeAssetKey(value) {
  return stripDiacritics(value)
    .toUpperCase()
    .replace(/\.[A-Z0-9]+$/i, "")
    .replace(/[^A-Z0-9]+/g, "")
    .trim();
}

export function findCatalogAsset(catalog, value) {
  if (!value) return null;
  const wanted = normalizeAssetKey(value);
  return (
    catalog.find((item) => normalizeAssetKey(item.id) === wanted) ||
    catalog.find((item) => normalizeAssetKey(item.name) === wanted) ||
    catalog.find((item) => normalizeAssetKey(item.fileName) === wanted) ||
    catalog.find((item) => normalizeAssetKey(item.name).includes(wanted) || wanted.includes(normalizeAssetKey(item.name))) ||
    null
  );
}
