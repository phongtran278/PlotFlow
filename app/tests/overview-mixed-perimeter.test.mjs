import test from "node:test";
import assert from "node:assert/strict";
import { adaptivePerimeterLayout } from "../src/product/overviewPerimeterLayout.js";
import { routeOverviewPerimeter, connectorsConflict, countConnectorObstacleHits } from "../src/product/overviewConnectorGeometry.js";
import { overviewProtectedMapAreas, overviewConnectorObstacles, overlapsOverviewArea } from "../src/product/overviewProtectedMapAreas.js";

const points = [[.3444944,.675204],[.3470754,.675493],[.3481563,.67743],[.4147508,.630245],
  [.4399448,.571122],[.4881911,.52471],[.4506357,.562574],[.5277908,.496313],
  [.5240416,.507994],[.4281115,.612556],[.3732787,.669287],[.363388,.681604],
  [.3446576,.70357],[.4436167,.577844],[.3997066,.630869],[.5067942,.504506]];
const projectId="vinhomes-saigon-park";
function evaluate(points, height, scale, gap, inset, penalty, x=0) {
  const width=height*42000/29709, bounds={x,y:0,width,height};
  const top=height*4420/29709,frame={x,y:top,width,height:height-top};
  const protectedAreas=overviewProtectedMapAreas(projectId,bounds);
  const avoid=overviewConnectorObstacles(projectId,{...bounds,x:0});
  const items=points.map(([x,y],i)=>({code:String(i),anchor:{x,y,resolved:true}}));
  const size={width:176*scale,height:202*scale};
  const layout=adaptivePerimeterLayout(items,bounds,top,protectedAreas,()=>size,gap,inset,penalty,avoid);
  if(!layout) return null;
  const boxes=items.map(item=>({code:item.code,x:Math.round(x+layout[item.code].x*width-size.width/2),
    y:Math.round(layout[item.code].y*height-size.height/2),...size}));
  if(boxes.some((b,i)=>boxes.slice(0,i).some(other=>overlapsOverviewArea(b,other))||
    protectedAreas.some(a=>overlapsOverviewArea(b,{...a,x:a.x+x}))))return null;
  const connectors=items.map(item=>({code:item.code,b:{x:x+item.anchor.x*width,y:item.anchor.y*height}}));
  const obstacles=avoid.map(a=>({...a,x:a.x+x}));
  const routes=routeOverviewPerimeter(connectors,{boxes,frame,avoid:obstacles,maxObstacleHits:0});
  return routes && {routes,boxes,obstacles,connectors};
}
test("four-edge assignment makes 16 cards substantially larger and keeps all lines clear",()=>{
  for(const x of [0,244.57639099262855]){
    const result=evaluate(points,616,.38,8,14,0,x);
    assert.ok(result);
    assert.equal(result.routes.length,16);
    assert.equal(new Set(result.routes.map(r=>r.code)).size,16);
    assert.ok(result.routes.some(r=>r.segments.some(s=>s.a.x!==s.b.x&&s.a.y!==s.b.y)));
    assert.equal(countConnectorObstacleHits(result.routes,result.obstacles),0);
    for(const [i,route] of result.routes.entries()){
      assert.equal(countConnectorObstacleHits([route],result.boxes.filter(b=>b.code!==route.code)),0);
      assert.ok(result.routes.slice(0,i).every(other=>route.segments.every(a=>other.segments.every(b=>!connectorsConflict(a,b)))));
      assert.deepEqual(route.points.at(-1),result.connectors.find(c=>c.code===route.code).b);
    }
  }
});
test("actual repaired staging inventory admits 40% cards with all 16 mixed routes",()=>{
  const actual=[[0.34450645624304266, 0.675176], [0.34708794235621515, 0.675465], [0.34816707538961045, 0.6774020000000001], [0.41476254564007425, 0.630219], [0.43995741282931355, 0.571098], [0.4882029364192949, 0.524688], [0.45064723282003705, 0.562551], [0.52780290216141, 0.496292], [0.5240532662523192, 0.507973], [0.4281244302040817, 0.61253], [0.37329166618738396, 0.6692589999999999], [0.363399873664193, 0.681575], [0.3446704344897959, 0.7035399999999999], [0.44362896385899814, 0.57782], [0.39971871277365484, 0.630842], [0.5068058780890538, 0.504484]];
  const result=evaluate(actual,616,.4,8,6,0,244.57639099262855);
  assert.ok(result);
  assert.equal(result.routes.length,16);
  assert.equal(countConnectorObstacleHits(result.routes,result.obstacles),0);
  for(const [i,route] of result.routes.entries()){
    assert.equal(countConnectorObstacleHits([route],result.boxes.filter(b=>b.code!==route.code)),0);
    assert.ok(result.routes.slice(0,i).every(other=>route.segments.every(a=>other.segments.every(b=>!connectorsConflict(a,b)))));
  }
});
test("impossible perimeter has no layout rather than shrinking or skipping cards",()=>{
  const items=Array.from({length:43},(_,i)=>({code:String(i),anchor:{x:.5,y:.5,resolved:true}}));
  assert.equal(adaptivePerimeterLayout(items,{width:200,height:150},20,[],()=>({width:60,height:60}),8,14),null);
});
