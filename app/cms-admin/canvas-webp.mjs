// Normalize trusted browser-canvas output before sending it to the strict CMS endpoint.
// Never use this to accept an untrusted raw upload on the server.
const four=(b,p)=>String.fromCharCode(...b.subarray(p,p+4));
const MAX=3*1024*1024;
export function canonicalCanvasWebP(b){
 const reject=()=>{throw Error('WebP normalization failed');};
 if(!(b instanceof Uint8Array)||b.length<20||b.length>MAX||four(b,0)!=='RIFF'||four(b,8)!=='WEBP')reject();
 const view=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(view.getUint32(4,true)!==b.length-8)reject();
 const chunks=[];let extended=false,image=false,alpha=false;
 for(let p=12;p<b.length;){
  if(p+8>b.length)reject();
  const tag=four(b,p),n=view.getUint32(p+4,true),q=p+8,end=q+n,next=end+(n%2);
  if(!n||next>b.length)reject();
  if(tag==='VP8X'){
   if(p!==12||extended||n!==10||(b[q]&~0x3c)||b[q+1]||b[q+2]||b[q+3])reject();
   extended=true;
   const copy=b.slice(p,end);copy[8]&=0x10;chunks.push(copy);
  }else if(['ICCP','EXIF','XMP '].includes(tag)){
   if(!extended)reject(); // Canvas is sRGB; discard profile and non-image metadata.
  }else if(tag==='ALPH'){
   if(!extended||alpha||image)reject();alpha=true;chunks.push(b.slice(p,end));
  }else if(tag==='VP8 '||tag==='VP8L'){
   if(image||(tag==='VP8L'&&alpha))reject();image=true;chunks.push(b.slice(p,end));
  }else reject(); // Includes animation, unknown chunks and arbitrary payloads.
  p=next;
 }
 if(!image)reject();
 const length=12+chunks.reduce((n,c)=>n+c.length+(c.length%2),0);
 if(length>MAX)reject();
 const out=new Uint8Array(length);out.set(b.subarray(0,12));new DataView(out.buffer).setUint32(4,length-8,true);
 let p=12;for(const chunk of chunks){out.set(chunk,p);p+=chunk.length+(chunk.length%2);}
 return out;
}
