import assert from 'node:assert/strict';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'vite';
import {PRICE_ROWS,formatPrice} from '../src/project/detail-design.mjs';

const app=resolve(dirname(fileURLToPath(import.meta.url)),'..'),base='http://127.0.0.1:4189';
const report={mode:'isolated-react-poster-synthetic-data',cases:[]};
let server,browser;
try{
 const {chromium}=await import(pathToFileURL(process.env.PLOTFLOW_PLAYWRIGHT_MODULE).href);
 const pagePlugin={name:'isolated-isp-style-qa',configureServer(dev){dev.middlewares.use(async(req,res,next)=>{
  if(!req.url.startsWith('/__isp_style_qa'))return next();
  try{const html=await dev.transformIndexHtml(req.url,'<!doctype html><html><head><meta charset="utf-8"></head><body><div id="root"></div><script type="module" src="/tools/fixtures/isp-detail-style.jsx"></script></body></html>');
   res.setHeader('Content-Type','text/html');res.end(html);
  }catch(e){next(e)}
 })}};
 server=await createServer({root:app,plugins:[pagePlugin],server:{host:'127.0.0.1',port:4189,strictPort:true,hmr:false}});
 await server.listen();
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:1152,height:2350},deviceScaleFactor:1,serviceWorkers:'block'});
 await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
 const page=await context.newPage();
 const out=resolve(app,'browser-check-output');await mkdir(out,{recursive:true});
 for(let count=1;count<=6;count++){
  for(const variant of ['normal','long','missing']){
   await page.goto(base+'/__isp_style_qa?count='+count+(variant==='normal'?'':'&'+variant+'=1'));
   await page.locator('.isp-poster').waitFor();
   const result=await page.evaluate(async()=>{
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('.isp-poster img')].map(i=>i.decode()));
    const q=s=>document.querySelector(s),rect=s=>q(s).getBoundingClientRect();
    return {width:rect('.isp-poster').width,height:rect('.isp-poster').height,pixelHeight:q('.isp-poster').offsetHeight,header:rect('.isp-poster-header').height,hero:rect('.isp-hero').height,
     policy:rect('.isp-policy').height,media:rect('.isp-art-media').height,rows:[...document.querySelectorAll('.isp-price-row')].map(r=>r.children.length),
     priceBackground:getComputedStyle(q('.isp-price')).backgroundColor,codeColor:getComputedStyle(q('.isp-code')).color,
     fonts:[...document.fonts].filter(f=>f.family.replaceAll('"','')==='PlotFlowBrand'&&f.status==='loaded').length,
     amounts:[...document.querySelectorAll('.isp-price b')].map(e=>e.textContent),
     missing:document.querySelectorAll('.isp-interior-col .isp-asset:not(.loaded)').length,ribbon:!!q('.isp-ribbon'),
     clipped:[...document.querySelectorAll('.isp-price b,.isp-price span,.isp-code,.isp-fact b')].filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1).map(e=>e.textContent)};
   });
   console.log('Imperia layout case',JSON.stringify({count,variant,height:result.height,pixelHeight:result.pixelHeight,rows:result.rows,clipped:result.clipped}));
   assert.equal(result.width,1152);assert.equal(result.header,174);assert.equal(result.hero,648);assert.equal(result.policy,162);assert.equal(result.media,403);
   assert.deepEqual(result.rows,PRICE_ROWS[count]);assert.equal(result.priceBackground,'rgb(56, 77, 59)');assert.equal(result.codeColor,'rgb(203, 125, 44)');assert.ok(result.fonts>0);
   assert.deepEqual(result.clipped,[]);assert.ok(result.amounts.every(v=>v===formatPrice(variant==='missing'?'':variant==='long'?'12345678901234567890123':'8123456789')));
   assert.equal(result.missing,variant==='missing'?2:0);assert.equal(result.ribbon,variant!=='missing');
   if(variant==='normal'){
    const png=await page.evaluate(async()=>{
     const poster=document.querySelector('.isp-poster'),price=poster.querySelector('.isp-price');
     const box=poster.getBoundingClientRect(),card=price.getBoundingClientRect();
     const canvas=await window.ispQaExport();
     const pixel=Array.from(canvas.getContext('2d').getImageData(Math.floor(card.left-box.left+22),Math.floor(card.top-box.top+22),1,1).data);
     const blob=await new Promise((done,reject)=>canvas.toBlob(b=>b?done(b):reject(Error('PNG encode failed')),'image/png'));
     const decoded=await createImageBitmap(blob);
     const data=canvas.toDataURL('image/png').split(',')[1];
     const result={width:decoded.width,height:decoded.height,bytes:blob.size,type:blob.type,pixel,data};decoded.close();return result;
    });
    const {data,...pngInfo}=png;
    assert.equal(pngInfo.width,result.width);assert.equal(pngInfo.height,result.pixelHeight);assert.ok(Math.abs(pngInfo.height-result.height)<1);assert.equal(pngInfo.type,'image/png');assert.ok(pngInfo.bytes>5000);
    assert.deepEqual(pngInfo.pixel,[56,77,59,255]);
    await writeFile(resolve(out,'isp-detail-'+count+'-price.png'),Buffer.from(data,'base64'));
    result.png=pngInfo;
   }
   report.cases.push({count,variant,...result});
  }
 }
 // Verify 3D hero normalized polygon highlight renders in preview and exports identically to PNG.
 await page.goto(base+'/__isp_style_qa?count=1&highlight=1');
 await page.locator('.pf-hero-highlight-polygon').waitFor();
 const highlightPng=await page.evaluate(async()=>{
  await document.fonts.ready;
  await Promise.all([...document.querySelectorAll('.isp-poster img')].map(i=>i.decode()));
  const poster=document.querySelector('.isp-poster'),hero=poster.querySelector('.isp-hero');
  const box=poster.getBoundingClientRect(),hBox=hero.getBoundingClientRect();
  const polyCount=hero.querySelectorAll('.pf-hero-highlight-polygon').length;
  const canvas=await window.ispQaExport();
  const ctx=canvas.getContext('2d');
  const cx=Math.floor(hBox.left-box.left+hBox.width*0.475);
  const cy=Math.floor(hBox.top-box.top+hBox.height*0.45);
  const insidePixel=Array.from(ctx.getImageData(cx,cy,1,1).data);
  const outsidePixel=Array.from(ctx.getImageData(Math.floor(hBox.left-box.left+40),Math.floor(hBox.top-box.top+40),1,1).data);
  const data=canvas.toDataURL('image/png').split(',')[1];
  return {polyCount,insidePixel,outsidePixel,width:canvas.width,height:canvas.height,data};
 });
 console.log('Imperia hero highlight case',JSON.stringify({polyCount:highlightPng.polyCount,insidePixel:highlightPng.insidePixel,outsidePixel:highlightPng.outsidePixel,width:highlightPng.width,height:highlightPng.height}));
 assert.equal(highlightPng.polyCount,1);
 assert.ok(highlightPng.insidePixel[0]>highlightPng.outsidePixel[0]+35,'Expected red highlight tint inside polygon in exported PNG');
 await writeFile(resolve(out,'isp-detail-hero-highlight.png'),Buffer.from(highlightPng.data,'base64'));
 report.heroHighlight={polyCount:highlightPng.polyCount,insidePixel:highlightPng.insidePixel,outsidePixel:highlightPng.outsidePixel,width:highlightPng.width,height:highlightPng.height};
 await context.close();
 console.log('Imperia Detail CSS QA passed: '+report.cases.length+' cases + hero highlight PNG parity');
}catch(error){report.error=String(error.stack||error);console.error(report.error);process.exitCode=1;}
finally{await mkdir(resolve(app,'browser-check-output'),{recursive:true});await writeFile(resolve(app,'browser-check-output/isp-detail-style.json'),JSON.stringify(report,null,2));await browser?.close();await server?.close();}
