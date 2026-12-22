import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import {detectOverviewCrop} from "../src/product/overviewAutoShapeCrop.js";
import {cropToPagePoints,matchPageCenter,pageToStage,stageToPage,nativePolygonConflicts,buildNativeLotVectorIndex,resolveNativeLotVector} from "../src/product/overviewAutoShapeGeometry.js";
const root=process.cwd(), dist=path.join(root,"dist"), generated=path.join(dist,"masterplan","generated");
const manifest=JSON.parse(await fs.readFile(path.join(generated,"manifest.json"),"utf8"));
assert.ok(manifest.nativeCoordinateSource,"Native masterplan required");
const vectorData=JSON.parse(await fs.readFile(path.join(generated,"native-lot-vectors.json"),"utf8"));
const vectorCells=buildNativeLotVectorIndex(vectorData,manifest.nativeCoordinateSource.pdfSha256);
const page=manifest.pages["1"], level=page.tiles.levels.at(-1), t=Number(level.tileSize||page.tiles.tileSize);
assert.equal(level.width,42000);
const base=path.resolve(dist,"."+page.tiles.base);
assert.ok(base.startsWith(dist+path.sep));
const sx=level.width/page.width, sy=level.height/page.height;
const codes=["TL15-43","AS73-02","AS62-22","AS52A-36","AS52-48","AS83-18","AS61-22","TL36-53","AS80-22","AS51-36","AS52-46","TL15-73","AS82-22","AS79-18","AS69-02","AS48A-20","AS52-40","TL15-23","TL15-25","TL15-57","TL15-65","TL15-67","TL15-71","AS48A-34"];
const out=path.join(root,"auto-lot-shape-samples","overview-common-24");
await fs.mkdir(out,{recursive:true});
const report=[];
function contains(point,poly) {
 let inside=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j];
  if((a.y>point.y)!==(b.y>point.y)&&point.x<(b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x) inside=!inside;
 }
 return inside;
}
for(const code of codes){
 try {
  const match=manifest.index[code]?.[0]; assert.ok(match,"Missing code");
  const {x,y}=matchPageCenter(match,page);
  const x0=Math.max(0,Math.floor((x-12)*sx)), y0=Math.max(0,Math.floor((y-9)*sy));
  const x1=Math.min(level.width,Math.ceil((x+12)*sx)), y1=Math.min(level.height,Math.ceil((y+9)*sy));
  const w=x1-x0,h=y1-y0,layers=[];
  // Crop from exact native raster pixels. The crop's coordinates reflect the
  // actual integer raster extent, not the originally requested floating rect.
  for(let row=Math.floor(y0/t);row<=Math.floor((y1-1)/t);row++)for(let col=Math.floor(x0/t);col<=Math.floor((x1-1)/t);col++){
   const l=Math.max(x0,col*t),top=Math.max(y0,row*t),r=Math.min(x1,(col+1)*t),b=Math.min(y1,(row+1)*t);
   const input=await sharp(path.join(base,String(level.width),col+"_"+row+".webp")).extract({left:l-col*t,top:top-row*t,width:r-l,height:b-top}).png().toBuffer();
   layers.push({input,left:l-x0,top:top-y0});
  }
  const crop={x:x0/sx,y:y0/sy,w:w/sx,h:h/sy};
  const png=await sharp({create:{width:w,height:h,channels:3,background:"#fff"}}).composite(layers).png().toBuffer();
  const W=720,H=Math.round(W*crop.h/crop.w);
  const data=await sharp(png).resize(W,H,{fit:"fill"}).ensureAlpha().raw().toBuffer();
  const result=await detectOverviewCrop({width:W,height:H,data:new Uint8ClampedArray(data)},match,page,crop);
  const rasterPoints=result?.accepted?cropToPagePoints(result.shape.points,crop,page):[];
  assert.ok(rasterPoints.length>=3,"Existing raster QA must remain valid");
  const points=resolveNativeLotVector(vectorCells,match,page,manifest.index,code)||[];
  const containsOwn=points.length>=3&&contains({x:x/page.width,y:y/page.height},points);
  const otherCodes=points.length>=3?nativePolygonConflicts(points,match,page,manifest.index,code):[];
  const invariant=points.length>=3&&[{x:200,y:0,width:872,height:616,stageWidth:1272,stageHeight:616},{x:0,y:30,width:600,height:420,stageWidth:600,stageHeight:480}].every(b=>points.every(p=>{
   const q=stageToPage(pageToStage(p,b),b);return Math.abs(q.x-p.x)<1e-10&&Math.abs(q.y-p.y)<1e-10;
  }));
  const passed=Boolean(points.length>=3&&result?.accepted&&containsOwn&&!otherCodes.length&&invariant);
  const poly=points.length>=3?'<polygon points="'+points.map(p=>((p.x*page.width-crop.x)/crop.w*W)+","+((p.y*page.height-crop.y)/crop.h*H)).join(" ")+'" fill="#00aaff" fill-opacity=".20" stroke="#00aaff" stroke-width="2"/>':"";
  const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+W+'" height="'+H+'">'+poly+'</svg>');
  const raw={width:W,height:H,channels:4};
  await sharp(data,{raw}).png().toFile(path.join(out,code+"-raw.png"));
  await sharp(data,{raw}).composite([{input:svg}]).png().toFile(path.join(out,code+"-shape.png"));
  report.push({code,passed,accepted:result?.accepted,confidence:result?.confidence,reason:"native-pdf-vector",rasterReason:result?.reason,containsOwn,otherCodes,invariant,points});
 }catch(error){report.push({code,passed:false,error:error.message});}
 console.log("[OVERVIEW-AUTO-SHAPE-24]",JSON.stringify(report.at(-1)));
}
await fs.writeFile(path.join(out,"report.json"),JSON.stringify(report,null,2)+"\n");
const pass=report.filter(x=>x.passed).length;
assert.equal(pass,codes.length,"Expected all 24 real Overview shapes to pass geometry checks; got "+pass+"/24");

const coverage={unique:0,unmatched:0,ambiguousOrMissing:0};
for(const [code,matches] of Object.entries(manifest.index)){if(matches.length!==1||Number(matches[0]?.pageNumber||1)!==1){coverage.unmatched++;continue;}try{if(resolveNativeLotVector(vectorCells,matches[0],page,{},code))coverage.unique++;else coverage.ambiguousOrMissing++;}catch{coverage.ambiguousOrMissing++;}}
console.log("[NATIVE VECTOR COVERAGE]",JSON.stringify(coverage));
