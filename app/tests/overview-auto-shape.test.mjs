import test from "node:test";
import assert from "node:assert/strict";
import {cropToPagePoints,pageToStage,stageToPage,addAutoShape,interiorHighlightPoint} from "../src/product/overviewAutoShapeGeometry.js";
const page={width:2000,height:1400},crop={x:500,y:300,w:24,h:18};
const pts=[{x:.2,y:.2},{x:.8,y:.2},{x:.9,y:.5},{x:.7,y:.8},{x:.2,y:.8}];
test("five corners preserve page geometry through resize and letterboxing",()=>{
 const p=cropToPagePoints(pts,crop,page);
 assert.equal(p.length,5);
 assert.equal(p[0].x,(500+.2*24)/2000);
 for(const b of [{x:100,y:0,width:800,height:560,stageWidth:1000,stageHeight:560},{x:0,y:50,width:600,height:420,stageWidth:600,stageHeight:520}]) {
  for(const q of p){const v=stageToPage(pageToStage(q,b),b);assert.ok(Math.abs(v.x-q.x)<1e-12&&Math.abs(v.y-q.y)<1e-12);}
 }
});
test("four corners and invalid geometry",()=>{
 assert.equal(cropToPagePoints(pts.slice(0,4),crop,page).length,4);
 assert.throws(()=>cropToPagePoints(pts,{...crop,w:0},page));
 assert.throws(()=>cropToPagePoints([{x:NaN,y:0},...pts],crop,page));
 assert.throws(()=>pageToStage(pts[0],{x:0,y:0,width:0,height:1,stageWidth:1,stageHeight:1}));
});
test("auto shape never replaces manual shape or existing refined auto shape",()=>{
 const manual={id:"manual",points:pts};const auto={id:"a",unitCode:"TL-01",autoSource:"native-masterplan",points:pts};
 const first=addAutoShape([manual],auto);assert.equal(first.shapes.length,2);assert.equal(first.shapes[0],manual);
 const second=addAutoShape(first.shapes,{...auto,id:"b",points:[]});assert.equal(second.shapes,first.shapes);assert.equal(second.id,"a");
});

test("a connector to a concave highlight stays inside the polygon", () => {
  const points = [[0, 0], [5, 0], [5, 5], [4, 5], [4, 1], [1, 1], [1, 5], [0, 5]]
    .map(([x, y]) => ({ x, y }));
  const { x, y } = interiorHighlightPoint(points);
  assert.ok(x > 0 && x < 5 && y > 0 && y < 5);
  assert.ok(y < 1 || x < 1 || x > 4);
  assert.equal(interiorHighlightPoint(points.map(({ x }) => ({ x, y: 0 }))), null);
});


import {matchPageCenter} from "../src/product/overviewAutoShapeGeometry.js";
import {cropDetectionInputs} from "../src/product/overviewAutoShapeCrop.js";
test("PDF bottom-left and top-left bbox produce the same seed",()=>{
 const p={width:2000,height:1400};
 const a={x:500,y:1090,width:6,height:2};
 const b={bbox:{x0:500,y0:308,x1:506,y1:310}};
 assert.deepEqual(matchPageCenter(a,p),matchPageCenter(b,p));
 assert.deepEqual(matchPageCenter(b,p),{x:503,y:309});
 assert.throws(()=>matchPageCenter({x:NaN},p));
});
test("tile crop edges and sample-center coordinate systems align",()=>{
 const p={width:2000,height:1400};
 const a={bbox:{x0:500,y0:308,x1:506,y1:310}};
 const c={x:491,y:300,w:24,h:18};
 const {anchor}=cropDetectionInputs(a,p,c,720,540);
 assert.deepEqual(anchor,{x:.5,y:.5});
 const {anchor:off}=cropDetectionInputs(a,p,{...c,x:488},720,540);
 assert.ok(Math.abs((off.x*719+.5)/720-.625)<1e-12);
});
import {nativePolygonConflicts} from "../src/product/overviewAutoShapeGeometry.js";
test("native polygon accepts its own label but rejects neighboring code",()=>{
 const p={width:100,height:100};
 const one={bbox:{x0:12,y0:12,x1:14,y1:14}};
 const two={bbox:{x0:22,y0:12,x1:24,y1:14}};
 const index={"AS-1":[one],"AS1":[one],"AS-2":[two]};
 const poly=(right)=>[{x:.1,y:.1},{x:right,y:.1},{x:right,y:.2},{x:.1,y:.2}];
 assert.deepEqual(nativePolygonConflicts(poly(.2),one,p,index,"AS-1"),[]);
 assert.deepEqual(nativePolygonConflicts(poly(.3),one,p,index,"AS-1"),["AS-2"]);
 assert.deepEqual(nativePolygonConflicts(poly(.12),one,p,index,"AS-1"),["missing-own-anchor"]);
});

import { highlightSource, editedHighlight } from "../src/product/overviewAutoShapeGeometry.js";
test("lot source survives legacy data, manual edits and unchanged pointer moves",()=>{
 const auto={id:"a",autoSource:"native-masterplan",points:pts};
 assert.equal(highlightSource(auto),"auto");
 assert.equal(highlightSource({points:pts}),"manual");
 assert.equal(editedHighlight(auto,pts.map(p=>({...p})),null),auto);
 const changed=editedHighlight(auto,pts.map(p=>({...p,x:p.x+.01})),pts);
 assert.equal(highlightSource(changed),"manual");
 assert.equal(highlightSource(JSON.parse(JSON.stringify(changed))),"manual");
 assert.deepEqual(changed.pagePoints,pts);
});
