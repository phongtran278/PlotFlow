import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { connectorsConflict, countConnectorObstacleHits, routeOverviewConnectors } from "../src/product/overviewConnectorGeometry.js";
import { overviewProtectedMapAreas, overviewConnectorObstacles, overviewRightLabelBoxes, overlapsOverviewArea } from "../src/product/overviewProtectedMapAreas.js";
import { artworkContentBounds } from "../src/product/overviewMasterplanHeader.js";
import { ALL_OVERVIEW_GROUP, overviewDiagonalLimit } from "../src/product/overviewHandoverGroups.js";

// Run the DOM-independent solver directly with captured normalized lot positions.
// No browser, fabricated route output, or duplicated layout algorithm is used.
const source = readFileSync(new URL("../src/product/OverviewArrangeLogicRuntimeV3.jsx", import.meta.url), "utf8");
const constants = source.slice(source.indexOf("const EDGE_PAD_PX"), source.indexOf("function readJson"));
const functions = source.slice(source.indexOf("    function arrangedScale"), source.indexOf("    function supportsCorners"));
const score = source.slice(source.indexOf("    function layoutScore"), source.indexOf("    function findSolution"));
const makeSolver = new Function("items", "bounds", "stage", "ui", "currentGroup", "pdfBounds", "safeArea",
  "overviewDiagonalLimit", "ALL_OVERVIEW_GROUP", "overviewProtectedMapAreas", "overviewConnectorObstacles",
  "overviewRightLabelBoxes", "overlapsOverviewArea", "routeOverviewConnectors", "countConnectorObstacleHits", "t",
  constants + functions + score + "; return {solve, scaleRatios, arrangedScale, layoutBoxes, connectorRoutes};");

const positions = [[.3444944,.675204],[.3470754,.675493],[.3481563,.67743],[.4147508,.630245],
  [.4399448,.571122],[.4881911,.52471],[.4506357,.562574],[.5277908,.496313],
  [.5240416,.507994],[.4281115,.612556],[.3732787,.669287],[.363388,.681604],
  [.3446576,.70357],[.4436167,.577844],[.3997066,.630869],[.5067942,.504506]];
function setup(points, baseScale, height = 616) {
  const width = height * 42000 / 29709;
  const bounds = { x: (1360-width)/2, y: 0, width, height };
  const stage = { dataset: { overviewProjectId: "vinhomes-saigon-park", overviewGroup: "Giãn xây",
    overviewDiagonalLimit: "2", pfPdfX: bounds.x, pfPdfY: 0, pfPdfWidth: width, pfPdfHeight: height }};
  const items = points.map(([x,y],i)=>({code: String(i).padStart(2,"0"), rawWidth: 176, rawHeight: 202,
    baseScale, anchor:{x,y,resolved:true}}));
  const safeArea = b => {
    const topPx = artworkContentBounds(stage).y - b.y;
    return {topPx,bottomPx:0,heightPx:b.height-topPx};
  };
  const solver = makeSolver(items,bounds,stage,{gap:14},()=>stage.dataset.overviewGroup,()=>bounds,safeArea,
    overviewDiagonalLimit,ALL_OVERVIEW_GROUP,overviewProtectedMapAreas,overviewConnectorObstacles,overviewRightLabelBoxes,
    overlapsOverviewArea,routeOverviewConnectors,countConnectorObstacleHits,x=>x);
  return {solver,items,bounds,stage};
}

test("16 irregular lots on a narrower PDF find a complete non-crossing layout from 100% cards", () => {
  const {solver,items,bounds,stage} = setup(positions,1);
  const result = solver.solve("smart");
  assert.ok(result.feasible);
  assert.ok(result.ratio >= .22, "avoid the minimum-size fallback for this fixture");
  const boxes = solver.layoutBoxes(result.layout,result.ratio,bounds);
  const routes = solver.connectorRoutes(result.layout,result.ratio,bounds);
  assert.equal(boxes?.length,16);
  assert.equal(routes?.length,16);
  assert.equal(new Set(routes.map(r=>r.code)).size,16);
  assert.equal(countConnectorObstacleHits(routes,overviewConnectorObstacles(stage.dataset.overviewProjectId,{...bounds,x:0,y:0})),0);
  for (const [i,route] of routes.entries()) {
    assert.ok(route.segments.every(s=>s.a.x===s.b.x || s.a.y===s.b.y));
    assert.ok(routes.slice(0,i).every(other=>route.segments.every(a=>other.segments.every(b=>!connectorsConflict(a,b)))));
    assert.equal(countConnectorObstacleHits([route],boxes.filter(b=>b.code!==route.code)),0);
    const anchor = items.find(item=>item.code===route.code).anchor;
    assert.deepEqual(route.points.at(-1),{x:anchor.x*bounds.width,y:anchor.y*bounds.height});
  }
});
test("previous minimum-size cards can grow back and never fall below the configured floor", () => {
  for (const count of [1,2,5,10,16,30,43]) {
    const points = Array.from({length:count},(_,i)=>positions[i%positions.length]);
    const {solver,items} = setup(points,.2);
    const sizes = solver.scaleRatios().map(r=>solver.arrangedScale(items[0],r));
    assert.equal(sizes[0],1);
    assert.ok(sizes.every(s=>s>=.2-1e-8));
    assert.ok(sizes.every((s,i)=>i===0 || sizes[i-1]>=s));
  }
  const {solver,items,bounds} = setup([[.48,.5]],.2);
  const result = solver.solve("smart");
  assert.ok(result.feasible);
  assert.ok(solver.arrangedScale(items[0],result.ratio) >= .8);
  assert.equal(solver.connectorRoutes(result.layout,result.ratio,bounds)?.length,1);
});
