// Coordinates are normalized to the source page, independent of camera and viewport.
const finite = (...values) => values.every(Number.isFinite);
export function matchPageCenter(match,page) {
  const width=Number(page?.width), height=Number(page?.height);
  const x=match?.bbox ? (Number(match.bbox.x0)+Number(match.bbox.x1))/2 : Number(match?.x)+Number(match?.width)/2;
  const y=match?.bbox ? (Number(match.bbox.y0)+Number(match.bbox.y1))/2 : height-Number(match?.y)-Number(match?.height)/2;
  if(!finite(width,height,x,y)||width<=0||height<=0||x<=0||y<=0||x>=width||y>=height) throw Error("Invalid lot anchor");
  return {x,y};
}
export function cropToPagePoints(points, crop, page) {
  if (!Array.isArray(points) || points.length < 3 || !finite(crop.x,crop.y,crop.w,crop.h,page.width,page.height) || crop.w<=0 || crop.h<=0 || page.width<=0 || page.height<=0) throw Error("Invalid crop geometry");
  const result = points.map(p => ({x:(crop.x+p.x*crop.w)/page.width,y:(crop.y+p.y*crop.h)/page.height}));
  if (points.some(p=>!finite(p.x,p.y)||p.x<0||p.x>1||p.y<0||p.y>1) || result.some(p=>p.x<0||p.x>1||p.y<0||p.y>1)) throw Error("Invalid polygon coordinates");
  return result;
}
export function pageToStage(p,b) {
  if (!finite(p.x,p.y,b.x,b.y,b.width,b.height,b.stageWidth,b.stageHeight)||b.width<=0||b.height<=0||b.stageWidth<=0||b.stageHeight<=0) throw Error("Invalid overview bounds");
  return {x:100*(b.x+p.x*b.width)/b.stageWidth,y:100*(b.y+p.y*b.height)/b.stageHeight};
}
export function stageToPage(p,b) {
  pageToStage({x:0,y:0},b);
  return {x:(p.x*b.stageWidth/100-b.x)/b.width,y:(p.y*b.stageHeight/100-b.y)/b.height};
}
export function addAutoShape(shapes,shape) {
  const existing=shapes.find(s=>s.unitCode===shape.unitCode && s.autoSource==="native-masterplan");
  return existing ? {shapes,id:existing.id} : {shapes:[...shapes,shape],id:shape.id};
}

export function interiorHighlightPoint(points) {
  if (points.length < 3 || points.some(({ x, y }) => !finite(x, y))) return null;
  const levels = [...new Set(points.map(({ y }) => y))].sort((a, b) => a - b);
  let best = null;
  let bestClearance = 0;
  for (let i = 1; i < levels.length; i += 1) {
    const bandHeight = levels[i] - levels[i - 1];
    const y = levels[i - 1] + bandHeight / 2;
    const intersections = [];
    points.forEach((a, index) => {
      const b = points[(index + 1) % points.length];
      if ((a.y > y) !== (b.y > y)) intersections.push(a.x + (y - a.y) * (b.x - a.x) / (b.y - a.y));
    });
    intersections.sort((a, b) => a - b);
    for (let j = 1; j < intersections.length; j += 2) {
      const width = intersections[j] - intersections[j - 1];
      const clearance = Math.min(width, bandHeight);
      if (clearance <= bestClearance) continue;
      bestClearance = clearance;
      best = { x: intersections[j - 1] + width / 2, y };
    }
  }
  return best;
}



// Canonical page frame: prevent accepting a contour from the neighboring lot.
export function containsPagePoint(point, points) {
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    if((a.y>point.y)!==(b.y>point.y)&&point.x<(b.x-a.x)*(point.y-a.y)/(b.y-a.y)+a.x) inside=!inside;
  }
  return inside;
}
export function nativePolygonConflicts(points,match,page,index,code) {
  const own=matchPageCenter(match,page);
  const normalized=p=>({x:p.x/page.width,y:p.y/page.height});
  if(!containsPagePoint(normalized(own),points))return ["missing-own-anchor"];
  const key=value=>String(value).toUpperCase().replace(/[^A-Z0-9]/g,"");
  const minX=Math.min(...points.map(p=>p.x)),maxX=Math.max(...points.map(p=>p.x));
  const minY=Math.min(...points.map(p=>p.y)),maxY=Math.max(...points.map(p=>p.y));
  const conflicts=[];
  for(const [other,matches] of Object.entries(index||{})){
    if(key(other)===key(code)||!Array.isArray(matches))continue;
    if(matches.some(m=>{
      if(Number(m.pageNumber||1)!==Number(match.pageNumber||1))return false;
      let q;try{q=normalized(matchPageCenter(m,page));}catch{return false;}
      return q.x>minX&&q.x<maxX&&q.y>minY&&q.y<maxY&&containsPagePoint(q,points);
    }))conflicts.push(other);
  }
  return conflicts;
}

// Existing auto records keep their origin; edits to actual geometry become manual.
export function highlightSource(shape) {
  return shape.shapeSource === "manual" ? "manual" : shape.shapeSource === "auto" || shape.autoSource === "native-masterplan" ? "auto" : "manual";
}
export function editedHighlight(shape, points, pagePoints) {
  const changed = points.length !== shape.points.length || points.some((p, i) => Math.abs(p.x - shape.points[i].x) > 1e-7 || Math.abs(p.y - shape.points[i].y) > 1e-7);
  return changed ? {...shape, points, shapeSource: "manual", ...(pagePoints ? {pagePoints} : {})} : shape;
}

// Coarse page cells speed up lookup; accept only a unique vector containing the
// source label and no neighboring unit's label.
export function buildNativeLotVectorIndex(data, expectedHash) {
  if (!expectedHash || data?.pdfSha256 !== expectedHash || data.scale !== 10000000 ||
      !Array.isArray(data.polygons) || !data.polygons.length) throw Error("Native lot vector source mismatch");
  const cells = new Map();
  const cell = n => Math.floor(n * 100);
  for (const row of data.polygons) {
    if (!Array.isArray(row) || row.length < 6 || row.length > 24 || row.length % 2 ||
        row.some(v => !Number.isInteger(v) || v < 0 || v > data.scale)) throw Error("Invalid native lot vector");
    const points = [];
    for (let i = 0; i < row.length; i += 2) points.push({ x: row[i] / data.scale, y: row[i+1] / data.scale });
    const area = Math.abs(points.reduce((sum,p,i) => {
      const q = points[(i+1)%points.length];
      return sum + p.x*q.y - p.y*q.x;
    },0))/2;
    if (!(area > 0)) continue;
    const x0=cell(Math.min(...points.map(p=>p.x))),x1=cell(Math.max(...points.map(p=>p.x)));
    const y0=cell(Math.min(...points.map(p=>p.y))),y1=cell(Math.max(...points.map(p=>p.y)));
    for(let x=x0;x<=x1;x++) for(let y=y0;y<=y1;y++){
      const key=x+":"+y;
      if(!cells.has(key)) cells.set(key,[]);
      cells.get(key).push(points);
    }
  }
  return cells;
}
export function resolveNativeLotVector(cells,match,page,manifestIndex,code) {
  const {x,y}=matchPageCenter(match,page);
  const anchor={x:x/page.width,y:y/page.height};
  const candidates=(cells.get(Math.floor(anchor.x*100)+":"+Math.floor(anchor.y*100))||[])
    .filter(points=>containsPagePoint(anchor,points));
  if(candidates.length!==1) return null;
  const points=candidates[0];
  if(nativePolygonConflicts(points,match,page,manifestIndex,code).length) return null;
  return points.map(p=>({...p}));
}
// An explicit retry only replaces the still-unmodified automatic record.
export function replaceAutomaticHighlight(shapes,original,candidate) {
  if(!original || highlightSource(original)!=="auto" || !shapes.includes(original)) return null;
  return shapes.map(s=>s===original?{...s,...candidate,id:s.id,style:s.style}:s);
}
