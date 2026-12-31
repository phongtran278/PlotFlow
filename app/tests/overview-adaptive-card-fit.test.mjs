import test from "node:test";
import assert from "node:assert/strict";
import { connectorsConflict, countConnectorObstacleHits, DENSE_GRID_CLEARANCE } from "../src/product/overviewConnectorGeometry.js";
import { overviewConnectorObstacles, overviewProtectedMapAreas, overlapsOverviewArea } from "../src/product/overviewProtectedMapAreas.js";
import { artworkContentBounds } from "../src/product/overviewMasterplanHeader.js";
import { LOT_NUMBER_LAYOUT } from "../src/product/overviewLotNumbers.js";
import { DENSE_GRID_LAYOUT, MIXED_PERIMETER_LAYOUT } from "../src/product/overviewPerimeterLayout.js";
import { createOverviewArrangeSolver } from "../src/product/overviewArrangeSolver.js";

const positions = [[.3444944,.675204],[.3470754,.675493],[.3481563,.67743],[.4147508,.630245],
  [.4399448,.571122],[.4881911,.52471],[.4506357,.562574],[.5277908,.496313],
  [.5240416,.507994],[.4281115,.612556],[.3732787,.669287],[.363388,.681604],
  [.3446576,.70357],[.4436167,.577844],[.3997066,.630869],[.5067942,.504506]];
function setup(points, baseScale, height = 616, combined = false, shortCards = []) {
  const width = height * 42000 / 29709;
  const bounds = { x: (1360-width)/2, y: 0, width, height };
  const stage = { dataset: { overviewProjectId: "vinhomes-saigon-park", overviewGroup: combined ? "Tất cả" : "Giãn xây",
    overviewDiagonalLimit: "2", pfPdfX: bounds.x, pfPdfY: 0, pfPdfWidth: width, pfPdfHeight: height }};
  const items = points.map(([x,y],i)=>({code: String(i).padStart(2,"0"), rawWidth: 176, rawHeight: shortCards.includes(i) ? 197 : 202,
    baseScale, anchor:{x,y,resolved:true}}));
  const solver = createOverviewArrangeSolver({items, bounds, projectId: stage.dataset.overviewProjectId,
    topPx: artworkContentBounds(stage).y - bounds.y, gapPreference: 14, diagonalLimit: 2, combined, saved: {}});
  return {solver,items,bounds,stage};
}

test("16 irregular lots on a narrower PDF find a complete non-crossing layout from 100% cards", () => {
  const {solver,items,bounds,stage} = setup(positions,1);
  const result = solver.resolve("smart").solution;
  assert.ok(result.feasible);
  assert.ok(result.ratio >= .22, "avoid the minimum-size fallback for this fixture");
  const boxes = solver.layoutBoxes(result.layout,result.ratio,bounds);
  const routes = result.routes;
  const padding = result.routing === DENSE_GRID_LAYOUT ? DENSE_GRID_CLEARANCE : undefined;
  assert.equal(boxes?.length,16);
  assert.equal(routes?.length,16);
  assert.equal(new Set(routes.map(r=>r.code)).size,16);
  assert.equal(countConnectorObstacleHits(routes,overviewConnectorObstacles(stage.dataset.overviewProjectId,{...bounds,x:0,y:0}),padding),0);
  for (const [i,route] of routes.entries()) {
    assert.ok(route.segments.every(s=>s.a.x===s.b.x || s.a.y===s.b.y));
    assert.ok(routes.slice(0,i).every(other=>route.segments.every(a=>other.segments.every(b=>!connectorsConflict(a,b)))));
    assert.equal(countConnectorObstacleHits([route],boxes.filter(b=>b.code!==route.code),padding),0);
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
  const result = solver.resolve("smart").solution;
  assert.ok(result.feasible);
  assert.ok(solver.arrangedScale(items[0],result.ratio) >= .8);
  assert.equal(solver.connectorRoutes(result.layout,result.ratio,bounds)?.length,1);
});


// Two synthetic clusters stress the compact PDF with very close lot endpoints.
const upperCluster = [[.438,.390],[.479,.389],[.481,.394],[.476,.419],[.475,.404],[.456,.437],[.452,.441],[.434,.490]];
const lowerCluster = [[.340,.692],[.345,.675],[.346,.676],[.349,.679],[.416,.628],[.442,.572],[.489,.523],[.452,.562],[.530,.495]];

for (const points of [upperCluster, lowerCluster]) {
  test(`default layout finds protected-area-safe wires for a tight ${points.length}-card group`, () => {
    const { solver, items, bounds, stage } = setup(points, 1, 402);
    const { mode, solution } = solver.resolve("automatic");
    assert.equal(mode, MIXED_PERIMETER_LAYOUT);
    assert.equal(solution.routes.length, points.length);
    assert.ok(solver.arrangedScale(items[0], solution.ratio) >= .34);
    const avoid = overviewConnectorObstacles(stage.dataset.overviewProjectId, { ...bounds, x: 0, y: 0 });
    assert.equal(countConnectorObstacleHits(solution.routes, avoid), 0);
  });
}

test("a dense combined group can grow beyond 24% with every numbered lot and clear map labels", () => {
  const points = [...upperCluster, ...lowerCluster, [.326, .501]];
  const { solver, items, bounds, stage } = setup(points, .24, 402, true);
  const { mode, solution } = solver.resolve(LOT_NUMBER_LAYOUT);
  assert.equal(mode, LOT_NUMBER_LAYOUT);
  assert.equal(solution.markers.length, 18);
  assert.equal(new Set(solution.markers.map(marker => marker.label)).size, 18);
  assert.ok(solver.arrangedScale(items[0], solution.ratio) >= .32);
  const boxes = solver.layoutBoxes(solution.layout, solution.ratio, bounds);
  assert.equal(boxes.length, 18);
  const areas = overviewProtectedMapAreas(stage.dataset.overviewProjectId, bounds);
  assert.ok(boxes.every((box, index) => ![...areas, ...boxes.slice(0, index)].some(area => overlapsOverviewArea(box, area))));
});


test("18 dense cards can use both wired modes at a readable size with no crossings", () => {
  const points = [...upperCluster, ...lowerCluster, [.326, .501]];
  const { solver, items, bounds, stage } = setup(points, .24, 402, true);
  for (const requested of ["automatic", MIXED_PERIMETER_LAYOUT, "smart"]) {
    const { solution } = solver.resolve(requested);
    assert.ok(solution.feasible);
    assert.equal(solution.routing, DENSE_GRID_LAYOUT);
    assert.ok(solver.arrangedScale(items[0], solution.ratio) >= .34);
    const { routes } = solution;
    assert.equal(routes?.length, 18);
    const boxes = solver.layoutBoxes(solution.layout, solution.ratio, bounds);
    const obstacles = overviewConnectorObstacles(stage.dataset.overviewProjectId, { ...bounds, x: 0, y: 0 });
    assert.equal(countConnectorObstacleHits(routes, obstacles, DENSE_GRID_CLEARANCE), 0);
    for (const [index, route] of routes.entries()) {
      assert.equal(countConnectorObstacleHits([route], boxes.filter(box => box.code !== route.code), DENSE_GRID_CLEARANCE), 0);
      assert.ok(routes.slice(0, index).every(other => route.segments.every(a =>
        other.segments.every(b => !connectorsConflict(a, b)))));
      const anchor = items.find(item => item.code === route.code).anchor;
      assert.deepEqual(route.points.at(-1), { x: anchor.x * bounds.width, y: anchor.y * bounds.height });
    }
  }
});


test("24 cards on a shorter frame still try smaller readable wired sizes", () => {
  const points = [
    [0.414, 0.4216], [0.3854, 0.6171], [0.441, 0.573], [0.502, 0.5194],
    [0.5106, 0.5211], [0.3461, 0.6735], [0.4458, 0.5678], [0.3202, 0.4774],
    [0.3623, 0.6589], [0.5116, 0.5088], [0.5101, 0.5201], [0.4148, 0.4429],
    [0.3519, 0.6702], [0.3661, 0.6516], [0.4052, 0.5946], [0.5163, 0.4895],
    [0.5078, 0.516], [0.4133, 0.4042], [0.4134, 0.4054], [0.4143, 0.4316],
    [0.4145, 0.4369], [0.4146, 0.4389], [0.4147, 0.4417], [0.5207, 0.4974],
  ];
  const {solver, items} = setup(points, .44, 616, true, [3, 15, 23]);
  const {solution} = solver.resolve("smart");
  assert.equal(solution.routing, DENSE_GRID_LAYOUT);
  assert.equal(solution.routes?.length, 24);
  assert.ok(solver.arrangedScale(items[0], solution.ratio) >= .40);
});
