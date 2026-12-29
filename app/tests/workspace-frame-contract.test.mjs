import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
const overview=read('product/OverviewWorkspace.jsx'),floor=read('project/MasterFloorplan.jsx');
const legacy=read('App.jsx'),tower=read('project/HighRiseDetailStudio.jsx');
const frames=read('product/WorkspaceFrames.jsx'),configured=read('project/ConfiguredWorkspace.jsx');
test('Overview and Detail share actual frame components, including empty Overview slots',()=>{
 for(const source of [overview,floor,configured]) {
  assert.match(source,/<OverviewWorkspaceFrame\b/);
  assert.match(source,/<OverviewWorkspaceHeader\b/);
  assert.match(source,/<OverviewWireframe\b/);
 }
 for(const name of ['DetailWorkspaceFrame','DetailWorkspaceSidebar','DetailWorkspaceStage','DetailWorkspaceToolbar','DetailWorkspaceCanvas','DetailWorkspaceInspector']){
  for(const source of [legacy,tower])assert.match(source,new RegExp('<'+name+'\\b'));
 }
 assert.match(frames,/data-workspace-frame="overview"/);
 assert.match(frames,/data-workspace-frame="detail"/);
 assert.doesNotMatch(frames,/localStorage|sessionStorage|fetch\(|masterAssetUrl/);
 // Keep shared presentation primitives stylesheet-free: the established shell controls cascade order.
 assert.doesNotMatch(frames,/import [^\n]+\.css/);
 assert.match(overview,/import "\.\/OverviewWorkspace\.css";\s*import "\.\/OverviewHandoverTabs\.css";/);
 assert.match(configured,/import ['"]\.\.\/product\/WorkspaceDesignSystem\.css['"]/);
});
test('configured high-rise artwork consumes verified scoped data without using the legacy raster or inventory runtime',()=>{
 assert.match(floor,/masterAssetUrl\(root,asset_id\)/);
 assert.match(floor,/polygonPoints\(unit,width,height\)/);
 assert.match(tower,/masterAssetUrl\(masterRoot,masterUnit.layout_asset\)/);
 assert.match(configured,/masterRows\(master,rows\)/);
 assert.doesNotMatch(floor,/has-real-pdf|has-callouts/);
 assert.doesNotMatch(tower,/ISP_PROJECT|localStorage|sessionStorage/);
 const artwork=read('project/HighRiseDetailStudio.css');
 assert.doesNotMatch(artwork,/\.plotflow-shell|\.unit-sidebar|\.component-stage|\.design-assignment-dock|\.isp-studio-grid/);
 assert.doesNotMatch(artwork,/#[\da-f]{3,8}\b|!important/i);
});
