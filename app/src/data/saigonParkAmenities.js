import { normalizeUnitCode, resolveUnitsAgainstIndex } from "../floorplan/unitCodeCompat.js";

const MASTERPLAN_SHA = "1a7f0462b384321487c8eaafc45e66853e797a4a5bb3198f633cb8d4d5ee1dfa";

// Outlines traced from the 18/09/2026 Khu 1 & 2 amenities plan and registered
// to page 1 of the bundled masterplan, in top-left PDF points.
// See https://drive.google.com/file/d/1_9my2kTJtqsL_yjFFITclgQkbdVNPDEw/view
export const saigonParkAmenityAreas = [
  {
    assetId: "AMENITY_VSP_LITTLE_HONG_KONG", // 13 · C-Town
    outlines: [[[849.8, 1476.3], [1138.7, 1517.1], [1148.3, 1540.1], [1044.2, 1630], [854.1, 1565.7]]],
  },
  {
    assetId: "AMENITY_VSP_GLOBAL_VILLAGE", // 12
    outlines: [[[889.5, 1202.3], [1160.8, 1243.2], [1137.2, 1492.7], [868.7, 1455.9]]],
  },
  {
    assetId: "AMENITY_VSP_FASHION_TOWN", // 10
    outlines: [[[1270.3, 1154.7], [1391, 1162.3], [1383.1, 1232.8], [1263.8, 1223.8]]],
  },
  {
    assetId: "AMENITY_VSP_CAU_ANH_SAO_BAN_DEM", // 08 · both Galaxy Park sites
    outlines: [
      [[1704.6, 895.4], [1746.6, 893.8], [1786, 924.8], [1867.6, 977.4], [1759.4, 1067.3], [1730.9, 1055.2]],
      [[1752, 881.6], [2074.5, 838.3], [1883.8, 965.1], [1807.7, 920.7]],
    ],
  },
  {
    assetId: "AMENITY_VSP_CONG_VIEN_TRI_THUC", // 09 · Ivy Park (3.3 ha)
    outlines: [[[1754.1, 1103.9], [1768.9, 1076.7], [1976.8, 1188.4], [1964.7, 1218.3], [1865.5, 1161.7], [1824.8, 1148.4], [1796.4, 1166.1]]],
  },
];

function distanceToOutlineSquared(x, y, outline) {
  let inside = false;
  let closest = Infinity;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, ay] = outline[j];
    const [bx, by] = outline[i];
    const dx = bx - ax;
    const dy = by - ay;
    if ((ay > y) !== (by > y) && x < ax + (y - ay) * dx / dy) inside = !inside;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    closest = Math.min(closest, (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2);
  }
  return inside ? 0 : closest;
}

function rankAmenities(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
  return saigonParkAmenityAreas.map(({ assetId, outlines }) => ({
    assetId,
    distance: Math.min(...outlines.map(outline => distanceToOutlineSquared(x, y, outline))),
  })).sort((a, b) => a.distance - b.distance).map(area => area.assetId);
}

export function nearestSaigonParkAmenity(x, y) {
  return rankAmenities(x, y)[0] ?? null;
}

export function matchSaigonParkAmenities(unitCode, manifest) {
  const code = normalizeUnitCode(unitCode);
  if (!code || manifest?.nativeCoordinateSource?.pdfSha256 !== MASTERPLAN_SHA) return [];
  const page = manifest.pages?.["1"];
  const result = resolveUnitsAgainstIndex([{ unitCode: code }], manifest.index)[code];
  return result.matches.map(match => {
    if (match.pageNumber !== 1) return null;
    const { bbox } = match;
    const x = bbox ? (bbox.x0 + bbox.x1) / 2 : match.x + match.width / 2;
    const y = bbox ? (bbox.y0 + bbox.y1) / 2 : page?.height - match.y - match.height / 2;
    if (!(x >= 0 && x <= page?.width && y >= 0 && y <= page?.height)) return null;
    return rankAmenities(x, y);
  });
}

function sameAmenity(a, b) {
  const canonical = id => id === "AMENITY_HONGKONG" ? "AMENITY_VSP_LITTLE_HONG_KONG" : id;
  return canonical(a) === canonical(b);
}

function agreedAmenity(rankings, excluded) {
  const best = ranking => ranking?.find(id => !sameAmenity(id, excluded));
  const candidate = best(rankings[0]);
  return candidate && rankings.every(ranking => best(ranking) === candidate) ? candidate : null;
}

export function automaticSaigonParkAmenity(unitCode, manifest) {
  return agreedAmenity(matchSaigonParkAmenities(unitCode, manifest));
}

export function resolveAmenitySlots(rankings, selectedMatchIndex, saved, sheet) {
  if (Number.isInteger(selectedMatchIndex) && selectedMatchIndex >= 0 && rankings.length) {
    rankings = [rankings[Math.min(selectedMatchIndex, rankings.length - 1)]];
  }

  const suggestion1 = agreedAmenity(rankings, saved.amenity2Id);
  const amenity1Id = saved.amenity1Id ?? suggestion1
    ?? (Object.hasOwn(saved, "amenity1Id") ? null : sheet.amenity1Id);
  const suggestion2 = agreedAmenity(rankings, amenity1Id);
  const amenity2Id = saved.amenity2Id ?? suggestion2
    ?? (Object.hasOwn(saved, "amenity2Id") ? null : sheet.amenity2Id);
  return { amenity1Id, amenity2Id, amenitySuggestions: [suggestion1, suggestion2] };
}
