export const PRICE_ROWS=Object.freeze({1:[1],2:[2],3:[3],4:[2,2],5:[3,2],6:[3,3]});
export const ISP_PROJECT='1913626a-9827-4f0e-bf36-53c54033b24b';
export const SLOT_LABELS={header:'Header · logo & headline',hero:'Phối cảnh',floor:'Mặt bằng tầng',layout:'Layout căn hộ',interior1:'Căn hộ mẫu 1',interior2:'Căn hộ mẫu 2',amenities:'Tiện ích',policy:'Chính sách bán hàng'};
export const FIXED_SLOTS=['header','amenities','policy'];
export function formatPrice(value){
 const raw=String(value??'').trim();if(!raw)return '—';
 // VND integer; accept digits or correctly grouped thousands, never round or infer decimals.
 const digits=/^\d+$/.test(raw)?raw:/^\d{1,3}(?:,\d{3})+$/.test(raw)?raw.replaceAll(',',''):/^\d{1,3}(?:\.\d{3})+$/.test(raw)?raw.replaceAll('.',''):null;
 return digits===null?'Không hợp lệ':digits.replace(/\B(?=(\d{3})+(?!\d))/g,',');
}
export function draftForUnit(model,unit){
 const v=unit?.values??{};
 const choice=model.fields.find(f=>f.id==='unit_type')?.options?.find(o=>o.id===v.unit_type)?.label;
 const fields={code:String(v.unit_code??''),type:String(choice??v.unit_type??''),gross:String(v.gross_area??''),net:String(v.net_area??''),view:String(v.view_name??''),discount:String(v.discount??'')};
 const prices=Array.from({length:6},(_,i)=>({label:i===0?'GIÁ NIÊM YẾT':'GIÁ '+(i+1),amount:i===0?(String(v.price??'')):'',note:i===0?'Chưa bao gồm VAT & KPBT':''}));
 return {fields,prices,count:1};
}

// Artboard-only sizing for Imperia: keep whole VND strings readable in 1/2/3-column rows.
// SVN Gilroy metrics with a small safety margin; do not alter the price or use ellipses.
const ISP_GLYPH_WIDTHS={'0':.63,'1':.43,'2':.55,'3':.55,'4':.58,'5':.55,'6':.56,'7':.49,'8':.57,'9':.56,',':.32,'—':.74};
export function ispPriceFontSize(formatted,columns,requested){
 const space=columns===1?590:columns===2?486:324;
 const max=columns===3?Math.min(requested,46):requested;
 const units=[...String(formatted)].reduce((sum,ch)=>sum+(ISP_GLYPH_WIDTHS[ch]??.8),0);
 return Math.min(max,Math.floor(space/Math.max(1,units*1.04)));
}

// Choose 0/90/180/270 deg rotation for apartment layout images so the ink bounds render
// optically centered and as large as possible inside the frame with comfortable inner margin.
export function computeLayoutFit(naturalWidth,naturalHeight,boxWidth=235,boxHeight=403,mode='auto',paddingRatio=0.06,inkBox=null){
 if(!Number.isFinite(naturalWidth)||naturalWidth<=0||!Number.isFinite(naturalHeight)||naturalHeight<=0)return {angle:0,width:null,height:null,offsetX:0,offsetY:0};
 const minX=inkBox&&Number.isFinite(inkBox.minX)?Math.max(0,Math.min(0.95,inkBox.minX)):0;
 const maxX=inkBox&&Number.isFinite(inkBox.maxX)?Math.max(minX+0.05,Math.min(1,inkBox.maxX)):1;
 const minY=inkBox&&Number.isFinite(inkBox.minY)?Math.max(0,Math.min(0.95,inkBox.minY)):0;
 const maxY=inkBox&&Number.isFinite(inkBox.maxY)?Math.max(minY+0.05,Math.min(1,inkBox.maxY)):1;
 const inkW=naturalWidth*(maxX-minX);
 const inkH=naturalHeight*(maxY-minY);
 const availW=Math.max(20,boxWidth*(1-paddingRatio*2));
 const availH=Math.max(20,boxHeight*(1-paddingRatio*2));
 let angle=0;
 if(mode==='90'||mode==='180'||mode==='270'||mode==='0'){
  angle=Number(mode);
 }else{
  const scale0=Math.min(availW/inkW,availH/inkH);
  const scale90=Math.min(availW/inkH,availH/inkW);
  angle=scale90>scale0*1.06?90:0;
 }
 const swapped=angle===90||angle===270;
 const scale=swapped?Math.min(availW/inkH,availH/inkW):Math.min(availW/inkW,availH/inkH);
 const width=Math.round(naturalWidth*scale);
 const height=Math.round(naturalHeight*scale);
 const inkCx=(minX+maxX)/2,inkCy=(minY+maxY)/2;
 const offsetX=+((0.5-inkCx)*width).toFixed(1);
 const offsetY=+((0.5-inkCy)*height).toFixed(1);
 return {angle,width,height,offsetX,offsetY};
}

// Normalize discount tag display so "3%" or "3" never renders "3%%".
export function formatDiscountValue(value){
 const raw=String(value??'').trim();
 if(!raw)return '';
 return raw.endsWith('%')?raw:raw+'%';
}
