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

import {buildNativeLotVectorIndex,resolveNativeLotVector,replaceAutomaticHighlight} from "../src/product/overviewAutoShapeGeometry.js";
test("native vector lookup rejects changed PDF, ambiguity, and neighboring labels",()=>{
 const p={width:100,height:100}, m={bbox:{x0:12,y0:12,x1:14,y1:14}};
 const poly=[1000000,1000000,2000000,1000000,2000000,2000000,1000000,2000000];
 const data={pdfSha256:"fixture",scale:10000000,polygons:[poly]};
 assert.throws(()=>buildNativeLotVectorIndex(data,"wrong"));
 const cells=buildNativeLotVectorIndex(data,"fixture");
 assert.equal(resolveNativeLotVector(cells,m,p,{"AS-1":[m]},"AS-1").length,4);
 assert.equal(resolveNativeLotVector(buildNativeLotVectorIndex({...data,polygons:[poly,poly]},"fixture"),m,p,{},"AS-1"),null);
 assert.equal(resolveNativeLotVector(cells,m,p,{"AS-2":[{bbox:{x0:15,y0:15,x1:16,y1:16}}]},"AS-1"),null);
});
test("explicit retry keeps id/style; never overwrites manual or asynchronously modified record",()=>{
 const base={id:"preserve",shapeSource:"auto",points:pts,style:{fill:"red"}};
 const next={id:"new",shapeSource:"auto",points:pts.slice(0,4),style:{fill:"blue"}};
 const result=replaceAutomaticHighlight([base],base,next);
 assert.equal(result[0].id,"preserve");
 assert.deepEqual(result[0].style,base.style);
 assert.equal(result[0].points.length,4);
 const manual={...base,shapeSource:"manual"};
 assert.equal(replaceAutomaticHighlight([manual],manual,next),null);
 assert.equal(replaceAutomaticHighlight([{...base}],base,next),null);
});

import {highlightPresetPoints} from "../src/product/overviewAutoShapeGeometry.js";
test("explicit manual reset preserves identity and style and rejects stale or missing detections",()=>{
 const old={id:"manual",shapeSource:"manual",points:pts,style:{fill:"red"}};
 const candidate={id:"new",shapeSource:"auto",points:pts.slice(0,4)};
 assert.equal(replaceAutomaticHighlight([old],old,candidate),null);
 const result=replaceAutomaticHighlight([old],old,candidate,{allowManualReset:true});
 assert.equal(result[0].id,old.id);
 assert.equal(result[0].style,old.style);
 assert.equal(highlightSource(result[0]),"auto");
 assert.equal(highlightSource(old),"manual");
 assert.equal(replaceAutomaticHighlight([{...old}],old,candidate,{allowManualReset:true}),null);
 assert.equal(replaceAutomaticHighlight([old],old,null,{allowManualReset:true}),null);
});
test("drag presets contain exact vertex counts and fit bounding box in every direction",()=>{
 const a={x:10,y:20},b={x:30,y:50};
 for(const [kind,n] of [["rectangle",4],["triangle",3],["pentagon",5],["hexagon",6],["octagon",8]]){
  const p=highlightPresetPoints(kind,a,b);
  assert.equal(p.length,n);assert.deepEqual(p,highlightPresetPoints(kind,b,a));
  assert.equal(Math.min(...p.map(q=>q.x)),10);assert.equal(Math.max(...p.map(q=>q.x)),30);
  assert.equal(Math.min(...p.map(q=>q.y)),20);assert.equal(Math.max(...p.map(q=>q.y)),50);
 }
 assert.deepEqual(highlightPresetPoints("rectangle",a,a),[]);
 assert.deepEqual(highlightPresetPoints("pen",a,b),[]);
});

import {highlightHistoryChange,applyHighlightHistory} from "../src/product/overviewAutoShapeGeometry.js";
test("highlight undo/redo preserves unrelated automatic records and ignores reprojection",()=>{
 const a={id:"a",shapeSource:"auto",points:pts,pagePoints:pts,style:{fill:"red"}};
 const b={...a,shapeSource:"manual",pagePoints:pts.slice(0,4),points:pts.slice(0,4)};
 const other={id:"b",shapeSource:"auto",points:pts};
 const change=highlightHistoryChange([a],[b]);
 assert.equal(change.length,1);
 const reprojected={...b,points:b.points.map(p=>({...p,x:p.x+.1}))};
 const undone=applyHighlightHistory([reprojected,other],change,"undo");
 assert.deepEqual(undone,[a,other]);
 assert.deepEqual(applyHighlightHistory(undone,change,"redo"),[b,other]);
 assert.equal(applyHighlightHistory([{...b,style:{fill:"blue"}},other],change,"undo"),null);
 assert.deepEqual(highlightHistoryChange([b],[reprojected]),[]);
});
test("highlight undo and redo for creation and deletion",()=>{
 const a={id:"a",points:pts,shapeSource:"manual"};
 const change=highlightHistoryChange([],[a]);
 assert.deepEqual(applyHighlightHistory([a],change,"undo"),[]);
 assert.deepEqual(applyHighlightHistory([],change,"redo"),[a]);
 const removed=highlightHistoryChange([a],[]);
 assert.deepEqual(applyHighlightHistory([],removed,"undo"),[a]);
});

import {NATIVE_AUTO_GEOMETRY_VERSION,needsNativeAutoUpgrade} from "../src/product/overviewAutoShapeGeometry.js";
test("native version migration updates only 16 legacy Auto records among 24 lots",()=>{
 const rows=Array.from({length:24},(_,i)=>({id:"lot-"+i,unitCode:"LOT-"+i,shapeSource:i<16?"auto":"manual",autoSource:"native-masterplan",points:pts,pagePoints:pts,style:{fill:"red"}}));
 let result=rows;
 for(const row of rows){
   const matching=result.filter(s=>s.unitCode===row.unitCode);
   if(!needsNativeAutoUpgrade(matching))continue;
   const candidate={...row,id:"replacement",shapeSource:"auto",autoGeometryVersion:NATIVE_AUTO_GEOMETRY_VERSION,points:pts.slice(0,4),pagePoints:pts.slice(0,4),style:{fill:"blue"}};
   result=replaceAutomaticHighlight(result,row,candidate);
 }
 assert.equal(result.length,24);
 assert.equal(result.filter(s=>s.autoGeometryVersion===NATIVE_AUTO_GEOMETRY_VERSION).length,16);
 for(let i=0;i<24;i++){assert.equal(result[i].id,rows[i].id);assert.equal(result[i].style,rows[i].style);if(i>=16)assert.equal(result[i],rows[i]);assert.equal(needsNativeAutoUpgrade([result[i]]),false);}
});
test("migration skips Manual, duplicates, current and future versions; rejects concurrent edits",()=>{
 const old={id:"a",shapeSource:"auto",points:pts};
 assert.equal(needsNativeAutoUpgrade([old]),true);
 assert.equal(needsNativeAutoUpgrade([{...old,shapeSource:"manual",autoSource:"native-masterplan"}]),false);
 assert.equal(needsNativeAutoUpgrade([old,{...old,id:"b"}]),false);
 assert.equal(needsNativeAutoUpgrade([{...old,autoGeometryVersion:NATIVE_AUTO_GEOMETRY_VERSION}]),false);
 assert.equal(needsNativeAutoUpgrade([{...old,autoGeometryVersion:NATIVE_AUTO_GEOMETRY_VERSION+1}]),false);
 assert.equal(needsNativeAutoUpgrade([]),false);
 assert.equal(replaceAutomaticHighlight([{...old,shapeSource:"manual"}],old,{...old,autoGeometryVersion:2}),null);
 assert.equal(replaceAutomaticHighlight([old],old,null),null);
});
