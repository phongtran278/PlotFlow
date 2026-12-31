import test from 'node:test';
import assert from 'node:assert/strict';
import {PRICE_ROWS,ISP_PROJECT,formatPrice,draftForUnit,ispPriceFontSize,computeLayoutFit,formatDiscountValue} from '../src/project/detail-design.mjs';
test('all price slots are covered once',()=>{for(let n=1;n<=6;n++){assert.equal(PRICE_ROWS[n].reduce((a,b)=>a+b,0),n);assert.ok(PRICE_ROWS[n].every(x=>x>0&&x<=3))}});
test('exact VND strings, no guessing decimal',()=>{for(const x of ['6921758999','6,921,758,999','6.921.758.999'])assert.equal(formatPrice(x),'6,921,758,999');assert.equal(formatPrice('9007199254740993'),'9,007,199,254,740,993');assert.equal(formatPrice('12.34'),'Không hợp lệ');assert.equal(formatPrice(''), '—')});
test('empty project is a neutral wireframe; real rows never inherit sample',()=>{const model={id:ISP_PROJECT,fields:[]};assert.deepEqual(draftForUnit(model,null).fields,{code:'',type:'',gross:'',net:'',view:'',discount:''});assert.ok(draftForUnit(model,null).prices.every(p=>p.amount===''));assert.equal(draftForUnit({id:'other',fields:[]},null).fields.code,'');const draft=draftForUnit(model,{values:{unit_code:'B.11.09',balcony_direction:'NE',price:123}});assert.equal(draft.fields.view,'');assert.equal(draft.fields.discount,'');assert.equal(draft.prices[0].amount,'123');assert.equal(draft.prices[1].amount,'')});

test('Imperia full price types fit every established row layout without changing amount strings',()=>{for(let count=1;count<=6;count++){assert.deepEqual(PRICE_ROWS[count],({1:[1],2:[2],3:[3],4:[2,2],5:[3,2],6:[3,3]})[count]);for(const cols of PRICE_ROWS[count]){const ordinary=ispPriceFontSize(formatPrice('6921758999'),cols,count===1?88:56);const large=ispPriceFontSize(formatPrice('12345678901234567890123'),cols,count===1?88:56);assert.ok(ordinary>=40&&ordinary<=(count===1?88:56));assert.ok(large>0&&large<ordinary)}}assert.equal(ispPriceFontSize('—',1,88),88);assert.equal(formatPrice('6921758999'),'6,921,758,999')});

test('auto layout rotation maximizes landscape floorplans inside portrait frame with padding',()=>{
 const land=computeLayoutFit(1200,700,235,403,'auto',0.06);
 assert.equal(land.angle,90);
 assert.ok(land.height<=235&&land.width<=403);
 const port=computeLayoutFit(700,1200,235,403,'auto',0.06);
 assert.equal(port.angle,0);
 assert.ok(port.width<=235&&port.height<=403);
 const manual=computeLayoutFit(1200,700,235,403,'0',0.06);
 assert.equal(manual.angle,0);
 assert.equal(formatDiscountValue('3'),'3%');
 assert.equal(formatDiscountValue('4.5%'),'4.5%');
 assert.equal(formatDiscountValue(''),'');
});
