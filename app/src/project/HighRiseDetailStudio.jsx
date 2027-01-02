import {projectPosterArt,projectInteriorLibrary} from './PosterArt.jsx';
import AssetChip from '../components/AssetChip.jsx';
import AssetPicker from '../components/AssetPicker';
import ConfiguredExport from './ConfiguredExport.jsx';
import ImperiaAutoStatusPill from './ImperiaAutoStatusPill.jsx';
import PriceLayoutPreview from '../components/PriceLayoutPreview.jsx';
import {DesignActions,applyDesign,updatePoster} from './WorkspaceDesign.jsx';
import {useViewportPan} from '../product/ViewportTools.jsx';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {PFButton,PFSelect,PFTextField} from '../design-system/PlotFlowControls.jsx';
import {HERO_VIEWS,heroCatalogPath,heroViewsFromCatalog,heroFrameHeight} from './hero-views.mjs';
import {projectHeroMapping,resolveUnitHeroView,mappedUnitsForHeroView} from './hero-view-mapping.mjs';
import HeroPerspective,{DEFAULT_SPOTLIGHT_CONFIG,SPOTLIGHT_PRESETS,normalizeSpotlightConfig} from './HeroPerspective.jsx';
import {WorkspaceInspectorHeading,DetailWorkspaceFrame,DetailWorkspaceSidebar,DetailWorkspaceStage,DetailWorkspaceToolbar,DetailWorkspaceCanvas,DetailWorkspaceInspector,WorkspaceUnitPicker,WorkspaceZoomControls} from '../product/WorkspaceFrames.jsx';
import {PRICE_ROWS,SLOT_LABELS,FIXED_SLOTS,formatPrice,draftForUnit,ispPriceFontSize,computeLayoutFit,formatDiscountValue} from './detail-design.mjs';
import './HighRiseDetailStudio.css';
import {Floorplan} from './MasterFloorplan.jsx';
import {masterAssetUrl} from './master-data.mjs';

const panels=[['content','Thông tin'],['prices','Giá'],['media','Hình ảnh'],['style','Kiểu chữ']];
const initialStyle={codeFont:'Georgia, serif',bodyFont:'Arial, sans-serif',codeSize:79,factSize:36,viewSize:24,singlePrice:78,multiPrice:38};
const ispFont='"PlotFlowBrand", "SVN-Gilroy", Gilroy, Arial, sans-serif';
export const imperiaStyle={codeFont:ispFont,bodyFont:ispFont,codeSize:84,factSize:40,viewSize:23,singlePrice:88,multiPrice:56};
const valueLabels={code:'Mã căn',type:'Loại hình',gross:'DT tim tường (m²)',net:'DT thông thủy (m²)',view:'Hướng view',discount:'Chiết khấu (%)'};
function Input({name,value,onChange,...props}){return <PFTextField className="pf-workspace-field" label={name} value={value} onChange={e=>onChange(e.target.value)} {...props}/>}
function Asset({id,assets,extra='',onClick,actionTitle}){
 const file=assets[id];
 const [failed,setFailed]=useState('');
 const clickable=Boolean(onClick);
 return <div
  className={'isp-asset '+extra+(file?.referenceStrip?' is-reference-strip':'')+(file&&failed!==file.url?' loaded':'')+(clickable?' is-slot-interactive':'')}
  role={clickable?'button':undefined}
  tabIndex={clickable?0:undefined}
  title={clickable?actionTitle:undefined}
  onClick={clickable?onClick:undefined}
  onKeyDown={clickable?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onClick();}}:undefined}
 >{file&&failed!==file.url?<img src={file.url} alt={file.label?SLOT_LABELS[id]+' · '+file.label:SLOT_LABELS[id]} onError={()=>setFailed(file.url)}/>:<div><span className="isp-placeholder-icon" aria-hidden="true"/><strong>{SLOT_LABELS[id]}</strong><small>{file?'Không tải được ảnh':'Chưa có ảnh'}</small></div>}</div>;
}
function measureImageInkBox(img){
 try{
  const nw=img.naturalWidth,nh=img.naturalHeight;
  if(!nw||!nh)return null;
  const maxDim=256;
  const s=Math.min(1,maxDim/Math.max(nw,nh));
  const w=Math.max(1,Math.round(nw*s)),h=Math.max(1,Math.round(nh*s));
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)return null;
  ctx.drawImage(img,0,0,w,h);
  const data=ctx.getImageData(0,0,w,h).data;
  let minX=w,maxX=-1,minY=h,maxY=-1;
  for(let y=0;y<h;y++){
   for(let x=0;x<w;x++){
    const idx=(y*w+x)*4;
    if(data[idx+3]>20&&(data[idx]<246||data[idx+1]<246||data[idx+2]<246)){
     if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;
    }
   }
  }
  if(maxX<=minX||maxY<=minY)return null;
  return {minX:minX/w,maxX:(maxX+1)/w,minY:minY/h,maxY:(maxY+1)/h};
 }catch{return null;}
}
function LayoutAsset({file,rotation='auto',onClick}){
 const [failed,setFailed]=useState('');
 const [nat,setNat]=useState(null);
 const boxRef=useRef(null),imgRef=useRef(null);
 const url=file?.url||'';
 const inspectImage=el=>{
  if(!el||!el.naturalWidth||!el.naturalHeight)return;
  setNat({w:el.naturalWidth,h:el.naturalHeight,ink:measureImageInkBox(el)});
 };
 useEffect(()=>{
  setNat(null);
  const el=imgRef.current;
  if(url&&el&&el.complete&&el.naturalWidth&&el.naturalHeight)inspectImage(el);
 },[url]);
 const loaded=Boolean(url)&&failed!==url;
 const boxW=boxRef.current?.clientWidth||235;
 const boxH=boxRef.current?.clientHeight||403;
 const fit=nat?computeLayoutFit(nat.w,nat.h,boxW,boxH,rotation,0.06,nat.ink):{angle:0,width:null,height:null,offsetX:0,offsetY:0};
 const transformParts=[];
 if(fit.angle)transformParts.push(`rotate(${fit.angle}deg)`);
 if(fit.offsetX||fit.offsetY)transformParts.push(`translate(${fit.offsetX}px, ${fit.offsetY}px)`);
 const imgStyle=fit.width&&fit.height?{width:fit.width+'px',height:fit.height+'px',maxWidth:'none',maxHeight:'none',flexShrink:0,objectFit:'contain',transform:transformParts.length?transformParts.join(' '):undefined}:undefined;
 const clickable=Boolean(onClick);
 return <div
  ref={boxRef}
  className={'isp-asset isp-layout-slot'+(loaded?' loaded':'')+(clickable?' is-slot-interactive':'')}
  data-layout-angle={fit.angle}
  role={clickable?'button':undefined}
  tabIndex={clickable?0:undefined}
  title={clickable?'Bấm để xoay mặt bằng căn hộ':undefined}
  onClick={clickable?onClick:undefined}
  onKeyDown={clickable?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onClick();}}:undefined}
 >
  {loaded?<img ref={imgRef} key={url} src={url} alt={file.label?SLOT_LABELS.layout+' · '+file.label:SLOT_LABELS.layout} style={imgStyle} onLoad={e=>inspectImage(e.currentTarget)} onError={()=>setFailed(url)}/>:<div><span className="isp-placeholder-icon" aria-hidden="true"/><strong>{SLOT_LABELS.layout}</strong><small>{file?'Không tải được ảnh':'Chưa có ảnh'}</small></div>}
 </div>;
}
function resolveDiscountTag(unitDiscount,discountConfig){
 const mode=discountConfig?.mode||'unit';
 if(mode==='hidden')return {show:false,label:'',value:''};
 if(mode==='custom'){
  const val=formatDiscountValue(discountConfig?.value);
  return {show:Boolean(val),label:(discountConfig?.label||'CHIẾT KHẤU').trim()||'CHIẾT KHẤU',value:val};
 }
 const val=formatDiscountValue(unitDiscount);
 return {show:Boolean(val),label:'CHIẾT KHẤU',value:val};
}
export function Poster({draft,assets,style,posterRef,masterUnit,master,masterRoot,imperia=false,heroGuide=null,showHeroOutline=true,showSpotlight=true,spotlightConfig=DEFAULT_SPOTLIGHT_CONFIG,showFloorGlow=true,showFloorOutline=true,layoutRotation='auto',discountConfig=null,onClickLayout=null,onClickInterior=null}){
 const {fields:f,prices,count}=draft;let at=0;
 const priceText=(p,columns)=>{const value=formatPrice(p.amount);return <b style={imperia?{fontSize:ispPriceFontSize(value,columns,count===1?style.singlePrice:style.multiPrice)+'px'}:undefined}>{value}</b>};
 const css={'--isp-code-font':style.codeFont,'--isp-body-font':style.bodyFont,'--isp-code-size':style.codeSize+'px','--isp-fact-size':style.factSize+'px','--isp-view-size':style.viewSize+'px','--isp-single-price':style.singlePrice+'px','--isp-multi-price':style.multiPrice+'px'};
 const facts=[['LOẠI HÌNH',f.type],['DT TIM TƯỜNG',f.gross?f.gross+' m²':''],['DT THÔNG THỦY',f.net?f.net+' m²':''],['HƯỚNG VIEW',f.view]];
 const tagInfo=resolveDiscountTag(f.discount,discountConfig);
 return <article className={'isp-poster is-wireframe-artwork'+(imperia?' is-isp-branded':'')} ref={posterRef} style={css} aria-label="Bản xem trước artboard">
  <Asset id="header" assets={assets} extra="isp-poster-header"/>
  <div className="isp-hero" style={{height:heroFrameHeight(assets.hero)}}><HeroPerspective key={assets.hero?.url||'blank'} asset={assets.hero} polygons={assets.hero?.polygons} geometryKind={assets.hero?.geometryKind} unitCode={f.code} slotLabel={SLOT_LABELS.hero} showOutline={showHeroOutline} showSpotlight={showSpotlight} spotlightConfig={spotlightConfig} interactiveUnits={heroGuide?.units} onSelectUnit={heroGuide?.onSelectUnit} onHoverUnit={heroGuide?.onHoverUnit}/>{tagInfo.show&&<div className={'isp-ribbon'+(assets.tag?' has-art':'')}>
   {assets.tag&&<img alt="" src={assets.tag.url}/>}
   <span>{tagInfo.label}</span><b style={{fontSize:Math.min(imperia?68:60,214/(tagInfo.value.length))+'px'}}>{tagInfo.value}</b>
  </div>}</div>
  <section className="isp-info"><div className="isp-code">{f.code||'—'}</div>{facts.map(([label,value],i)=><div className={'isp-fact '+(i===3?'view':'')} key={label}><span>{label}</span><b>{value||'—'}</b></div>)}</section>
  <section className="isp-poster-body"><div className={'isp-price-grid '+(count===1?'single':'')}>{PRICE_ROWS[count].map((n,i)=><div className="isp-price-row" data-columns={n} key={i}>{prices.slice(at,at+=n).map((p,j)=><div className="isp-price" key={j}>{count===1?<><div className="isp-price-heading"><span>{p.label||'GIÁ'}</span>{p.note&&<small>{p.note}</small>}</div>{priceText(p,n)}</>:<><span>{p.label||'GIÁ'}</span>{priceText(p,n)}{p.note&&<small>{p.note}</small>}</>}</div>)}</div>)}</div>
  <div className="isp-art-media">{masterUnit?<Floorplan key={masterUnit.floor_asset} unit={masterUnit} assets={master.assets} root={masterRoot} showGlow={showFloorGlow} showOutline={showFloorOutline} framed={imperia}/>:<Asset id="floor" assets={assets}/>}<LayoutAsset file={assets.layout} rotation={layoutRotation} onClick={onClickLayout}/><div className="isp-interior-col"><Asset id="interior1" assets={assets} onClick={onClickInterior?()=>onClickInterior('slot1'):undefined} actionTitle="Bấm để đổi Căn hộ mẫu 01"/><Asset id="interior2" assets={assets} onClick={onClickInterior?()=>onClickInterior('slot2'):undefined} actionTitle="Bấm để đổi Căn hộ mẫu 02"/></div></div></section>
  <Asset id="amenities" assets={assets} extra="isp-amenities"/><Asset id="policy" assets={assets} extra="isp-policy"/>
 </article>
}
export default function HighRiseDetailStudio({api,model,rows,inventoryBusy,fileName,onImport,onDownload,fileError,storageError,embedded=false,selectedId,onSelect,master,masterRoot,inventoryControls,sourceControls,status,inventoryId,design,heroMapping}){
 const artwork=projectPosterArt(model),imperia=!!artwork.header,defaultStyle=imperia?imperiaStyle:initialStyle;
 const [styleEdit,setStyleEdit]=useState(null);
 const style=styleEdit?.projectId===model.id?styleEdit.value:defaultStyle;
 const setStyle=fn=>setStyleEdit({projectId:model.id,value:typeof fn==='function'?fn(style):fn});
 const [chosen,setChosen]=useState(''),[panel,setPanel]=useState('content'),[assets,setAssets]=useState({}),[zoom,setZoom]=useState('fit'),[scale,setScale]=useState(.42),[height,setHeight]=useState(2048),[assetError,setAssetError]=useState('');
 const files=useRef({}),posterRef=useRef(null),canvasRef=useRef(null);
 const unit=rows.find(r=>r.id===(embedded?selectedId:chosen))??rows[0]??null;
 const code=unit?.values.unit_code;
 const patches=design?.data?.units;
 const adjusted=row=>patches?.[row?.values.unit_code]?.points&&row.master?
  {...row.master,points_combined_normalized:patches[row.values.unit_code].points}:row?.master;
 const masterUnit=adjusted(unit);
 const mediaPath=heroCatalogPath(model);
 const [catalog,setCatalog]=useState(null),[catalogRetry,setCatalogRetry]=useState(0);
 const [heroSelections,setHeroSelections]=useState(()=>new Map());
 useEffect(()=>{
  if(!mediaPath||!api)return;
  const abort=new AbortController();
  setCatalog({path:mediaPath,views:[],state:'loading'});
  api(mediaPath,{signal:AbortSignal.any([abort.signal,AbortSignal.timeout(25000)])}).then(data=>{
   if(!abort.signal.aborted)setCatalog({path:mediaPath,views:heroViewsFromCatalog(model,data),state:'ready'});
  }).catch(()=>{if(!abort.signal.aborted)setCatalog({path:mediaPath,views:[],state:'error'})});
  return()=>abort.abort();
 },[api,mediaPath,model,catalogRetry]);
 const heroCatalog=catalog?.path===mediaPath?catalog:null;
 const heroViews=heroCatalog?.views??[];
 const activeHeroMapping=useMemo(()=>projectHeroMapping(model,heroMapping),[model,heroMapping]);
 const resolveHero=(row,rowMaster)=>resolveUnitHeroView({
  unitCode:row?.values?.unit_code,
  masterUnit:rowMaster,
  availableViews:heroViews,
  mapping:activeHeroMapping,
  manualViewKey:heroSelections.get(row?.id??'wireframe')??''
 });
 const interiorLibrary=useMemo(()=>projectInteriorLibrary(model),[model]);
 const interiorCatalog=useMemo(()=>interiorLibrary.map(item=>({id:item.id,name:item.label,src:item.url,thumbnailSrc:item.url,group:'Căn hộ mẫu'})),[interiorLibrary]);
 const defaultInteriors=useMemo(()=>({slot1:interiorLibrary[0]?.id||'',slot2:interiorLibrary[1]?.id||''}),[interiorLibrary]);
 const [interiorEdit,setInteriorEdit]=useState(null);
 const [interiorPickerSlot,setInteriorPickerSlot]=useState(null);
 const interiorConfig=interiorEdit?.projectId===model.id?interiorEdit.value:defaultInteriors;
 const updateInteriors=updater=>setInteriorEdit(prev=>{
  const current=prev?.projectId===model.id?prev.value:defaultInteriors;
  return {projectId:model.id,value:typeof updater==='function'?updater(current):updater};
 });
 const selectedInterior1=interiorCatalog.find(item=>item.id===interiorConfig.slot1)||null;
 const selectedInterior2=interiorCatalog.find(item=>item.id===interiorConfig.slot2)||null;
 const [showHeroOutline,setShowHeroOutline]=useState(true);
 const [showFloorGlow,setShowFloorGlow]=useState(true);
 const [showFloorOutline,setShowFloorOutline]=useState(true);
 const [layoutRotation,setLayoutRotation]=useState('auto');
 const defaultDiscount=useMemo(()=>({mode:'unit',value:'3',label:'CHIẾT KHẤU'}),[]);
 const [discountEdit,setDiscountEdit]=useState(null);
 const discountConfig=discountEdit?.projectId===model.id?discountEdit.value:defaultDiscount;
 const updateDiscount=updater=>setDiscountEdit(prev=>{
  const current=prev?.projectId===model.id?prev.value:defaultDiscount;
  return {projectId:model.id,value:typeof updater==='function'?updater(current):updater};
 });
 const assetsFor=(row,masterUnit,local={})=>{
  const resolved=resolveHero(row,masterUnit);
  const hero=resolved.asset?{...resolved.asset,polygons:resolved.polygons,geometryKind:resolved.geometryKind}:null;
  const fallback1=interiorLibrary.find(item=>item.id===interiorConfig.slot1);
  const fallback2=interiorLibrary.find(item=>item.id===interiorConfig.slot2);
  return {
   ...artwork,
   ...(fallback1?{interior1:{url:fallback1.url,label:fallback1.label,isSampleFallback:true}}:{}),
   ...(fallback2?{interior2:{url:fallback2.url,label:fallback2.label,isSampleFallback:true}}:{}),
   ...(hero?{hero}:{}),
   ...local,
   ...(masterUnit?.layout_asset?{layout:{url:masterAssetUrl(masterRoot,masterUnit.layout_asset)}}:{})
  };
 };
 const currentHero=resolveHero(unit,masterUnit);
 const effectiveAssets=assetsFor(unit,masterUnit,assets);
 const [showAxisGuide,setShowAxisGuide]=useState(false);
 const [spotlightEdit,setSpotlightEdit]=useState(null);
 const spotlightConfig=spotlightEdit?.projectId===model.id?spotlightEdit.value:DEFAULT_SPOTLIGHT_CONFIG;
 const updateSpotlight=updater=>setSpotlightEdit(prev=>{
  const current=prev?.projectId===model.id?prev.value:DEFAULT_SPOTLIGHT_CONFIG;
  const next=normalizeSpotlightConfig(typeof updater==='function'?updater(current):updater);
  return {projectId:model.id,value:next};
 });
 const showSpotlight=spotlightConfig.enabled;
 const [hoveredHeroUnit,setHoveredHeroUnit]=useState('');
 const unitTypeKey=type=>{
  const t=String(type??'').trim().toLowerCase();
  if(t.includes('duplex'))return 'duplex';
  if(t.includes('studio'))return 'studio';
  if(t.startsWith('1pn'))return '1pn';
  if(t.startsWith('2pn+'))return '2pn+';
  if(t.startsWith('2pn'))return '2pn';
  if(t.startsWith('3pn'))return '3pn';
  return '';
 };
 const rowByCode=useMemo(()=>new Map(rows.map(r=>[r.values.unit_code,r])),[rows]);
 const guideUnits=useMemo(()=>mappedUnitsForHeroView(activeHeroMapping,effectiveAssets.hero?.key).map(item=>{
  const row=rowByCode.get(item.unitCode);
  const unitType=row?.master?.unit_type??row?.values?.unit_type??'';
  return {...item,unitType,unitTypeKey:unitTypeKey(unitType)};
 }),[activeHeroMapping,effectiveAssets.hero?.key,rowByCode]);
 const guideLegend=useMemo(()=>{
  const labels={studio:'Studio','1pn':'1PN+','2pn':'2PN','2pn+':'2PN+','3pn':'3PN',duplex:'Duplex'};
  const present=new Set(guideUnits.map(u=>u.unitTypeKey).filter(Boolean));
  return Object.entries(labels).filter(([key])=>present.has(key));
 },[guideUnits]);
 const hoveredRow=hoveredHeroUnit?rowByCode.get(hoveredHeroUnit):null;
 const openUnitByCode=unitCode=>{
  const target=rowByCode.get(unitCode);
  if(!target)return;
  if(embedded)onSelect?.(target.id);else setChosen(target.id);
 };
 const previewHeroGuide=showAxisGuide&&guideUnits.length?{units:guideUnits,onSelectUnit:openUnitByCode,onHoverUnit:setHoveredHeroUnit}:null;
 const base=useMemo(()=>draftForUnit(model,unit),[model,unit]);
 const selection=unit?.id??'wireframe';
 const [edit,setEdit]=useState(null);
 const draft=design?applyDesign(base,patches?.[code]):edit?.key===selection?edit.value:base;
 const posterFor=row=>{
  const source=adjusted(row),value=applyDesign(draftForUnit(model,row),patches?.[row.values.unit_code]);
  if(value.prices.slice(0,value.count).some(p=>formatPrice(p.amount)==='Không hợp lệ'))throw Error('Giá không hợp lệ · '+row.values.unit_code);
  return <Poster imperia={imperia} draft={value} style={style} assets={assetsFor(row,source)} masterUnit={source} master={master} masterRoot={masterRoot} showHeroOutline={showHeroOutline} showSpotlight={showSpotlight} spotlightConfig={spotlightConfig} showFloorGlow={showFloorGlow} showFloorOutline={showFloorOutline} layoutRotation={layoutRotation} discountConfig={discountConfig}/>;
 };
 const update=fn=>design?design.change(data=>updatePoster(data,code,base,fn(applyDesign(base,data.units[code])))):setEdit({key:selection,value:fn(draft)});
 const changeField=(k,v)=>update(d=>({...d,fields:{...d.fields,[k]:v}}));
 const changePrice=(i,k,v)=>update(d=>({...d,prices:d.prices.map((p,j)=>i===j?{...p,[k]:v}:p)}));
 const clearUnitAssets=()=>{const next={...files.current};for(const k of Object.keys(next)){if(!FIXED_SLOTS.includes(k)){URL.revokeObjectURL(next[k].url);delete next[k];}}files.current=next;setAssets(next)};
 // Inventory reloads and changes of selected unit must not carry unverified unit-specific artwork across units.
 const previous=useRef(selection);
 useEffect(()=>{if(previous.current!==selection){previous.current=selection;clearUnitAssets();setEdit(null)}},[selection]);
 useEffect(()=>()=>Object.values(files.current).forEach(f=>URL.revokeObjectURL(f.url)),[]);
 useEffect(()=>{
  const p=posterRef.current,c=canvasRef.current;if(!p||!c)return;
  const measure=()=>{setHeight(p.offsetHeight);setScale(Math.min(1,Math.max(.12,Math.min((c.clientWidth-32)/1152,(c.clientHeight-32)/p.offsetHeight))))};
  const observer=new ResizeObserver(measure);observer.observe(p);observer.observe(c);measure();return()=>observer.disconnect();
 },[]);
 const activeScale=zoom==='fit'?scale:Number(zoom);
 const activeScaleRef=useRef(activeScale);
 useEffect(()=>{activeScaleRef.current=activeScale;},[activeScale]);
 useEffect(()=>{
  const node=canvasRef.current;if(!node)return;
  const onWheel=event=>{
   if(!event.ctrlKey&&!event.metaKey)return;
   event.preventDefault();
   const prev=activeScaleRef.current;
   const factor=event.deltaY<0?1.1:1/1.1;
   const next=Math.min(2.5,Math.max(.12,+(prev*factor).toFixed(3)));
   if(next===prev)return;
   const rect=node.getBoundingClientRect();
   const ox=event.clientX-rect.left,oy=event.clientY-rect.top;
   const ratio=next/prev;
   const targetLeft=(node.scrollLeft+ox)*ratio-ox;
   const targetTop=(node.scrollTop+oy)*ratio-oy;
   setZoom(next);
   requestAnimationFrame(()=>{node.scrollLeft=Math.max(0,targetLeft);node.scrollTop=Math.max(0,targetTop);});
  };
  node.addEventListener('wheel',onWheel,{passive:false});
  return()=>node.removeEventListener('wheel',onWheel);
 },[]);
 const upload=(key,file)=>{
  setAssetError('');if(!file)return;
  if(!['image/png','image/webp','image/jpeg'].includes(file.type)||file.size>25*1024*1024){setAssetError('Chọn PNG, WebP hoặc JPEG không quá 25 MB.');return}
  if(files.current[key])URL.revokeObjectURL(files.current[key].url);
  const next={...files.current,[key]:{url:URL.createObjectURL(file),name:file.name}};files.current=next;setAssets(next);
 };
 const remove=key=>{const next={...files.current};if(next[key])URL.revokeObjectURL(next[key].url);delete next[key];files.current=next;setAssets(next)};
 const selectHero=key=>{
  if(key&&!heroViews.some(view=>view.key===key))return;
  if(files.current.hero)remove('hero');
  setHeroSelections(previous=>{
   const next=new Map(previous);
   if(key)next.set(selection,key);else next.delete(selection);
   return next;
  });
 };
 const pan=useViewportPan();
 const boundedZoom=value=>Math.min(2.5,Math.max(.12,value));
 const missing=Object.keys(SLOT_LABELS).filter(k=>!effectiveAssets[k]&&!(k==='floor'&&masterUnit)).length;
 const hasContentOverride=Boolean(design?(patches?.[code]?.fields&&Object.keys(patches[code].fields).length)||(patches?.[code]?.prices?.some(p=>Object.keys(p||{}).length))||patches?.[code]?.count!==undefined:edit?.key===selection);
 const hasHeroManual=Boolean(heroSelections.get(selection)||files.current.hero||!showHeroOutline||JSON.stringify(spotlightConfig)!==JSON.stringify(DEFAULT_SPOTLIGHT_CONFIG));
 const hasFloorManual=Boolean(patches?.[code]?.points||files.current.floor||!showFloorOutline||!showFloorGlow);
 const hasLayoutManual=Boolean(layoutRotation!=='auto'||files.current.layout);
 const hasInteriorsManual=Boolean(files.current.interior1||files.current.interior2||interiorConfig.slot1!==defaultInteriors.slot1||interiorConfig.slot2!==defaultInteriors.slot2);
 const hasDiscountManual=discountConfig.mode!=='unit';
 const autoLayers=useMemo(()=>!code?[]:[
  {id:'content',label:'Thông tin & Giá căn',status:hasContentOverride?'manual':'auto',detail:hasContentOverride?'Đã chỉnh tay trên artboard':'Tự động từ giỏ hàng & kho dự án',canReset:hasContentOverride&&(!design||design.editable),onReset:()=>design?design.change(data=>updatePoster(data,code,base,null)):setEdit(null)},
  {id:'hero',label:'Phối cảnh 3D & Tia sáng',status:hasHeroManual?'manual':currentHero.asset?'auto':'pending',detail:hasHeroManual?'Đang dùng góc/tùy chỉnh thủ công':currentHero.mode==='auto-mapped'?`Tự động · ${currentHero.asset.label}`:currentHero.mode==='overview-fallback'?`Mặt khuất · tổng thể ${currentHero.asset.label}`:'Chưa có ảnh phối cảnh',canReset:hasHeroManual,onReset:()=>{selectHero('');if(files.current.hero)remove('hero');setShowHeroOutline(true);updateSpotlight(DEFAULT_SPOTLIGHT_CONFIG);}},
  {id:'floor',label:'Mặt bằng 2D & Line đỏ',status:hasFloorManual?'manual':masterUnit?.points_combined_normalized?.length>=3?'auto':'pending',detail:hasFloorManual?'Đã tùy chỉnh hiển thị mặt bằng 2D':masterUnit?.points_combined_normalized?.length>=3?'Tự động khớp tọa độ 2D theo mã căn':'Chưa có tọa độ 2D',canReset:hasFloorManual,onReset:()=>{if(files.current.floor)remove('floor');setShowFloorOutline(true);setShowFloorGlow(true);}},
  {id:'layout',label:'Layout căn hộ',status:hasLayoutManual?'manual':effectiveAssets.layout?'auto':'pending',detail:hasLayoutManual?'Đang dùng góc xoay/ảnh thủ công':effectiveAssets.layout?'Tự động xoay tối ưu trong khung':'Chưa có ảnh layout riêng',canReset:hasLayoutManual,onReset:()=>{setLayoutRotation('auto');if(files.current.layout)remove('layout');}},
  {id:'interiors',label:'Căn hộ mẫu (2 ảnh)',status:hasInteriorsManual?'manual':interiorCatalog.length?'auto':'pending',detail:hasInteriorsManual?'Đã đổi hoặc ẩn ảnh mẫu':'Dùng 2 ảnh mẫu mặc định Imperia',canReset:hasInteriorsManual,onReset:()=>{if(files.current.interior1)remove('interior1');if(files.current.interior2)remove('interior2');updateInteriors(defaultInteriors);}},
  {id:'discount',label:'Khuyến mãi / Chiết khấu',status:hasDiscountManual?'manual':'auto',detail:hasDiscountManual?(discountConfig.mode==='hidden'?'Đang ẩn tag chiết khấu':'Áp dụng đồng loạt thủ công'):'Tự động theo từng căn trong giỏ',canReset:hasDiscountManual,onReset:()=>updateDiscount(defaultDiscount)}
 ],[code,hasContentOverride,hasHeroManual,hasFloorManual,hasLayoutManual,hasInteriorsManual,hasDiscountManual,currentHero,masterUnit,effectiveAssets.layout,interiorCatalog.length,discountConfig.mode,design,base,defaultInteriors,defaultDiscount]);
 const resetAllAuto=()=>{autoLayers.forEach(layer=>{if(layer.canReset)layer.onReset?.();});};
 const currentIndex=rows.findIndex(r=>r.id===unit?.id);
 const prevRow=currentIndex>0?rows[currentIndex-1]:null;
 const nextRow=currentIndex>=0&&currentIndex<rows.length-1?rows[currentIndex+1]:null;
 const openRow=target=>{if(!target)return;if(embedded)onSelect?.(target.id);else setChosen(target.id);};
 const normalUrl='/admin?'+new URLSearchParams({workspace:model.id,team:model.teamId,lang:'vi'});
 return <DetailWorkspaceFrame data-workspace-adapter="configured" data-detail-inventory={inventoryId||''} className={embedded?"":"pf-workspace-standalone"}>
  <DetailWorkspaceSidebar aria-label="Danh sách căn">
   <div><h1>PlotFlow</h1><p>{model.name}</p></div>
   {!embedded&&<a className="pf-ds-button is-secondary" href={normalUrl}>Giỏ hàng & mặt bằng</a>}
   {(inventoryControls||sourceControls)&&<div className="pf-detail-inventory-bar">{inventoryControls}{sourceControls}</div>}
   {status&&<div className="pf-detail-source-entry">{status}</div>}
   {!embedded&&<><label className="pf-workspace-field">Nhập giỏ hàng CSV<input type="file" accept=".csv,text/csv" disabled={inventoryBusy} onChange={onImport}/></label><PFButton onClick={onDownload}>Tải mẫu CSV</PFButton></>}
   {fileError&&<p role="alert" className="pf-workspace-error">{fileError}</p>}{storageError&&<p role="alert" className="pf-workspace-error">{storageError}</p>}{fileName&&<p className="pf-workspace-note">{fileName}</p>}
   {design?<ConfiguredExport rows={rows} unit={unit} onOpen={onSelect} ready={!!design.data&&!inventoryBusy&&!storageError} poster={posterFor}/>:
    <WorkspaceUnitPicker key={inventoryId} rows={rows} model={model} selected={unit?.id} onOpen={id=>embedded?onSelect?.(id):setChosen(id)}/>}
   {!rows.length&&!inventoryBusy&&<p className="pf-workspace-note">Chưa có dữ liệu căn. Artboard đang ở chế độ wireframe.</p>}
  </DetailWorkspaceSidebar>
  <DetailWorkspaceStage className="detail-preview-stage">
   <DetailWorkspaceToolbar><div><span>COMPONENT PREVIEW</span><h2>PlotFlow Preview</h2></div>
    <div className="stage-actions">
     {rows.length>1&&<div className="pf-unit-stepper" role="group" aria-label="Chuyển căn nhanh">
      <PFButton size="sm" disabled={!prevRow} title={prevRow?`Căn trước · ${prevRow.values.unit_code}`:'Đang ở căn đầu tiên'} aria-label="Căn trước" onClick={()=>openRow(prevRow)}>‹</PFButton>
      <PFButton size="sm" disabled={!nextRow} title={nextRow?`Căn sau · ${nextRow.values.unit_code}`:'Đang ở căn cuối cùng'} aria-label="Căn sau" onClick={()=>openRow(nextRow)}>›</PFButton>
     </div>}
     <strong>{draft.fields.code||'Wireframe'}</strong><ImperiaAutoStatusPill unitCode={draft.fields.code} layers={autoLayers} onResetAll={resetAllAuto}/><DesignActions design={design}/><WorkspaceZoomControls scale={activeScale} onFit={()=>{setZoom('fit');if(canvasRef.current){canvasRef.current.scrollLeft=0;canvasRef.current.scrollTop=0;}}} pan={pan} onScale={value=>setZoom(boundedZoom(value))}/>
    </div>
   </DetailWorkspaceToolbar>
   <DetailWorkspaceCanvas>
    <div className="plotflow-poster-host" style={{display:'contents'}}>
     <div className="layout-studio pf-workspace-artwork">
      <div className="pf-workspace-artwork-scroll" ref={canvasRef} {...pan.bindings}>
       <div className="pf-workspace-artboard-paper" style={{width:1152*activeScale,height:height*activeScale}}>
        <div className="pf-workspace-artboard-scale" style={{transform:'scale('+activeScale+')'}}><Poster imperia={imperia} draft={draft} assets={effectiveAssets} style={style} posterRef={posterRef} masterUnit={masterUnit} master={master} masterRoot={masterRoot} heroGuide={previewHeroGuide} showHeroOutline={showHeroOutline} showSpotlight={showSpotlight} spotlightConfig={spotlightConfig} showFloorGlow={showFloorGlow} showFloorOutline={showFloorOutline} layoutRotation={layoutRotation} discountConfig={discountConfig} onClickLayout={()=>{const order=['auto','90','180','270','0'];setLayoutRotation(cur=>order[(order.indexOf(cur)+1)%order.length]);}} onClickInterior={slot=>setInteriorPickerSlot(cur=>cur===slot?null:slot)}/></div>
       </div>
      </div>
     </div>
    </div>
    <DetailWorkspaceInspector aria-label="Thiết kế">
     <WorkspaceInspectorHeading code={unit?.values.unit_code||'Wireframe'}/>
     {mediaPath&&<div className="pf-workspace-inspector-content">
      <PFSelect label="Phối cảnh hero" value={heroSelections.get(selection)??''} onChange={e=>selectHero(e.target.value)} disabled={!heroViews.length} aria-label="Phối cảnh hero">
       <option value="">{currentHero.autoViewKey?'Tự động ('+(heroViews.find(v=>v.key===currentHero.autoViewKey)?.label??currentHero.autoViewKey)+')':'Tự động · chưa mapping'}</option>
       {HERO_VIEWS.map(view=>{
        const loaded=heroViews.some(asset=>asset.key===view.key);
        const mapped=currentHero.matchedViews.some(match=>match.viewKey===view.key);
        return <option key={view.key} value={view.key} disabled={!loaded}>{view.label}{mapped?' · có vị trí':''}</option>;
       })}
      </PFSelect>
      {!heroCatalog||heroCatalog.state==='loading'?<p className="pf-workspace-note" role="status">Đang tải kho phối cảnh…</p>:heroCatalog.state==='error'||heroViews.length!==HERO_VIEWS.length?<><p className="pf-workspace-note" role="status">Đã tải {heroViews.length}/3 phối cảnh. Kiểm tra kho ảnh dự án.</p><PFButton onClick={()=>setCatalogRetry(n=>n+1)}>Tải lại phối cảnh</PFButton></>:<p className="pf-workspace-note">{currentHero.mode==='auto-mapped'?`Tự động · ${currentHero.asset.label}`+(currentHero.matchedViews.length>1?` · có trên ${currentHero.matchedViews.length} góc nhìn`:'')+(currentHero.geometryKind==='duplex'?' · Duplex':currentHero.geometryKind==='corner'?' · Căn góc':''):currentHero.mode==='manual-mapped'?`Thủ công · ${currentHero.asset.label} · đang hiện vị trí`:currentHero.mode==='manual-unmapped'?`Thủ công · ${currentHero.asset.label} · căn ở mặt khuất trên góc này`:currentHero.mode==='overview-fallback'?`Mặt khuất trên 3 góc chụp · đang dùng phối cảnh tổng thể (${currentHero.asset.label})`:'Chưa có mapping phối cảnh cho căn này · chờ dữ liệu xác minh.'}</p>}
      {guideUnits.length>0&&<>
       {currentHero.polygons?.length>0&&<>
        <PFButton aria-pressed={showHeroOutline} onClick={()=>setShowHeroOutline(v=>!v)}>{showHeroOutline?'Line đỏ vị trí 3D: Đang bật':'Line đỏ vị trí 3D: Đang tắt'}</PFButton>
        <PFButton aria-pressed={showSpotlight} onClick={()=>updateSpotlight(c=>({...c,enabled:!c.enabled}))}>{showSpotlight?'Tia sáng chỉ vị trí: Đang bật':'Tia sáng chỉ vị trí: Đang tắt'}</PFButton>
        {showSpotlight&&<div className="pf-spotlight-panel" aria-label="Tùy chỉnh tia sáng 3D">
         <div className="pf-spotlight-presets">
          {[['fan','Quạt ngang 3D'],['left','Tỏa trái'],['right','Tỏa phải'],['tight','Gọn khe hẹp']].map(([key,label])=>(
           <PFButton key={key} onClick={()=>updateSpotlight(c=>({...c,...SPOTLIGHT_PRESETS[key]}))}>{label}</PFButton>
          ))}
         </div>
         <label className="pf-spotlight-slider">
          <span className="pf-spotlight-slider-head"><span>Hướng chiếu</span><strong>{Math.round(spotlightConfig.angle)}°</strong></span>
          <input type="range" min="-180" max="180" step="1" value={spotlightConfig.angle} onChange={e=>updateSpotlight(c=>({...c,angle:Number(e.target.value)}))}/>
         </label>
         <label className="pf-spotlight-slider">
          <span className="pf-spotlight-slider-head"><span>Độ mở quạt</span><strong>{Math.round(spotlightConfig.spread)}°</strong></span>
          <input type="range" min="20" max="170" step="1" value={spotlightConfig.spread} onChange={e=>updateSpotlight(c=>({...c,spread:Number(e.target.value)}))}/>
         </label>
         <label className="pf-spotlight-slider">
          <span className="pf-spotlight-slider-head"><span>Tầm xa</span><strong>{Math.round(spotlightConfig.length*100)}%</strong></span>
          <input type="range" min="0.3" max="2.2" step="0.05" value={spotlightConfig.length} onChange={e=>updateSpotlight(c=>({...c,length:Number(e.target.value)}))}/>
         </label>
         <label className="pf-spotlight-slider">
          <span className="pf-spotlight-slider-head"><span>Phối cảnh 3D</span><strong>{Math.round(spotlightConfig.perspective*100)}%</strong></span>
          <input type="range" min="0.2" max="1.0" step="0.02" value={spotlightConfig.perspective} onChange={e=>updateSpotlight(c=>({...c,perspective:Number(e.target.value)}))}/>
         </label>
         <label className="pf-spotlight-slider">
          <span className="pf-spotlight-slider-head"><span>Nghiêng chân trời</span><strong>{Math.round(spotlightConfig.tilt)}°</strong></span>
          <input type="range" min="-30" max="30" step="1" value={spotlightConfig.tilt} onChange={e=>updateSpotlight(c=>({...c,tilt:Number(e.target.value)}))}/>
         </label>
         <PFButton onClick={()=>updateSpotlight(DEFAULT_SPOTLIGHT_CONFIG)}>Đặt lại mặc định</PFButton>
         <p className="pf-workspace-note">Áp dụng đồng bộ cho toàn bộ căn hộ khi xem trước và xuất PNG/ZIP hàng loạt.</p>
        </div>}
       </>}
       <PFButton aria-pressed={showAxisGuide} onClick={()=>{setShowAxisGuide(v=>!v);setHoveredHeroUnit('')}}>{showAxisGuide?'Ẩn lưới phân loại căn 3D':'Hiện lưới phân loại căn 3D ('+guideUnits.length+' căn)'}</PFButton>
       {showAxisGuide&&<>
        <div className="pf-hero-legend" aria-label="Chú thích màu loại căn">
         {guideLegend.map(([key,label])=><span className="pf-hero-legend-item" key={key}><span className="pf-hero-legend-dot" data-unit-type={key}/>{label}</span>)}
        </div>
        <p className="pf-workspace-note">{hoveredHeroUnit?`Đang trỏ: ${hoveredHeroUnit}`+(hoveredRow?.master?.unit_type?` · ${hoveredRow.master.unit_type}`:'')+(hoveredRow?.master?.view?` · ${hoveredRow.master.view}`:'')+' · bấm để chọn':'Chỉ hiện khi xem trước (không xuất vào PNG). Bấm trực tiếp lên tòa nhà để chọn căn.'}</p>
       </>}
      </>}
      <div className="pf-spotlight-panel" aria-label="Mặt bằng 2D, Layout và Nội thất">
       <PFButton aria-pressed={showFloorOutline} onClick={()=>setShowFloorOutline(v=>!v)}>{showFloorOutline?'Line đỏ mặt bằng 2D: Đang bật':'Line đỏ mặt bằng 2D: Đang tắt'}</PFButton>
       <PFButton aria-pressed={showFloorGlow} onClick={()=>setShowFloorGlow(v=>!v)}>{showFloorGlow?'Tỏa sáng mặt bằng 2D: Đang bật':'Tỏa sáng mặt bằng 2D: Đang tắt'}</PFButton>
       <p className="pf-workspace-note">{masterUnit?.points_combined_normalized?.length>=3?`Line đỏ 2D: Tự động theo mã căn (${masterUnit.unit_code})`:'Chưa có tọa độ line đỏ 2D cho căn này.'}</p>
       <PFSelect label="Xoay mặt bằng căn hộ" value={layoutRotation} onChange={e=>setLayoutRotation(e.target.value)} aria-label="Xoay mặt bằng căn hộ">
        <option value="auto">Tự động xoay 90° to nhất trong khung</option>
        <option value="0">Giữ nguyên (0°)</option>
        <option value="90">Xoay 90°</option>
        <option value="180">Xoay 180°</option>
        <option value="270">Xoay 270°</option>
       </PFSelect>
       {interiorCatalog.length>0&&<>
        <AssetChip
         label="Căn hộ mẫu 01"
         asset={selectedInterior1}
         expanded={interiorPickerSlot==='slot1'}
         onClick={()=>setInteriorPickerSlot(slot=>slot==='slot1'?null:'slot1')}
         emptyLabel="Chọn căn hộ mẫu"
        />
        <AssetChip
         label="Căn hộ mẫu 02"
         asset={selectedInterior2}
         expanded={interiorPickerSlot==='slot2'}
         onClick={()=>setInteriorPickerSlot(slot=>slot==='slot2'?null:'slot2')}
         emptyLabel="Chọn căn hộ mẫu"
        />
       </>}
       <div className="campaign-control-card" role="group" aria-label="Khuyến mãi">
        <div className="campaign-control-heading">
         <div>
          <span>KHUYẾN MÃI</span>
          <strong>
           {discountConfig.mode==='unit'?'Theo từng căn trong giỏ':discountConfig.mode==='custom'?`${(discountConfig.label||'CHIẾT KHẤU').trim()} ${formatDiscountValue(discountConfig.value)||'—'}`:'Đang ẩn tag'}
          </strong>
         </div>
        </div>
        <div className="campaign-toggle-grid">
         {[['unit','Theo từng căn'],['custom','Đồng loạt'],['hidden','Ẩn tag']].map(([mode,label])=>{
          const active=discountConfig.mode===mode;
          return <button key={mode} type="button" className={active?'active':''} aria-pressed={active} onClick={()=>updateDiscount(c=>({...c,mode}))}>
           <span>{active?'✓':'+'}</span>{label}
          </button>;
         })}
        </div>
        {discountConfig.mode==='custom'&&<>
         <div className="campaign-toggle-grid">
          {['2','3','4','5'].map(pct=>{
           const active=String(discountConfig.value).trim()===pct;
           return <button key={pct} type="button" className={active?'active':''} aria-pressed={active} onClick={()=>updateDiscount(c=>({...c,value:pct}))}>
            <span>{active?'✓':'+'}</span>{pct}%
           </button>;
          })}
         </div>
         <Input name="Mức chiết khấu (%)" value={discountConfig.value} maxLength={12} onChange={v=>updateDiscount(c=>({...c,value:v}))}/>
         <Input name="Nhãn tag" value={discountConfig.label} maxLength={24} onChange={v=>updateDiscount(c=>({...c,label:v}))}/>
        </>}
       </div>
       <p className="pf-workspace-note">Tiện ích cố định theo dự án · Chính sách bán hàng thay trong mục Hình ảnh khi CĐT cập nhật.</p>
      </div>
     </div>}
     {design&&<PriceLayoutPreview custom count={draft.count} disabled={!design.editable} onChange={count=>update(d=>({...d,count}))}/>}
     <nav className="pf-workspace-inspector-tabs"  aria-label="Điều chỉnh artboard">{panels.filter(([id])=>!embedded||id==='content'||id==='prices').map(([id,label])=><PFButton key={id} aria-pressed={panel===id} onClick={()=>setPanel(id)}>{label}</PFButton>)}</nav>
     <fieldset className="pf-workspace-inspector-content" disabled={!!design&&!design.editable}>
    {panel==='content'&&<><h3>Thông tin căn hộ</h3>{Object.entries(valueLabels).map(([k,label])=><Input key={k} name={label} readOnly={!!design&&k==='code'} value={draft.fields[k]} onChange={v=>changeField(k,v)} maxLength={k==='view'?100:40}/>)}{masterUnit&&<><p className="pf-workspace-note">Ban công: {masterUnit.balcony} · Layout: {masterUnit.layout_code}</p>{!masterUnit.layout_asset&&<p className="pf-workspace-note">Chủ đầu tư chưa cung cấp ảnh layout của căn này.</p>}{masterUnit.floor_label_status!=='explicit'&&<p className="pf-workspace-note">Nhãn tầng cần đối chiếu với bảng hàng.</p>}</>}<p className="pf-workspace-note">Tên view độc lập với hướng la bàn. Chưa tự suy đoán từ mã căn.</p></>}
    {panel==='prices'&&<><h3>Bố cục giá</h3>{!design&&<div className="pf-workspace-price-count" aria-label="Số giá">{[1,2,3,4,5,6].map(n=><button key={n} aria-pressed={draft.count===n} onClick={()=>update(d=>({...d,count:n}))}>{n}</button>)}</div>}{draft.prices.slice(0,draft.count).map((p,i)=><fieldset key={i}><legend>Giá {i+1}</legend><Input name="Tên giá" value={p.label} maxLength={50} onChange={v=>changePrice(i,'label',v)}/><Input name="Số tiền (VNĐ)" value={p.amount} maxLength={23} inputMode="numeric" onChange={v=>changePrice(i,'amount',v)}/><Input name="Ghi chú" value={p.note} maxLength={100} onChange={v=>changePrice(i,'note',v)}/>{p.amount&&formatPrice(p.amount)==='Không hợp lệ'&&<p className="pf-workspace-error">Số tiền không hợp lệ.</p>}</fieldset>)}</>}
    {panel==='media'&&<><h3>Tài nguyên PNG</h3><p className="pf-workspace-note">Chọn ảnh gốc cho từng vùng, không tải lên server. Vị trí highlight chưa tự động.</p>{assetError&&<p role="alert" className="pf-workspace-error">{assetError}</p>}{Object.entries(SLOT_LABELS).map(([k,label])=><div className="pf-workspace-asset-control" key={k}><label className="pf-workspace-field">{label}<input type="file" accept="image/png,image/webp,image/jpeg" onChange={e=>{upload(k,e.target.files?.[0]);e.target.value=''}}/></label>{assets[k]&&<div className="pf-workspace-file"><span>{assets[k].name}</span><button aria-label={'Xóa '+label} onClick={()=>remove(k)}>×</button></div>}</div>)}</>}
    {panel==='style'&&<><h3>Typography</h3>{[['codeFont','Font mã căn'],['bodyFont','Font nội dung']].map(([k,label])=><Input key={k} name={label} value={style[k]} maxLength={120} onChange={v=>setStyle(s=>({...s,[k]:v}))}/>)}{[['codeSize','Mã căn',20,100],['factSize','Thông tin',12,45],['viewSize','Hướng view',12,35],['singlePrice','Một giá',20,100],['multiPrice','Nhiều giá',18,60]].map(([k,label,min,max])=><Input key={k} name={label+' (px)'} type="number" min={min} max={max} value={style[k]} onChange={v=>{const x=Number(v);if(Number.isFinite(x)&&x>=min&&x<=max)setStyle(s=>({...s,[k]:x}))}}/>)}<PFButton onClick={()=>setStyle(defaultStyle)}>Đặt lại kiểu chữ</PFButton><p className="pf-workspace-note">Font mặc định của mẫu poster; có thể đặt lại bất cứ lúc nào.</p></>}
     </fieldset>
     <div className="pf-workspace-inspector-footer"><span>{design?code:"Bản xem trước · chưa lưu"}</span><PFButton disabled={!!design&&!design.editable} onClick={()=>design?design.change(data=>updatePoster(data,code,base,null)):setEdit(null)}>Đặt lại nội dung</PFButton></div>
    </DetailWorkspaceInspector>
   </DetailWorkspaceCanvas>
   <div className="pf-workspace-canvas-status"><span>1152 × {height} px · chiều cao tự động</span><span>{missing} ảnh chưa nạp</span></div>
  </DetailWorkspaceStage>
  {interiorCatalog.length>0&&<AssetPicker
   open={interiorPickerSlot==='slot1'||interiorPickerSlot==='slot2'}
   title={interiorPickerSlot==='slot1'?'Chọn Căn hộ mẫu 01':'Chọn Căn hộ mẫu 02'}
   subtitle="Ảnh nội thất mẫu Imperia · có thể đổi hoặc ẩn bất cứ lúc nào."
   catalog={interiorCatalog}
   value={interiorPickerSlot?interiorConfig[interiorPickerSlot]:''}
   allowNone
   onSelect={id=>{
    if(!interiorPickerSlot)return;
    updateInteriors(c=>({...c,[interiorPickerSlot]:id??''}));
    setInteriorPickerSlot(null);
   }}
   onClose={()=>setInteriorPickerSlot(null)}
  />}
 </DetailWorkspaceFrame>
}
