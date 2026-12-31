import {test} from 'node:test';
import assert from 'node:assert/strict';
import {markerDragPoint,movedMarker} from '../src/project/planMarkerGeometry.mjs';
test('drag threshold preserves a short click',()=>{
 assert.equal(movedMarker(1,2),false);
 assert.equal(movedMarker(4,0),true);
 assert.equal(movedMarker(-3,-3),true);
});
test('drag respects image aspect ratio, scale and initial pointer offset',()=>{
 const p={x:40,y:60};
 assert.deepEqual(markerDragPoint(p,50,-20,500,200),{x:50,y:50});
 assert.deepEqual(markerDragPoint(p,100,-40,1000,400),{x:50,y:50});
 assert.deepEqual(markerDragPoint(p,0,0,500,200),p);
});
test('drag points remain in image bounds; invalid dimensions are rejected',()=>{
 assert.deepEqual(markerDragPoint({x:50,y:50},-900,900,500,200),{x:0,y:100});
 assert.equal(markerDragPoint({x:50,y:50},1,1,0,100),null);
 assert.equal(markerDragPoint({x:50,y:50},Infinity,1,100,100),null);
});
