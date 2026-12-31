import test from "node:test";
import assert from "node:assert/strict";
import { completeConnectorRoutes, connectorIssues, cardPort, normalizeWaypoint, snapWaypoint } from "../src/product/overviewConnectorEditor.js";
const frame = { x: 0, y: 0, width: 1000, height: 700 };
for (const n of [1, 2, 16, 43, 64]) {
  test("never loses a resolved connector when the solver is partial: " + n, () => {
    const segments = Array.from({ length: n }, (_, i) => ({ code: String(i), a: { x: 20, y: i * 8 }, b: { x: 980, y: i * 8 } }));
    const routes = completeConnectorRoutes(segments, [], {}, frame, []);
    assert.equal(routes.length, n);
    assert.ok(routes.every(r => r.fallback && r.points.length === 2));
    assert.equal(connectorIssues(routes, []).size, n);
  });
}
test("manual points and card-relative port override solver and scale with artwork", () => {
  const segment = { code:"A", a:{ x:10,y:10 }, b:{ x:900,y:600 } };
  const box = { code:"A",x:0,y:0,width:100,height:100 };
  const preferences = { A:{ mode:"manual", locked:true, points:[{x:.5,y:.5}],port:{x:1,y:.25} } };
  const [r] = completeConnectorRoutes([segment], [{code:"A",points:[segment.a,segment.b]}], preferences, frame, [box]);
  assert.deepEqual(r.points, [{x:100,y:25},{x:500,y:350},segment.b]);
  assert.equal(r.fallback,false);
  assert.deepEqual(normalizeWaypoint(r.points[1],frame),{x:.5,y:.5});
  const [resized] = completeConnectorRoutes([segment], [], preferences, {...frame,width:2000}, [{...box,width:200}]);
  assert.deepEqual(resized.points.slice(0,2),[{x:200,y:25},{x:1000,y:350}]);
});
test("crossing and obstructed wires are retained and reported by code", () => {
  const segments = [{code:"A",a:{x:0,y:0},b:{x:100,y:100}},{code:"B",a:{x:0,y:100},b:{x:100,y:0}}];
  const routes = completeConnectorRoutes(segments, [], {}, frame, []);
  const issues = connectorIssues(routes,[{code:"C",x:40,y:40,width:20,height:20}]);
  assert.equal(routes.length,2);
  assert.ok(issues.get("A").includes("Giao / trùng B"));
  assert.ok(issues.get("B").includes("Giao / trùng A"));
  assert.ok(issues.get("A").includes("Chạm card C"));
});
test("card attachment is restricted to its edge and Shift snaps to angle", () => {
  assert.deepEqual(cardPort({x:95,y:45},{x:0,y:0,width:100,height:100}),{x:1,y:.45});
  const p = snapWaypoint({x:50,y:48},{x:0,y:0});
  assert.ok(Math.abs(p.x-p.y)<1e-6);
});
