import {test} from 'node:test';import assert from 'node:assert/strict';
import {mergeRevision,verifyLatest,sameRevision} from '../../../app/cms-admin/revision-merge.mjs';
test('independent edits preserve both sides; unchanged or identical values need no selection',()=>{
 const base={title:'Old',body:[{type:'paragraph',text:'Old'}],locale:'vi'},mine={...base,title:'Mine'},latest={...base,body:[{type:'paragraph',text:'Latest'}]};
 assert.deepEqual(mergeRevision(base,mine,latest).draft,{...latest,title:'Mine'});
 assert.deepEqual(mergeRevision(base,mine,mine).draft,mine);
 assert.equal(sameRevision(base,{locale:'vi',body:base.body,title:'Old'}),true);
});
test('overlapping body or section changes require explicit choices and preserve array order',()=>{
 const base={title:'Original',sections:[{id:'a'},{id:'b'}]},mine={title:'Mine',sections:[{id:'b'},{id:'a'}]},latest={title:'Latest',sections:[{id:'a'},{id:'c'}]};
 assert.equal(mergeRevision(base,mine,latest).draft,null);
 assert.equal(mergeRevision(base,mine,latest,{title:'mine'}).draft,null);
 assert.deepEqual(mergeRevision(base,mine,latest,{title:'latest',sections:'mine'}).draft,{title:'Latest',sections:mine.sections});
 assert.deepEqual(base.sections,[{id:'a'},{id:'b'}]);
});
test('latest identity, version and immutable values must be verified before rebase',()=>{
 const old={id:'a',lock_version:1},latest={id:'a',lock_version:2},base={slug:'same',title:'Old',body:[]},next={...base,title:'Remote'};
 assert.equal(verifyLatest(old,latest,base,next,['slug']),latest);
 for(const [row,draft] of [[{...latest,id:'b'},next],[old,next],[latest,{...next,slug:'other'}],[latest,{...next,body:'bad'}],[latest,{...next,title:undefined}],[latest,null]])assert.throws(()=>verifyLatest(old,row,base,draft,['slug']),/revision_unverified/);
});
