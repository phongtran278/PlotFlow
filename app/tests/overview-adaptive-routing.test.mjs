import test from "node:test";
import assert from "node:assert/strict";
import { connectorsConflict, countConnectorObstacleHits, routeOverviewConnectors } from "../src/product/overviewConnectorGeometry.js";

function assertComplete(connectors, boxes, frame, avoid = []) {
  const routes = routeOverviewConnectors(connectors, { boxes, frame, avoid, strict: true, adaptive: true, clearance: 4 });
  assert.equal(routes?.length, connectors.length);
  assert.equal(new Set(routes.map(route => route.code)).size, connectors.length);
  assert.equal(countConnectorObstacleHits(routes, avoid), 0);
  for (const [index, route] of routes.entries()) {
    assert.deepEqual(route.points.at(-1), connectors.find(c => c.code === route.code).b);
    assert.ok(route.segments.every(({ a, b }) => a.x === b.x || a.y === b.y));
    assert.equal(countConnectorObstacleHits([route], boxes.filter(box => box.code !== route.code)), 0);
    for (const other of routes.slice(0, index)) {
      assert.ok(route.segments.every(a => other.segments.every(b => !connectorsConflict(a, b))));
    }
  }
  return routes;
}

for (const count of [1, 2, 5, 9, 14, 16, 26, 43, 64]) {
  test(`orthogonal routing scales with ${count} cards`, () => {
    const rows = Math.ceil(count / 2);
    const frame = { x: 0, y: 0, width: 1000, height: Math.max(700, rows * 24 + 40) };
    const boxes = Array.from({ length: count }, (_, i) => ({
      code: String(i), x: i < rows ? 10 : 920, y: 20 + (i % rows) * 24, width: 70, height: 14,
    }));
    const connectors = boxes.map((box, index) => ({
      code: box.code, b: { x: index < rows ? 360 : 640, y: box.y + 7 },
    }));
    assertComplete(connectors, boxes, frame, [{ x: 470, y: 100, width: 60, height: 150 }]);
  });
}

test("adaptive routes around clusters and protected map legends in translated coordinate systems", () => {
  // An anonymized irregular cluster: closely spaced lot endpoints, long wires
  // around a right-side legend, asymmetric slopes and different screen offsets.
  const points = [[501.409253462587, 333.522336], [497.84741346258704, 341.371968], [481.4621334625871, 339.028032], [463.788933462587, 352.60511999999994], [428.11069346258705, 378.04972799999996], [417.95421346258706, 383.79398399999997], [421.442613462587, 388.31116799999995], [406.71245346258706, 411.637632], [394.0195734625871, 423.52464], [379.7273334625871, 423.94396800000004], [354.62037346258717, 449.7608640000001], [345.224133462587, 458.03788799999995], [329.7269334625871, 453.931296], [330.753733462587, 455.23295999999993], [327.2748534625871, 453.7370879999999], [327.4298934625871, 472.79904000000005]];
  const width = 950.0151469251741, height = 672;
  const relative = points.map(([x,y], i)=>({code:String(i).padStart(2,"0"),b:{x,y}}));
  const sorted = [...relative].sort((a,b)=>a.b.x-b.b.x);
  const rects = [[.276,.167,.535,.244],[.757,.166,.848,.213],[.857,.185,.957,.273],
    [.184,.793,.280,.964],[.286,.870,.380,.965],[.392,.908,.490,.964],[.577,.908,.673,.964],
    [.761,.482,.845,.514],[.761,.524,.845,.556],[.761,.569,.845,.605],
    [.761,.619,.845,.653],[.731,.689,.845,.737],[.182,.330,.234,.411]];
  for (const offset of [0, 204.99242653741294]) {
    const frame = { x: offset, y: 100, width, height: 572 };
    const boxes = [sorted.slice(0,8),sorted.slice(8)].flatMap((stack,side)=>
      stack.sort((a,b)=>a.b.y-b.b.y).map((c,i)=>({code:c.code,x:Math.round(204.99242653741294 + (side ? width-38.2 : 3)) - 204.99242653741294 + offset,
        y:Math.round(100+(572-40.4)*i/7),width:35.2,height:40.4})));
    const connectors = relative.map(c=>({code:c.code,b:{x:offset+c.b.x,y:c.b.y}}));
    const avoid = rects.map(([a,b,c,d])=>({x:offset+a*width,y:b*height,width:(c-a)*width,height:(d-b)*height}));
    assertComplete(connectors, boxes, frame, avoid);
  }
});

test("adaptive routing fails safely for coincident endpoints or an impenetrable obstacle", () => {
  const frame = { x: 0, y: 0, width: 120, height: 100 };
  const a = { code: "a", a: { x: 10, y: 20 }, b: { x: 110, y: 50 } };
  const b = { code: "b", a: { x: 10, y: 80 }, b: a.b };
  assert.equal(routeOverviewConnectors([a,b], {frame, strict:true, adaptive:true}), null);
  assert.equal(routeOverviewConnectors([a], {frame, strict:true, adaptive:true,
    avoid:[{x:50,y:0,width:20,height:100}]}), null);
});
