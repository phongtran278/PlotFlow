import { HEADER_PROJECT_ID } from "./overviewMasterplanHeader.js";

// Amenity labels and product legend on the canonical Saigon Park artwork.
// Coordinates are fractions of the full PDF, including its header.
const SAIGON_PARK_LABELS = [
  [0.276, 0.167, 0.535, 0.244],
  [0.757, 0.166, 0.848, 0.213],
  [0.857, 0.185, 0.957, 0.273],
  [0.757, 0.478, 0.849, 0.654],
  [0.720, 0.680, 0.850, 0.742],
  [0.184, 0.793, 0.280, 0.964],
  [0.286, 0.870, 0.380, 0.965],
  [0.392, 0.908, 0.490, 0.964],
  [0.577, 0.908, 0.673, 0.964],
];

export function overviewProtectedMapAreas(projectId, { width, height }) {
  if (projectId !== HEADER_PROJECT_ID) return [];
  return SAIGON_PARK_LABELS.map(([left, top, right, bottom]) => ({
    x: width * left, y: height * top, width: width * (right - left), height: height * (bottom - top),
  }));
}

export function overlapsOverviewArea(card, area) {
  return card.x < area.x + area.width && card.x + card.width > area.x
    && card.y < area.y + area.height && card.y + card.height > area.y;
}
