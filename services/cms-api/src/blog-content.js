// Portable, versioned text blocks; no HTML, executable Markdown, media upload or schema migration.
export const emptyMeta=()=>({category:'',tags:[],summary:''});
const string=(v,n)=>typeof v==='string'&&v.length<=n;
export function parseMeta(value){
 try{const m=JSON.parse(value);if(!m||Object.keys(m).sort().join(',')!=='category,summary,tags'||!string(m.category,80)||!string(m.summary,240)||!Array.isArray(m.tags)||m.tags.length>8||!m.tags.every(t=>string(t,40)&&t.trim()))return null;
 return {category:m.category.trim(),tags:[...new Set(m.tags.map(t=>t.trim()))],summary:m.summary.trim()};}catch{return null;}
}
export function parseLink(value){
 try{const l=JSON.parse(value);if(!l||Object.keys(l).sort().join(',')!=='label,url'||!string(l.label,160)||!l.label.trim()||!string(l.url,2048))return null;
 const u=new URL(l.url);if(u.protocol!=='https:'||u.username||u.password)return null;return {label:l.label.trim(),url:u.href};}catch{return null;}
}
export function splitBody(body){
 const meta=body?.[0]?.type==='meta'?parseMeta(body[0].text):null;
 return {meta:meta||emptyMeta(),blocks:(Array.isArray(body)?body:[]).filter(b=>['paragraph','heading','code','link','image','cover'].includes(b.type))};
}
export function packBody(meta,blocks){return [...(meta.category||meta.summary||meta.tags.length?[{type:'meta',text:JSON.stringify(meta)}]:[]),...blocks.filter(b=>b.text.trim())];}
export function headings(blocks){return blocks.flatMap((b,i)=>b.type==='heading'?[{id:'section-'+(i+1),text:b.text}]:[]);}

export function parseImage(value){
 if(typeof value!=='string')return null;const i=value.indexOf('|');if(i<0)return null;const id=value.slice(0,i),alt=value.slice(i+1);if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)||!alt.trim()||alt.length>240||/[\x00-\x1f\x7f]/.test(alt))return null;return {id,alt:alt.trim()};
}
export const mediaIds=body=>[...new Set(body.filter(b=>b.type==='image'||b.type==='cover').map(b=>parseImage(b.text)?.id).filter(Boolean))];
