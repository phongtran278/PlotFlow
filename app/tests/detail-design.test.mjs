import test from 'node:test';
import assert from 'node:assert/strict';
import {PRICE_ROWS,ISP_PROJECT,formatPrice,draftForUnit} from '../src/project/detail-design.mjs';
test('all price slots are covered once',()=>{for(let n=1;n<=6;n++){assert.equal(PRICE_ROWS[n].reduce((a,b)=>a+b,0),n);assert.ok(PRICE_ROWS[n].every(x=>x>0&&x<=3))}});
test('exact VND strings, no guessing decimal',()=>{for(const x of ['6921758999','6,921,758,999','6.921.758.999'])assert.equal(formatPrice(x),'6,921,758,999');assert.equal(formatPrice('9007199254740993'),'9,007,199,254,740,993');assert.equal(formatPrice('12.34'),'Không hợp lệ');assert.equal(formatPrice(''), '—')});
test('sample only for designated ISP project without inventory; real rows never inherit sample',()=>{const model={id:ISP_PROJECT,fields:[]};assert.equal(draftForUnit(model,null).fields.code,'A.07.01');assert.equal(draftForUnit({id:'other',fields:[]},null).fields.code,'');const draft=draftForUnit(model,{values:{unit_code:'B.11.09',balcony_direction:'NE',price:123}});assert.equal(draft.fields.view,'');assert.equal(draft.fields.discount,'');assert.equal(draft.prices[0].amount,'123');assert.equal(draft.prices[1].amount,'')});
