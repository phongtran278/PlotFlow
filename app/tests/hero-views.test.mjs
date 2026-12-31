import test from 'node:test';
import assert from 'node:assert/strict';
import {ISP_PROJECT} from '../src/project/detail-design.mjs';
import {HERO_VIEWS,heroCatalogPath,heroViewsFromCatalog,selectedHeroAsset,heroFrameHeight} from '../src/project/hero-views.mjs';

const model={id:ISP_PROJECT,teamId:'b568beb3-7c11-4ae2-8abf-46325270ac38'};
const path='/team-media/teams/'+model.teamId+'/projects/'+model.id;
const fixtures=HERO_VIEWS.map((spec,i)=>({id:'00000000-0000-4000-8000-00000000000'+(i+1),team_id:model.teamId,project_id:model.id,category:'gallery',
 name:spec.name,alt:'Imperia Sensa Park – phối cảnh '+spec.label,width:spec.width,height:spec.height}));
const catalog=assets=>({team_id:model.teamId,project_id:model.id,assets});

test('hero catalog is private, scoped and maps all three confirmed gallery names in order',()=>{
 assert.equal(heroCatalogPath(model),path);
 const views=heroViewsFromCatalog(model,catalog([...fixtures].reverse()));
 assert.deepEqual(views.map(view=>view.label),['View 1','View 2','View 3']);
 assert.deepEqual(views.map(view=>view.url),fixtures.map(a=>'/v1/cms/admin'+path+'/'+a.id));
 assert.deepEqual(views.map(heroFrameHeight),[648,648,805]);
});
test('wrong team/project, duplicate, wrong dimension, invalid ID or unrelated artwork fail closed',()=>{
 assert.equal(heroCatalogPath({...model,id:'other-project'}),'');
 assert.deepEqual(heroViewsFromCatalog({...model,teamId:'another-team'},catalog(fixtures)),[]);
 assert.deepEqual(heroViewsFromCatalog(model,{...catalog(fixtures),project_id:'other-project'}),[]);
 const duplicate={...fixtures[0],id:'00000000-0000-4000-8000-000000000009'};
 const views=heroViewsFromCatalog(model,catalog([fixtures[0],duplicate,{...fixtures[1],width:400},{...fixtures[2],id:'not-a-uuid'}]));
 assert.deepEqual(views,[]);
 assert.deepEqual(heroViewsFromCatalog(model,catalog([{...fixtures[0],project_id:'other-project'},{...fixtures[1],category:'floorplan'},{...fixtures[2],alt:'Other artwork'}])),[]);
});
test('manual preview is isolated per unit and unassigned units remain blank',()=>{
 const views=heroViewsFromCatalog(model,catalog(fixtures));
 const selections=new Map([['A.02.01','view-2'],['B.11.09','view-3']]);
 assert.equal(selectedHeroAsset(views,selections,'A.02.01').key,'view-2');
 assert.equal(selectedHeroAsset(views,selections,'B.11.09').key,'view-3');
 assert.equal(selectedHeroAsset(views,selections,'A.02.02'),undefined);
 assert.equal(selectedHeroAsset(views.slice(0,2),selections,'B.11.09'),undefined);
 assert.equal(heroFrameHeight(undefined),undefined);
 assert.equal(heroFrameHeight({url:'blob:test',width:6000,height:3375}),undefined);
});
