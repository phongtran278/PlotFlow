import test from 'node:test';
import assert from 'node:assert/strict';
import {ISP_PROJECT} from '../src/project/detail-design.mjs';
import {HERO_VIEWS, heroFrameHeight} from '../src/project/hero-views.mjs';
import {
 HERO_MAPPING_SCHEMA_VERSION,
 ISP_HERO_VIEW_MAPPING,
 parseApartmentCode,
 validateHeroViewMapping,
 resolveUnitHeroView,
 normalizedPolygonsToSvgStrings,
 auditHeroMapping,
 mappedUnitsForHeroView,
 projectHeroMapping
} from '../src/project/hero-view-mapping.mjs';
import ispMasterSeed from '../../services/cms-api/src/master-data/isp-2026-12-29.js';

const availableViews = HERO_VIEWS.map((view, index) => ({
 ...view,
 url: `/v1/cms/admin/team-media/teams/t/projects/${ISP_PROJECT}/00000000-0000-4000-8000-00000000000${index + 1}`
}));

const rect = (x, y, w, h) => [
 [x, y],
 [+(x + w).toFixed(4), y],
 [+(x + w).toFixed(4), +(y + h).toFixed(4)],
 [x, +(y + h).toFixed(4)]
];

test('parses standard, special floor/axis, and duplex apartment codes cleanly', () => {
 assert.deepEqual(parseApartmentCode('A.07.01'), {
  unitCode: 'A.07.01', tower: 'A', floor: '07', axis: '01', isDuplex: false
 });
 assert.deepEqual(parseApartmentCode('b.03a.12b'), {
  unitCode: 'B.03A.12B', tower: 'B', floor: '03A', axis: '12B', isDuplex: false
 });
 assert.deepEqual(parseApartmentCode('A.12A.03A'), {
  unitCode: 'A.12A.03A', tower: 'A', floor: '12A', axis: '03A', isDuplex: false
 });
 assert.deepEqual(parseApartmentCode('A.10.18', {unit_type: 'Duplex'}), {
  unitCode: 'A.10.18', tower: 'A', floor: '10', axis: '18', isDuplex: true
 });
 for (const invalid of ['', 'A.07', 'A.07.01.99', 'A..01', 'A.07.01-bad', null]) {
  assert.equal(parseApartmentCode(invalid), null);
 }
});

test('validates CMS hero mapping schema and rejects invalid geometry or unknown views', () => {
 const validConfig = {
  schemaVersion: HERO_MAPPING_SCHEMA_VERSION,
  projectId: ISP_PROJECT,
  defaultOverviewViewKey: 'view-3',
  views: [
   {key: 'view-1', priority: 1, label: 'View 1'},
   {key: 'view-2', priority: 2, label: 'View 2'},
   {key: 'view-3', priority: 3, label: 'View 3', isOverviewFallback: true}
  ],
  rules: [
   {
    viewKey: 'view-1',
    tower: 'A',
    axis: '01',
    floors: {'07': [rect(0.2, 0.3, 0.05, 0.04)], '03A': [rect(0.2, 0.5, 0.05, 0.04)]}
   }
  ],
  units: {
   'A.10.18': {
    geometryKind: 'duplex',
    views: {
     'view-2': {polygons: [rect(0.6, 0.4, 0.06, 0.08)]}
    }
   }
  }
 };
 assert.deepEqual(validateHeroViewMapping(validConfig), {valid: true});
 assert.equal(validateHeroViewMapping({...validConfig, schemaVersion: 99}).valid, false);
 assert.equal(validateHeroViewMapping({...validConfig, defaultOverviewViewKey: 'view-99'}).valid, false);
 assert.equal(validateHeroViewMapping({
  ...validConfig,
  units: {'A.07.01': {views: {'view-1': {polygons: [[[1.2, 0.2], [0.3, 0.3], [0.2, 0.4]]]}}}}
 }).valid, false);
 assert.equal(validateHeroViewMapping({
  ...validConfig,
  units: {'A.07.01': {views: {'view-1': {polygons: [[[0.1, 0.2], [0.3, 0.4]]]}}}}
 }).valid, false);
 assert.equal(validateHeroViewMapping({
  ...validConfig,
  units: {'A.07.01': {views: {'unknown-view': {polygons: [rect(0.1, 0.1, 0.1, 0.1)]}}}}
 }).valid, false);
});

test('resolves single-view, multi-view priority, corner, duplex, courtyard, manual switch, and unmapped fallback', () => {
 const mapping = {
  schemaVersion: HERO_MAPPING_SCHEMA_VERSION,
  projectId: ISP_PROJECT,
  defaultOverviewViewKey: 'view-3',
  views: [
   {key: 'view-1', priority: 1, label: 'View 1'},
   {key: 'view-2', priority: 2, label: 'View 2'},
   {key: 'view-3', priority: 3, label: 'View 3', isOverviewFallback: true}
  ],
  rules: [
   // Courtyard unit A.07.01 IS visible on view-1 (visibility never inferred from balcony/view name)
   {viewKey: 'view-1', tower: 'A', axis: '01', floors: {'07': [rect(0.22, 0.42, 0.04, 0.03)], '12A': [rect(0.22, 0.28, 0.04, 0.03)]}},
   // Corner unit B.12B.01 visible on both view-1 and view-2 (view-2 has higher priority/clarity)
   {viewKey: 'view-1', tower: 'B', axis: '01', priority: 2, clarity: 60, geometryKind: 'corner', floors: {'12B': [rect(0.70, 0.30, 0.03, 0.03), rect(0.73, 0.30, 0.02, 0.03)]}},
   {viewKey: 'view-2', tower: 'B', axis: '01', priority: 1, clarity: 95, geometryKind: 'corner', floors: {'12B': [rect(0.35, 0.31, 0.04, 0.03), rect(0.39, 0.31, 0.03, 0.03)]}}
  ],
  units: {
   // Duplex unit spanning two stories
   'A.10.18': {
    geometryKind: 'duplex',
    views: {
     'view-2': {polygons: [rect(0.55, 0.34, 0.05, 0.07)], priority: 1}
    }
   }
  }
 };

 // Case A: visible on 1 view (even with courtyard view label)
 const courtyardVisible = resolveUnitHeroView({
  unitCode: 'A.07.01',
  masterUnit: {unit_code: 'A.07.01', view: 'Công viên nội khu', balcony: 'Tây Nam'},
  availableViews,
  mapping
 });
 assert.equal(courtyardVisible.mode, 'auto-mapped');
 assert.equal(courtyardVisible.status, 'mapped_single');
 assert.equal(courtyardVisible.asset.key, 'view-1');
 assert.equal(courtyardVisible.polygons.length, 1);
 assert.equal(courtyardVisible.geometryKind, 'standard');

 // Case B: visible on multiple views -> picks priority 1 (view-2), corner has 2 polygons
 const multiCorner = resolveUnitHeroView({
  unitCode: 'B.12B.01',
  availableViews,
  mapping
 });
 assert.equal(multiCorner.mode, 'auto-mapped');
 assert.equal(multiCorner.status, 'mapped_multi');
 assert.equal(multiCorner.asset.key, 'view-2');
 assert.equal(multiCorner.polygons.length, 2);
 assert.equal(multiCorner.geometryKind, 'corner');

 // Manual switch to view-1 updates polygons to view-1's coordinates
 const multiManualView1 = resolveUnitHeroView({
  unitCode: 'B.12B.01',
  availableViews,
  mapping,
  manualViewKey: 'view-1'
 });
 assert.equal(multiManualView1.mode, 'manual-mapped');
 assert.equal(multiManualView1.asset.key, 'view-1');
 assert.deepEqual(multiManualView1.polygons, mapping.rules[1].floors['12B']);

 // Manual switch to view-3 (where unit is not visible) removes red highlight
 const multiManualView3 = resolveUnitHeroView({
  unitCode: 'B.12B.01',
  availableViews,
  mapping,
  manualViewKey: 'view-3'
 });
 assert.equal(multiManualView3.mode, 'manual-unmapped');
 assert.equal(multiManualView3.asset.key, 'view-3');
 assert.deepEqual(multiManualView3.polygons, []);

 // Duplex unit resolves with duplex geometryKind
 const duplex = resolveUnitHeroView({
  unitCode: 'A.10.18',
  masterUnit: {unit_code: 'A.10.18', unit_type: 'Duplex'},
  availableViews,
  mapping
 });
 assert.equal(duplex.mode, 'auto-mapped');
 assert.equal(duplex.asset.key, 'view-2');
 assert.equal(duplex.geometryKind, 'duplex');

 // Case C (with confirmed overview fallback): uses view-3 with NO red highlight
 const unmappedWithOverview = resolveUnitHeroView({
  unitCode: 'B.02.10',
  masterUnit: {unit_code: 'B.02.10', view: 'Công viên nội khu'},
  availableViews,
  mapping
 });
 assert.equal(unmappedWithOverview.mode, 'overview-fallback');
 assert.equal(unmappedWithOverview.status, 'unmapped');
 assert.equal(unmappedWithOverview.asset.key, 'view-3');
 assert.deepEqual(unmappedWithOverview.polygons, []);

 // Case C (without confirmed overview fallback): keeps placeholder (asset: null)
 const mappingNoOverview = {...mapping, defaultOverviewViewKey: null};
 const unmappedPlaceholder = resolveUnitHeroView({
  unitCode: 'B.02.10',
  availableViews,
  mapping: mappingNoOverview
 });
 assert.equal(unmappedPlaceholder.mode, 'unmapped');
 assert.equal(unmappedPlaceholder.asset, null);
 assert.deepEqual(unmappedPlaceholder.polygons, []);
});

test('supports adding a new CMS perspective view without code changes and converts normalized polygons to SVG', () => {
 const view4 = {key: 'view-4', label: 'View 4', width: 2000, height: 1200, url: '/v1/cms/admin/team-media/v4'};
 assert.equal(heroFrameHeight(view4), 691);
 const mapping = {
  schemaVersion: HERO_MAPPING_SCHEMA_VERSION,
  projectId: 'future-project',
  defaultOverviewViewKey: null,
  views: [{key: 'view-4', priority: 1, label: 'View 4'}],
  units: {
   'C.15.08': {views: {'view-4': {polygons: [rect(0.25, 0.5, 0.1, 0.05)]}}}
  }
 };
 const resolved = resolveUnitHeroView({
  unitCode: 'C.15.08',
  availableViews: [view4],
  mapping
 });
 assert.equal(resolved.asset.key, 'view-4');
 assert.deepEqual(
  normalizedPolygonsToSvgStrings(resolved.polygons, view4.width, view4.height),
  ['500,600 700,600 700,660 500,660']
 );
});

test('audits all 922 Imperia Sensa Park master units against verified View 2 Discovery mapping', () => {
 const expandedUnits = ispMasterSeed.units.map(([unit_code, key, floor]) => ({
  ...ispMasterSeed.records[key],
  unit_code,
  floor
 }));
 assert.equal(expandedUnits.length, 922);

 // Every single one of the 922 official units parses cleanly
 for (const unit of expandedUnits) {
  const parsed = parseApartmentCode(unit.unit_code, unit);
  assert.ok(parsed, `Expected ${unit.unit_code} to parse`);
  assert.equal(parsed.tower, unit.tower);
  assert.equal(parsed.floor, unit.floor);
 }

 // Verified View 2 Discovery mapping passes strict schema validation
 assert.deepEqual(validateHeroViewMapping(ISP_HERO_VIEW_MAPPING), {valid: true});
 assert.equal(ISP_HERO_VIEW_MAPPING.defaultOverviewViewKey, 'view-2');

 const audit = auditHeroMapping(expandedUnits, ISP_HERO_VIEW_MAPPING, availableViews);
 assert.equal(audit.total, 922);
 assert.equal(audit.mappedTotal, 221);
 assert.equal(audit.mappedSingleCount, 221);
 assert.equal(audit.mappedMultiCount, 0);
 assert.equal(audit.unmappedCount, 701);
 assert.equal(audit.byTower.A.mappedSingle, 134);
 assert.equal(audit.byTower.B.mappedSingle, 87);
 assert.equal(audit.duplex.total, 24);
 assert.equal(audit.duplex.mapped, 16);
 assert.equal(audit.duplex.unmapped, 8);
 assert.equal(audit.byView['view-2'], 221);

 // Spot-check representative real Imperia units on View 2:
 // 1. Tower A mid-floor standard unit
 const a0717 = resolveUnitHeroView({unitCode: 'A.07.17', availableViews, mapping: ISP_HERO_VIEW_MAPPING});
 assert.equal(a0717.mode, 'auto-mapped');
 assert.equal(a0717.asset.key, 'view-2');
 assert.equal(a0717.polygons.length, 1);

 // 2. Tower B courtyard-facing unit that IS visible on View 2 (never wrongly hidden by view name)
 const b0702Master = expandedUnits.find(u => u.unit_code === 'B.07.02');
 const b0702 = resolveUnitHeroView({unitCode: 'B.07.02', masterUnit: b0702Master, availableViews, mapping: ISP_HERO_VIEW_MAPPING});
 assert.equal(b0702.mode, 'auto-mapped');
 assert.equal(b0702.asset.key, 'view-2');
 assert.equal(b0702.polygons.length, 1);

 // 3. Tower A & B Duplex units span two stories (2 polygons)
 const a1018 = resolveUnitHeroView({unitCode: 'A.10.18', masterUnit: expandedUnits.find(u => u.unit_code === 'A.10.18'), availableViews, mapping: ISP_HERO_VIEW_MAPPING});
 assert.equal(a1018.mode, 'auto-mapped');
 assert.equal(a1018.geometryKind, 'duplex');
 assert.equal(a1018.polygons.length, 2);

 const b12b03 = resolveUnitHeroView({unitCode: 'B.12B.03', masterUnit: expandedUnits.find(u => u.unit_code === 'B.12B.03'), availableViews, mapping: ISP_HERO_VIEW_MAPPING});
 assert.equal(b12b03.mode, 'auto-mapped');
 assert.equal(b12b03.geometryKind, 'duplex');
 assert.equal(b12b03.polygons.length, 2);

 // 4. Special floor/axis & Floor 25 merged 3PN & odd-floor shifted unit
 for (const code of ['A.03A.12B', 'A.12A.15', 'B.11.03', 'A.25.12A', 'A.25.12', 'B.25.03']) {
  const res = resolveUnitHeroView({unitCode: code, availableViews, mapping: ISP_HERO_VIEW_MAPPING});
  assert.equal(res.mode, 'auto-mapped', `Expected ${code} to auto-map on View 2`);
  assert.equal(res.asset.key, 'view-2');
  assert.ok(res.polygons.length >= 1);
 }

 // 5. Unit not visible on View 2 falls back to View 2 overview with ZERO red highlight
 const a0701 = resolveUnitHeroView({unitCode: 'A.07.01', masterUnit: expandedUnits.find(u => u.unit_code === 'A.07.01'), availableViews, mapping: ISP_HERO_VIEW_MAPPING});
 assert.equal(a0701.mode, 'overview-fallback');
 assert.equal(a0701.status, 'unmapped');
 assert.equal(a0701.asset.key, 'view-2');
 assert.deepEqual(a0701.polygons, []);

 // 6. Manual view switch to unmapped View 1 clears red highlight cleanly
 const a0717Manual = resolveUnitHeroView({unitCode: 'A.07.17', availableViews, mapping: ISP_HERO_VIEW_MAPPING, manualViewKey: 'view-1'});
 assert.equal(a0717Manual.mode, 'manual-unmapped');
 assert.equal(a0717Manual.asset.key, 'view-1');
 assert.deepEqual(a0717Manual.polygons, []);

 // Preview-only interactive axis guide lists all 221 mapped units on view-2 and none on unmapped views
 assert.equal(mappedUnitsForHeroView(ISP_HERO_VIEW_MAPPING, 'view-2').length, 221);
 assert.equal(mappedUnitsForHeroView(ISP_HERO_VIEW_MAPPING, 'view-1').length, 0);

 // Project resolver returns Imperia mapping for Imperia and empty for unrelated projects
 assert.equal(projectHeroMapping({id: ISP_PROJECT}), ISP_HERO_VIEW_MAPPING);
 assert.equal(projectHeroMapping({id: 'vinhomes-saigon-park'}).views.length, 0);
});
