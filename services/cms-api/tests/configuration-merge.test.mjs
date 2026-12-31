import {test} from 'node:test';
import assert from 'node:assert/strict';
import {starter} from '../src/configuration.js';
import {reviewProjectConfiguration} from '../src/project-config.js';
import {mergeConfiguration,sameConfiguration} from '../../../app/cms-admin/configuration-merge.mjs';

test('independent configuration sections are preserved without mutating source snapshots',()=>{
 const base=starter('low-rise'),mine=structuredClone(base),latest=structuredClone(base);
 mine.fields[0].label='My code';latest.views[0].label='Remote view';
 const result=mergeConfiguration(base,mine,latest);
 assert.equal(result.draft.fields[0].label,'My code');
 assert.equal(result.draft.views[0].label,'Remote view');
 assert.deepEqual(result.sections.map(s=>[s.id,s.status]),[['fields','mine'],['views','latest']]);
 assert.notEqual(base.fields[0].label,'My code');
 assert.notEqual(latest.fields[0].label,'My code');
 assert.equal(reviewProjectConfiguration(result.draft).valid,true);
});
test('overlapping sections require explicit selection; equal independent edits do not',()=>{
 const base=starter('low-rise'),mine=structuredClone(base),latest=structuredClone(base);
 mine.fields[0].label='Mine';latest.fields[0].label='Latest';
 mine.views[0].label=latest.views[0].label='Both';
 let result=mergeConfiguration(base,mine,latest);
 assert.equal(result.draft,null);
 assert.deepEqual(result.sections.map(s=>[s.id,s.status]),[['fields','conflict'],['views','same']]);
 assert.equal(mergeConfiguration(base,mine,latest,{fields:'invalid'}).draft,null);
 assert.equal(mergeConfiguration(base,mine,latest,{fields:'mine'}).draft.fields[0].label,'Mine');
 assert.equal(mergeConfiguration(base,mine,latest,{fields:'latest'}).draft.fields[0].label,'Latest');
});
test('view and default view are a single conflict group; object order does not imply changes',()=>{
 const base=starter('low-rise'),mine=structuredClone(base),latest=structuredClone(base);
 mine.views[0].label='Mine';
 latest.views.push({...latest.views[0],id:'other'});latest.defaultViewId='other';
 const result=mergeConfiguration(base,mine,latest);
 assert.equal(result.draft,null);assert.equal(result.sections[0].id,'views');
 assert.equal(mergeConfiguration(base,mine,latest,{views:'latest'}).draft.defaultViewId,'other');
 assert.equal(sameConfiguration({a:1,b:2},{b:2,a:1}),true);
 assert.equal(sameConfiguration([1,2],[2,1]),false);
});
test('cross-section reference problems remain visible to the canonical validator',()=>{
 const base=starter('low-rise'),mine=structuredClone(base),latest=structuredClone(base);
 // Local removed a grouping field and its references, remote created a new template referencing it.
 mine.fields=mine.fields.filter(f=>f.id!=='row');mine.views=mine.views.map(v=>({...v,fieldIds:v.fieldIds.filter(id=>id!=='row'),groupBy:v.groupBy.filter(id=>id!=='row')}));
 latest.templates.push({id:'overview',label:'Remote template',target:'overview',adapterId:'unverified',version:1,fieldIds:['unit_code','row']});
 assert.equal(reviewProjectConfiguration(mine).valid,true);assert.equal(reviewProjectConfiguration(latest).valid,true);
 const result=mergeConfiguration(base,mine,latest);
 assert.ok(result.draft);assert.equal(reviewProjectConfiguration(result.draft).valid,false);
});
