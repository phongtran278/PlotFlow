// Coordinates are expressed in image-relative percentages, not viewport pixels.
export const MARKER_DRAG_THRESHOLD = 4;
export function markerDragPoint(start, dx, dy, width, height) {
 if (![start?.x,start?.y,dx,dy,width,height].every(Number.isFinite)||width<=0||height<=0) return null;
 const bound=value=>Math.max(0,Math.min(100,Math.round(value*10000)/10000));
 return {x:bound(start.x+dx/width*100),y:bound(start.y+dy/height*100)};
}
export function movedMarker(dx,dy) {
 return Math.hypot(dx,dy)>=MARKER_DRAG_THRESHOLD;
}
