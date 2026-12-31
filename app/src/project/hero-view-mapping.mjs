import {ISP_PROJECT} from './detail-design.mjs';
import {HERO_VIEWS} from './hero-views.mjs';
import {ISP_VIEW_1_UNITS} from './hero-mappings/isp-view-1.mjs';
import {ISP_VIEW_2_UNITS} from './hero-mappings/isp-view-2.mjs';
import {ISP_VIEW_3_UNITS} from './hero-mappings/isp-view-3.mjs';

export const HERO_MAPPING_SCHEMA_VERSION = 1;
export const GEOMETRY_KINDS = Object.freeze(['standard', 'corner', 'duplex']);
const SEGMENT_PATTERN = /^[A-Z0-9]+$/;
const VIEW_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

export function parseApartmentCode(unitCode, masterUnit = null) {
 const raw = String(unitCode ?? masterUnit?.unit_code ?? '').trim().toUpperCase();
 if (!raw) return null;
 const parts = raw.split('.');
 if (parts.length !== 3 || parts.some(part => !SEGMENT_PATTERN.test(part))) return null;
 const [tower, floor, axis] = parts;
 const unitType = String(masterUnit?.unit_type ?? '').trim();
 return {
  unitCode: raw,
  tower,
  floor,
  axis,
  isDuplex: /duplex/i.test(unitType)
 };
}

export function isValidNormalizedPoint(point) {
 return Array.isArray(point) && point.length === 2 &&
  point.every(value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1);
}

export function isValidNormalizedPolygon(polygon) {
 return Array.isArray(polygon) && polygon.length >= 3 && polygon.length <= 128 &&
  polygon.every(isValidNormalizedPoint);
}

export function isValidPolygonList(polygons) {
 return Array.isArray(polygons) && polygons.length >= 1 && polygons.length <= 16 &&
  polygons.every(isValidNormalizedPolygon);
}

function isPlainObject(value) {
 return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function validGeometryKind(kind) {
 return kind === undefined || kind === null || GEOMETRY_KINDS.includes(kind);
}

function validPriority(value) {
 return value === undefined || value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
}

export function validateHeroViewMapping(config) {
 if (!isPlainObject(config)) return {valid: false, error: 'mapping_not_object'};
 if (config.schemaVersion !== HERO_MAPPING_SCHEMA_VERSION) return {valid: false, error: 'unsupported_schema_version'};
 if (typeof config.projectId !== 'string' || !config.projectId.trim()) return {valid: false, error: 'invalid_project_id'};
 if (!Array.isArray(config.views)) return {valid: false, error: 'invalid_views'};
 const viewKeys = new Set();
 for (const view of config.views) {
  if (!isPlainObject(view) || typeof view.key !== 'string' || !VIEW_KEY_PATTERN.test(view.key)) {
   return {valid: false, error: 'invalid_view_entry'};
  }
  if (viewKeys.has(view.key)) return {valid: false, error: 'duplicate_view_key'};
  if (!validPriority(view.priority)) return {valid: false, error: 'invalid_view_priority'};
  viewKeys.add(view.key);
 }
 if (config.defaultOverviewViewKey !== null && config.defaultOverviewViewKey !== undefined) {
  if (typeof config.defaultOverviewViewKey !== 'string' || !VIEW_KEY_PATTERN.test(config.defaultOverviewViewKey)) {
   return {valid: false, error: 'invalid_default_overview_view'};
  }
  if (viewKeys.size > 0 && !viewKeys.has(config.defaultOverviewViewKey)) {
   return {valid: false, error: 'unknown_default_overview_view'};
  }
 }
 if (config.units !== undefined) {
  if (!isPlainObject(config.units)) return {valid: false, error: 'invalid_units_map'};
  for (const [code, entry] of Object.entries(config.units)) {
   if (!parseApartmentCode(code) || !isPlainObject(entry)) return {valid: false, error: 'invalid_unit_entry'};
   if (!validGeometryKind(entry.geometryKind)) return {valid: false, error: 'invalid_geometry_kind'};
   if (!isPlainObject(entry.views)) return {valid: false, error: 'invalid_unit_views'};
   for (const [viewKey, placement] of Object.entries(entry.views)) {
    if (!VIEW_KEY_PATTERN.test(viewKey) || (viewKeys.size > 0 && !viewKeys.has(viewKey))) {
     return {valid: false, error: 'unknown_unit_view_key'};
    }
    if (!isPlainObject(placement) || !isValidPolygonList(placement.polygons)) {
     return {valid: false, error: 'invalid_unit_polygons'};
    }
    if (!validPriority(placement.priority) || !validPriority(placement.clarity) || !validGeometryKind(placement.geometryKind)) {
     return {valid: false, error: 'invalid_unit_placement'};
    }
   }
  }
 }
 if (config.rules !== undefined) {
  if (!Array.isArray(config.rules)) return {valid: false, error: 'invalid_rules'};
  for (const rule of config.rules) {
   if (!isPlainObject(rule)) return {valid: false, error: 'invalid_rule_entry'};
   if (typeof rule.viewKey !== 'string' || !VIEW_KEY_PATTERN.test(rule.viewKey) || (viewKeys.size > 0 && !viewKeys.has(rule.viewKey))) {
    return {valid: false, error: 'invalid_rule_view_key'};
   }
   if (typeof rule.tower !== 'string' || !SEGMENT_PATTERN.test(rule.tower.trim().toUpperCase())) {
    return {valid: false, error: 'invalid_rule_tower'};
   }
   if (typeof rule.axis !== 'string' || !SEGMENT_PATTERN.test(rule.axis.trim().toUpperCase())) {
    return {valid: false, error: 'invalid_rule_axis'};
   }
   if (!validPriority(rule.priority) || !validPriority(rule.clarity) || !validGeometryKind(rule.geometryKind)) {
    return {valid: false, error: 'invalid_rule_meta'};
   }
   if (!isPlainObject(rule.floors)) return {valid: false, error: 'invalid_rule_floors'};
   for (const [floor, polygons] of Object.entries(rule.floors)) {
    if (!SEGMENT_PATTERN.test(floor.trim().toUpperCase()) || !isValidPolygonList(polygons)) {
     return {valid: false, error: 'invalid_rule_floor_polygons'};
    }
   }
  }
 }
 return {valid: true};
}

export function createEmptyHeroMapping(projectId, views = []) {
 return Object.freeze({
  schemaVersion: HERO_MAPPING_SCHEMA_VERSION,
  projectId: String(projectId ?? ''),
  defaultOverviewViewKey: null,
  views: Object.freeze(views.map((view, index) => Object.freeze({
   key: view.key,
   label: view.label ?? view.key,
   priority: Number.isFinite(view.priority) ? view.priority : index + 1,
   isOverviewFallback: Boolean(view.isOverviewFallback)
  }))),
  units: Object.freeze({}),
  rules: Object.freeze([])
 });
}

export function mergeUnitViewMaps(...unitMaps) {
 const merged = {};
 for (const map of unitMaps) {
  for (const [code, entry] of Object.entries(map ?? {})) {
   const prev = merged[code];
   merged[code] = prev
    ? {
       geometryKind: prev.geometryKind === 'duplex' ? 'duplex' : (entry.geometryKind ?? prev.geometryKind),
       views: {...prev.views, ...entry.views}
      }
    : {
       geometryKind: entry.geometryKind,
       views: {...entry.views}
      };
  }
 }
 return Object.freeze(merged);
}

// Verified mapping for Imperia Sensa Park across all 3 private Azure Blob perspectives:
// - View 1 (1920x1080): Wide aerial overview (212 visible units: 38 brand-new Sensa B courtyard units peeking through
//   the gap/above roof + 174 multi-view units across Sensa A & Sensa B).
// - View 2 (1920x1080): Discovery 3D perspective (221 visible units) + default overview fallback (no red highlight).
// - View 3 (1920x1341): Straight-on North elevation of Sensa A (137 visible units).
// - Total: 373/922 units mapped across View 1 + View 2 + View 3; 549 occluded units safely fall back to View 2 overview.
export const ISP_HERO_VIEW_MAPPING = Object.freeze({
 schemaVersion: HERO_MAPPING_SCHEMA_VERSION,
 projectId: ISP_PROJECT,
 defaultOverviewViewKey: 'view-2',
 views: Object.freeze(HERO_VIEWS.map(view => Object.freeze({
  key: view.key,
  label: view.label,
  priority: view.key === 'view-3' ? 1 : view.key === 'view-2' ? 2 : 3,
  isOverviewFallback: view.key === 'view-2'
 }))),
 units: mergeUnitViewMaps(ISP_VIEW_1_UNITS, ISP_VIEW_2_UNITS, ISP_VIEW_3_UNITS),
 rules: Object.freeze([])
});

export function projectHeroMapping(model, overrideMapping = null) {
 if (!model?.id) return null;
 if (overrideMapping && overrideMapping.projectId === model.id && validateHeroViewMapping(overrideMapping).valid) {
  return overrideMapping;
 }
 if (model.id === ISP_PROJECT) return ISP_HERO_VIEW_MAPPING;
 return createEmptyHeroMapping(model.id, []);
}

function resolveGeometryKind(placementKind, entryKind, parsed, polygons) {
 if (placementKind && GEOMETRY_KINDS.includes(placementKind)) return placementKind;
 if (entryKind && GEOMETRY_KINDS.includes(entryKind)) return entryKind;
 if (parsed?.isDuplex) return 'duplex';
 if (polygons.length > 1) return 'corner';
 return 'standard';
}

function collectUnitPlacements(parsed, mapping) {
 const byView = new Map();
 if (!parsed || !mapping || !validateHeroViewMapping(mapping).valid) return byView;
 const viewMeta = new Map((mapping.views ?? []).map((view, index) => [view.key, {
  priority: Number.isFinite(view.priority) ? view.priority : index + 1,
  order: index
 }]));

 // 1. Structured rules by tower + axis + floor
 for (const rule of mapping.rules ?? []) {
  if (rule.tower.trim().toUpperCase() !== parsed.tower) continue;
  if (rule.axis.trim().toUpperCase() !== parsed.axis) continue;
  const polygons = rule.floors?.[parsed.floor];
  if (!isValidPolygonList(polygons)) continue;
  const meta = viewMeta.get(rule.viewKey);
  byView.set(rule.viewKey, {
   viewKey: rule.viewKey,
   polygons,
   priority: rule.priority ?? meta?.priority ?? 999,
   clarity: rule.clarity ?? 0,
   order: meta?.order ?? 999,
   geometryKind: resolveGeometryKind(rule.geometryKind, null, parsed, polygons),
   source: 'rule'
  });
 }

 // 2. Exact unit-code overrides take precedence over rules per viewKey
 const unitEntry = mapping.units?.[parsed.unitCode];
 if (unitEntry?.views) {
  for (const [viewKey, placement] of Object.entries(unitEntry.views)) {
   if (!isValidPolygonList(placement?.polygons)) continue;
   const meta = viewMeta.get(viewKey);
   byView.set(viewKey, {
    viewKey,
    polygons: placement.polygons,
    priority: placement.priority ?? meta?.priority ?? 999,
    clarity: placement.clarity ?? 0,
    order: meta?.order ?? 999,
    geometryKind: resolveGeometryKind(placement.geometryKind, unitEntry.geometryKind, parsed, placement.polygons),
    source: 'unit'
   });
  }
 }
 return byView;
}

export function resolveUnitHeroView({
 unitCode,
 masterUnit = null,
 availableViews = [],
 mapping = null,
 manualViewKey = ''
}) {
 const parsed = parseApartmentCode(unitCode, masterUnit);
 const viewsByKey = new Map(availableViews.map((view, index) => [view.key, {view, index}]));
 const placements = collectUnitPlacements(parsed, mapping);

 const matchedViews = Array.from(placements.values())
  .filter(entry => viewsByKey.has(entry.viewKey))
  .sort((a, b) => (a.priority - b.priority) || (b.clarity - a.clarity) || (a.order - b.order) ||
   (viewsByKey.get(a.viewKey).index - viewsByKey.get(b.viewKey).index))
  .map(entry => ({
   ...entry,
   asset: viewsByKey.get(entry.viewKey).view
  }));

 const status = matchedViews.length > 1 ? 'mapped_multi' : matchedViews.length === 1 ? 'mapped_single' : 'unmapped';
 const autoMatch = matchedViews[0] ?? null;
 const overviewKey = mapping?.defaultOverviewViewKey ?? null;
 const overviewAsset = overviewKey ? (viewsByKey.get(overviewKey)?.view ?? null) : null;
 const autoViewKey = autoMatch?.viewKey ?? overviewAsset?.key ?? null;

 if (manualViewKey && viewsByKey.has(manualViewKey)) {
  const manualAsset = viewsByKey.get(manualViewKey).view;
  const manualPlacement = matchedViews.find(entry => entry.viewKey === manualViewKey) ?? null;
  if (manualPlacement) {
   return {
    parsed,
    asset: manualAsset,
    polygons: manualPlacement.polygons,
    geometryKind: manualPlacement.geometryKind,
    matchedViews,
    mode: 'manual-mapped',
    status,
    isManualOverride: true,
    autoViewKey
   };
  }
  return {
   parsed,
   asset: manualAsset,
   polygons: [],
   geometryKind: null,
   matchedViews,
   mode: 'manual-unmapped',
   status,
   isManualOverride: true,
   autoViewKey
  };
 }

 if (autoMatch) {
  return {
   parsed,
   asset: autoMatch.asset,
   polygons: autoMatch.polygons,
   geometryKind: autoMatch.geometryKind,
   matchedViews,
   mode: 'auto-mapped',
   status,
   isManualOverride: false,
   autoViewKey
  };
 }

 if (overviewAsset) {
  return {
   parsed,
   asset: overviewAsset,
   polygons: [],
   geometryKind: null,
   matchedViews: [],
   mode: 'overview-fallback',
   status: 'unmapped',
   isManualOverride: false,
   autoViewKey
  };
 }

 return {
  parsed,
  asset: null,
  polygons: [],
  geometryKind: null,
  matchedViews: [],
  mode: 'unmapped',
  status: 'unmapped',
  isManualOverride: false,
  autoViewKey: null
 };
}

export function normalizedPolygonsToSvgStrings(polygons, width, height) {
 if (!Array.isArray(polygons) || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
  return [];
 }
 return polygons
  .filter(isValidNormalizedPolygon)
  .map(polygon => polygon.map(([x, y]) => `${+(x * width).toFixed(2)},${+(y * height).toFixed(2)}`).join(' '));
}

export function auditHeroMapping(units, mapping, availableViews = null) {
 const views = availableViews ?? (mapping?.views ?? []).map(view => ({key: view.key, label: view.label ?? view.key}));
 const mappedSingle = [];
 const mappedMulti = [];
 const unmapped = [];
 const byTower = {};
 const byView = {};
 const duplex = {total: 0, mapped: 0, unmapped: 0};

 for (const unit of units ?? []) {
  const code = unit?.unit_code ?? unit?.values?.unit_code ?? '';
  const masterUnit = unit?.master ?? unit;
  const result = resolveUnitHeroView({unitCode: code, masterUnit, availableViews: views, mapping});
  const tower = result.parsed?.tower ?? 'UNKNOWN';
  byTower[tower] ??= {total: 0, mappedSingle: 0, mappedMulti: 0, unmapped: 0};
  byTower[tower].total++;

  if (result.parsed?.isDuplex) duplex.total++;

  if (result.status === 'mapped_single') {
   mappedSingle.push(code);
   byTower[tower].mappedSingle++;
   if (result.parsed?.isDuplex) duplex.mapped++;
  } else if (result.status === 'mapped_multi') {
   mappedMulti.push(code);
   byTower[tower].mappedMulti++;
   if (result.parsed?.isDuplex) duplex.mapped++;
  } else {
   unmapped.push(code);
   byTower[tower].unmapped++;
   if (result.parsed?.isDuplex) duplex.unmapped++;
  }

  for (const match of result.matchedViews) {
   byView[match.viewKey] = (byView[match.viewKey] ?? 0) + 1;
  }
 }

 return {
  total: (units ?? []).length,
  mappedTotal: mappedSingle.length + mappedMulti.length,
  mappedSingleCount: mappedSingle.length,
  mappedMultiCount: mappedMulti.length,
  unmappedCount: unmapped.length,
  mappedSingle,
  mappedMulti,
  unmapped,
  duplex,
  byTower,
  byView
 };
}

export function mappedUnitsForHeroView(mapping, viewKey) {
 if (!viewKey || !mapping || !validateHeroViewMapping(mapping).valid) return [];
 const results = [];
 for (const [unitCode, entry] of Object.entries(mapping.units ?? {})) {
  const placement = entry?.views?.[viewKey];
  if (!isValidPolygonList(placement?.polygons)) continue;
  results.push({
   unitCode,
   polygons: placement.polygons,
   geometryKind: placement.geometryKind ?? entry.geometryKind ?? 'standard'
  });
 }
 return results;
}
