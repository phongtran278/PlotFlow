import {useWorkspaceDesign} from './WorkspaceDesign.jsx';
import React,{useEffect,useRef,useState} from 'react';
import {PFButton,PFSelect,PFPanel,PFSegmentedControl,PFInspectorSection} from '../design-system/PlotFlowControls.jsx';
import {isWorkspaceId,workspaceFromSavedProject,MAX_CSV_BYTES,inventoryTemplate,importInventoryCsv,filterUnits,groupUnits,displayField} from './configuredWorkspace.mjs';
// Standalone CMS build does not load ProductShell's canonical stylesheet entry.
import '../product/WorkspaceDesignSystem.css';
import '../product/OverviewWorkspace.css';
import './ConfiguredWorkspace.css';
import ConfiguredPlanPreview from './ConfiguredPlanPreview.jsx';
import MasterFloorplan from './MasterFloorplan.jsx';
import {masterRows,matchMasterOriginals,uploadMasterOriginal,syncMasterOriginal} from './master-data.mjs';
import HighRiseDetailStudio from './HighRiseDetailStudio.jsx';
import {InventorySourceButton,InventorySourceDialog} from '../product/InventorySourceDialog.jsx';
import ConfiguredGoogleSheetSource from './ConfiguredGoogleSheetSource.jsx';
import {fetchConfiguredSheet,prepareConfiguredSheet} from './configured-sheet.mjs';
import {ISP_PROJECT} from './detail-design.mjs';
import {t as uiText} from '../i18n/language.js';
import ProjectScopeControls from '../product/ProjectScopeControls.jsx';
import {OverviewWorkspaceFrame,OverviewWorkspaceHeader,OverviewWireframe,WireframeDetail,WorkspaceUnitPicker} from '../product/WorkspaceFrames.jsx';

const ROOT='/configuration/teams';
const DEFAULT_SHEET_URLS={
 ['b568beb3-7c11-4ae2-8abf-46325270ac38/'+ISP_PROJECT+'/common']:'https://docs.google.com/spreadsheets/d/1BPa4Uk08B8fCWpBF1Vr2Aottq4fU8qn60Ba2vH_zgXo/edit#gid=406760404'
};
const errors={
 invalid_workspace:['Invalid project or configuration.','Dự án hoặc cấu hình không hợp lệ.'],
 file_too_large:['CSV is larger than 512 KiB.','CSV vượt quá 512 KiB.'],
 no_inventory_rows:['CSV has no inventory rows.','CSV chưa có dữ liệu căn.'],
 duplicate_columns:['CSV has duplicate or empty column names.','CSV có tên cột trùng hoặc để trống.'],
 required_column_missing:['A required column is missing. Use the CSV template.','Thiếu cột bắt buộc. Hãy dùng CSV mẫu.'],
 hierarchy_field_missing:['Each hierarchy level needs a location field in CMS.','Mỗi cấp cấu trúc cần có trường vị trí trong CMS.'],
 duplicate_unit:['Duplicate unit within the same hierarchy.','Trùng mã căn trong cùng cấp cấu trúc.'],
 required_value_missing:['A required value is missing.','Thiếu giá trị bắt buộc.'],
 invalid_choice:['Value is not a configured choice.','Giá trị không khớp lựa chọn đã cấu hình.'],
 invalid_number:['Invalid number. Use digits and a decimal point.','Số không hợp lệ. Dùng chữ số và dấu chấm thập phân.'],
 invalid_csv:['Malformed CSV. Export a comma-separated UTF-8 file.','CSV sai định dạng. Xuất tệp UTF-8 phân tách bằng dấu phẩy.'],
 column_count_mismatch:['Column count does not match the header.','Số cột không khớp hàng tiêu đề.'],
 too_many_rows:['Maximum 2,000 units per preview.','Tối đa 2.000 căn mỗi lần xem thử.'],
};
const PAGE_SIZE=50;
export default function ConfiguredWorkspace({api,teamId,projectId,lang='vi',productMode,onProductMode}){
 const vi=lang==='vi',t=(en,v)=>vi?v:en,embedded=Boolean(onProductMode);
 const [model,setModel]=useState(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[fileError,setFileError]=useState('');
 const [inventoryId,setInventory]=useState(''),[rows,setRows]=useState([]),[fileName,setFileName]=useState('');
 const [viewId,setView]=useState(''),[scope,setScope]=useState({}),[selected,setSelected]=useState(''),[localMode,setLocalMode]=useState('overview'),[page,setPage]=useState(0),[reload,setReload]=useState(0);
 const mode=embedded?productMode:localMode;
 const setMode=embedded?onProductMode:setLocalMode;
 const importEpoch=useRef(0);
 const [stored,setStored]=useState(null),[rawCsv,setRawCsv]=useState(null),[inventoryBusy,setInventoryBusy]=useState(false),[storageError,setStorageError]=useState('');
 const [master,setMaster]=useState(null),[masterBusy,setMasterBusy]=useState(false),[masterError,setMasterError]=useState(''),[syncProgress,setSyncProgress]=useState(''),[importStatus,setImportStatus]=useState('');
 const masterPath=ROOT+'/'+teamId+'/projects/'+projectId+'/master-data';
 useEffect(()=>{
  let live=true;setMaster(null);setMasterError('');setImportStatus('');setMasterBusy(true);
  if(!model||model.kind!=='high-rise'){setMasterBusy(false);return;}
  api(masterPath,{signal:AbortSignal.timeout(25000)}).then(data=>{if(live&&Array.isArray(data.units))setMaster(data)}).catch(e=>{if(live&&e.message!=='not_found')setMasterError(e.message)}).finally(()=>live&&setMasterBusy(false));
  return()=>{live=false};
 },[api,model,masterPath]);
 const syncMaster=async()=>{
  if(!master?.canSync||syncProgress)return;
  setMasterError('');setSyncProgress('0 / '+master.assets.length);
  try{
   let completed=0;
   for(let i=0;i<master.assets.length;i+=3)await Promise.all(master.assets.slice(i,i+3).map(async a=>{
    await syncMasterOriginal(masterPath,a);setSyncProgress(++completed+' / '+master.assets.length);
   }));
   setSyncProgress('Đang xác minh dữ liệu…');
   setMaster(await api(masterPath,{method:'POST',signal:AbortSignal.timeout(90000)}));
  }catch(e){setMasterError(e.message)}finally{setSyncProgress('')}
 };
 const importOriginals=async e=>{
  const files=Array.from(e.target.files||[]);e.target.value='';
  if(!files.length||!master?.canSync||syncProgress)return;
  setMasterError('');setImportStatus('');setSyncProgress('Đang xác minh SHA-256…');
  try{
   const matched=await matchMasterOriginals(master.assets,files);
   let done=0;
   for(const {asset,file} of matched){await uploadMasterOriginal(masterPath,asset,file);setSyncProgress(++done+' / '+matched.length);}
   setSyncProgress('Đang xác minh kho ảnh…');
   try{setMaster(await api(masterPath,{method:'POST',signal:AbortSignal.timeout(90000)}));setImportStatus('Đã xác minh đủ ảnh gốc. Tải lại trang để xem ảnh.');}
   catch(error){if(error.message!=='master_assets_incomplete')throw error;setImportStatus('Đã nhập '+done+' ảnh gốc đã xác minh; kho còn thiếu ảnh. Tải lại trang để xem ảnh đã nhập.');}
  }catch(error){setMasterError(error.message)}finally{setSyncProgress('')}
 };
 const design=useWorkspaceDesign(api,embedded&&(master||model?.kind==='high-rise')&&inventoryId?ROOT+'/'+teamId+'/projects/'+projectId+'/design/'+inventoryId:null);
 const inventoryPath=ROOT+'/'+teamId+'/projects/'+projectId+'/inventory/'+inventoryId;
 useEffect(()=>{
  let live=true;importEpoch.current++;setBusy(true);setError('');setModel(null);setRows([]);setFileName('');setFileError('');setStored(null);setRawCsv(null);setStorageError('');setScope({});setSelected('');setPage(0);
  if(!isWorkspaceId(teamId)||!isWorkspaceId(projectId)){setError('invalid_workspace');setBusy(false);return;}
  api(ROOT+'/'+teamId+'/projects/'+projectId).then(record=>{
   if(!live)return;
   const next=workspaceFromSavedProject(record,teamId,projectId);
   setModel(next);setInventory(next.inventories[0].id);setView(next.defaultViewId);
   setLocalMode(next.modules.includes('overview')?'overview':'detail');
  }).catch(e=>live&&setError(e.message==='invalid_workspace'?'invalid_workspace':'access_unavailable')).finally(()=>live&&setBusy(false));
  return()=>{live=false;importEpoch.current++;};
 },[api,teamId,projectId,reload]);
 useEffect(()=>{
  if(!model||!inventoryId)return;
  let live=true;setStored(null);setRawCsv(null);setStorageError('');setInventoryBusy(true);
  api(inventoryPath).then(record=>{
   if(!live)return;
   if(record.configurationVersion!==model.version){setStorageError('configuration_changed');return;}
   if(!Number.isSafeInteger(record.version)||record.version<0||typeof record.canEdit!=='boolean')throw Error('invalid_inventory');
   setStored(record);
   if(record.csv!==null&&record.storedConfigurationVersion===model.version){
    setRows(importInventoryCsv(model,inventoryId,record.csv));setFileName(t('Saved inventory','Giỏ hàng đã lưu'));
   }else if(record.version>0)setStorageError('stored_configuration_stale');
  }).catch(e=>{if(live&&e.message!=='not_found')setStorageError(e.message);}).finally(()=>{if(live)setInventoryBusy(false);});
  return()=>{live=false;};
 },[api,model,inventoryId,inventoryPath]);
 const defaultSheetUrl=DEFAULT_SHEET_URLS[teamId+'/'+projectId+'/'+inventoryId]||'';
 useEffect(()=>{
  if(!defaultSheetUrl||!model||!master||inventoryBusy||rows.length>0||rawCsv!==null||storageError)return;
  const controller=new AbortController();
  let live=true;
  fetchConfiguredSheet(defaultSheetUrl,controller.signal).then(csv=>{
   if(!live)return;
   const prepared=prepareConfiguredSheet(model,inventoryId,csv,[],master);
   if(live&&prepared.rows.length){setRows(prepared.rows);setFileName(t('Google Sheet (default)','Google Sheet (mặc định)'));}
  }).catch(()=>{/* keep master fallback if sheet is unreachable */});
  return()=>{live=false;controller.abort();};
 },[defaultSheetUrl,model,master,inventoryId,inventoryBusy,rows.length,rawCsv,storageError]);
 const persist=async()=>{
  if(!stored?.canEdit||!rawCsv||inventoryBusy||stored.configurationVersion!==model.version)return;
  if(stored.version>0&&!window.confirm(t('Save a new inventory revision?','Lưu phiên bản giỏ hàng mới?')))return;
  setInventoryBusy(true);setStorageError('');
  try{
   const result=await api(inventoryPath,{method:'PUT',body:{configurationVersion:model.version,expectedVersion:stored.version,csv:rawCsv}});
   setStored(result);setRawCsv(null);setFileName(t('Saved inventory','Giỏ hàng đã lưu'));
  }catch(e){setStorageError(e.message);}
  finally{setInventoryBusy(false);}
 };
 const syncFromSheet=async sourceCsv=>{
  // Keep the versioned sales inventory separate from the physical master and design.
  if(!stored?.canEdit||rawCsv!==null||inventoryBusy||stored.configurationVersion!==model.version||
     (stored.version>0&&stored.storedConfigurationVersion!==model.version)||masterBusy||masterError)throw Error('configuration_changed');
  if(model.id===ISP_PROJECT&&!master)throw Error('configuration_changed');
  const epoch=importEpoch.current;
  const savedRows=stored.csv===null?[]:importInventoryCsv(model,inventoryId,stored.csv);
  const next=prepareConfiguredSheet(model,inventoryId,sourceCsv,savedRows,master);
  setInventoryBusy(true);setStorageError('');
  try{
   await api(inventoryPath,{method:'PUT',body:{configurationVersion:model.version,expectedVersion:stored.version,csv:next.csv}});
   let confirmed;try{confirmed=await api(inventoryPath)}catch{throw Error('sheet_save_unconfirmed')}
   if(confirmed.version!==stored.version+1||confirmed.storedConfigurationVersion!==model.version||
      JSON.stringify(importInventoryCsv(model,inventoryId,confirmed.csv))!==JSON.stringify(next.rows))throw Error('sheet_save_unconfirmed');
   if(epoch===importEpoch.current){
    setStored(confirmed);setRows(next.rows);setRawCsv(null);setFileName(t('Saved inventory','Giỏ hàng đã lưu'));
   }
   return {matched:next.matched,version:confirmed.version};
  }catch(e){if(epoch===importEpoch.current)setStorageError(e.message);throw e;}
  finally{if(epoch===importEpoch.current)setInventoryBusy(false);}
 };
 const clearRows=()=>{importEpoch.current++;setRawCsv(null);setRows([]);setFileName('');setScope({});setSelected('');setPage(0);setFileError('');};
 const importFile=async e=>{
  const file=e.target.files?.[0];e.target.value='';if(!file)return;
  clearRows();const epoch=importEpoch.current;
  try{
   if(file.size>MAX_CSV_BYTES)throw Error('file_too_large');
   const text=await file.text();if(epoch!==importEpoch.current)return;
   const next=importInventoryCsv(model,inventoryId,text);
   setRows(next);setRawCsv(text);setFileName(file.name);
  }catch(e){if(epoch===importEpoch.current)setFileError(e.message);}
 };
 const message=code=>{const [key,line]=code.split('|');const pair=errors[key];return (pair?pair[vi?1:0]:t('Cannot load the workspace or data. Check access and format.','Không tải được workspace hoặc dữ liệu. Hãy kiểm tra quyền và định dạng.'))+(line?' '+t('Row','Dòng')+' '+line:'');};
 const download=()=>{
  try{
   const url=URL.createObjectURL(new Blob(['\uFEFF',inventoryTemplate(model,inventoryId)],{type:'text/csv;charset=utf-8'}));
   const a=document.createElement('a');a.href=url;a.download='plotflow-inventory-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){setFileError(e.message);}
 };
 if(!model)return <main className="pf-configured-workspace">{!embedded&&<a href="/admin">{t('Back to CMS','Về CMS')}</a>}<p role={error?'alert':'status'}>{busy?t('Loading saved configuration…','Đang tải cấu hình đã lưu…'):message(error)}</p>{error&&<PFButton onClick={()=>setReload(v=>v+1)}>{t('Retry','Thử lại')}</PFButton>}</main>;
 const allMasterRows=master?masterRows(master,rows):rows;
 const inventoryCodes=rows.length?new Set(rows.map(r=>String(r.values.unit_code??'').trim().toUpperCase()).filter(Boolean)):null;
 const detailRows=inventoryCodes?allMasterRows.filter(r=>inventoryCodes.has(String(r.master?.unit_code??r.values.unit_code??'').trim().toUpperCase())):allMasterRows;
 const masterSyncTools=master&&master.storage!=='azure'&&master.canSync&&<div className="pf-master-sync"><PFButton disabled={!!syncProgress} onClick={syncMaster}>{syncProgress||'Đồng bộ kho dự án'}</PFButton><label className="pf-cw-upload">Nhập ảnh gốc WebP<input type="file" multiple accept=".webp,image/webp" disabled={!!syncProgress} onChange={importOriginals}/></label>{importStatus&&<span role="status">{importStatus}</span>}</div>;
 const masterStatus=<>{masterBusy&&<small role="status">Đang tải dữ liệu căn hộ…</small>}{master&&<small>{rows.length?`${detailRows.length} căn trong giỏ`:`${master.units.length} căn · ${master.storage==='azure'?'Kho dự án':'Bản staging'}`}</small>}{masterError&&<small role="alert">Lỗi đồng bộ ({masterError})</small>}</>;
 const canDesign=model.kind==='high-rise'&&model.modules.includes('detail');
 const stagingDesign=!embedded&&canDesign&&new URLSearchParams(window.location.search).get('view')==='detail-design';
 if(stagingDesign)return <HighRiseDetailStudio api={api} model={model} rows={detailRows} master={master} masterRoot={masterPath} inventoryBusy={inventoryBusy} fileName={fileName} onImport={importFile} onDownload={download} fileError={fileError?message(fileError):''} storageError={storageError?message(storageError):''}/>;
 const fields=new Map(model.fields.map(f=>[f.id,f]));
 const view=model.views.find(v=>v.id===viewId)??model.views[0];
 const filtered=filterUnits(rows,scope),visible=filtered.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE);
 const unit=filtered.find(r=>r.id===selected);
 const hasOverview=model.modules.includes('overview'),hasDetail=model.modules.includes('detail');
 const label=(id,value)=>displayField(fields.get(id),value,lang);
 const openUnit=id=>{if(hasDetail){setSelected(id);setMode('detail');}};
 const inventorySelector=embedded?<ProjectScopeControls inventories={model.inventories} inventoryId={inventoryId} onInventory={id=>{if(design?.dirty&&!window.confirm("Đổi giỏ và bỏ thay đổi chưa lưu?"))return;clearRows();setInventory(id);}} disabled={inventoryBusy||design?.saving} showSingle showInventoryLabel={mode==="overview"}/>:<PFSelect label={t('Inventory','Giỏ hàng')} aria-label={t('Inventory','Giỏ hàng')} value={inventoryId} disabled={inventoryBusy} onChange={e=>{clearRows();setInventory(e.target.value);}}>{model.inventories.map(i=><option key={i.id} value={i.id}>{i.label}</option>)}</PFSelect>;
 const sourceDialog=<InventorySourceDialog scope={model.name+' · '+(model.inventories.find(i=>i.id===inventoryId)?.label||'')}>
   <p>{rows.length?rows.length+' '+t('inventory units','căn trong giỏ'):t('No saved inventory yet.','Chưa có giỏ hàng đã lưu.')}{stored&&' · '+t('Revision','Phiên bản')+' '+stored.version}</p>
   {stored?.canEdit&&<ConfiguredGoogleSheetSource key={teamId+'/'+projectId+'/'+inventoryId+'/'+model.version}
    scope={teamId+'/'+projectId+'/'+inventoryId} defaultUrl={defaultSheetUrl} lang={lang}
    disabled={inventoryBusy||rawCsv!==null||masterBusy||!!masterError||!!design?.saving||!!design?.dirty||
      (stored.version>0&&stored.storedConfigurationVersion!==model.version)}
    onSync={syncFromSheet}/>}
   <p>{t('Inventory sources are managed in project settings.','Nguồn dữ liệu được quản lý trong cấu hình dự án.')}</p>
   {masterSyncTools}
   {stored?.canEdit&&<a className="pf-ds-button is-secondary" href={'/admin?'+new URLSearchParams({workspace:model.id,team:model.teamId,lang})}>{t('Manage project data','Quản lý dữ liệu dự án')} ↗</a>}
   {storageError&&<p role="alert">{message(storageError)}</p>}
 </InventorySourceDialog>;
 const sourceControls=<><InventorySourceButton disabled={inventoryBusy}/>{sourceDialog}</>;
 const detailSourceControls=<><InventorySourceButton compact disabled={inventoryBusy}/>{sourceDialog}</>;
 const selectScope=(at,value)=>{const next={...scope,[model.hierarchy[at].fieldId]:value};for(const l of model.hierarchy.slice(at+1))delete next[l.fieldId];setScope(next);setSelected('');setPage(0);};
 if(embedded&&mode==='detail'&&canDesign)return <HighRiseDetailStudio api={api} key={inventoryId} design={design} model={model} rows={detailRows} master={master} masterRoot={masterPath} inventoryBusy={inventoryBusy} inventoryId={inventoryId} fileName={fileName} storageError={storageError?message(storageError):''} embedded selectedId={selected} onSelect={setSelected} inventoryControls={inventorySelector} sourceControls={detailSourceControls} status={<>{masterStatus}{inventoryBusy&&<span role="status">{t('Loading inventory…','Đang tải giỏ hàng…')}</span>}</>}/>;
 if(embedded&&mode==='overview'&&(master||masterBusy&&model.kind==='high-rise'))return <MasterFloorplan design={design} loading={masterBusy} projectName={model.name} master={master} root={masterPath} selected={selected} onSelect={setSelected} onDetail={hasDetail?openUnit:undefined} inventoryControls={inventorySelector} sourceControls={sourceControls} status={masterStatus}/>;

 const hierarchyControls=<>{model.hierarchy.map((level,index)=>{
    if(!level.fieldId)return null;
    const prior=Object.fromEntries(model.hierarchy.slice(0,index).map(l=>[l.fieldId,scope[l.fieldId]??'']));
    const options=[...new Set(filterUnits(rows,prior).map(r=>String(r.values[level.fieldId]??'')).filter(Boolean))];
    return <PFSelect key={level.id} label={level.label} aria-label={level.label} value={scope[level.fieldId]??''} onChange={e=>selectScope(index,e.target.value)}><option value="">{t('All','Tất cả')}</option>{options.map(v=><option key={v} value={v}>{v}</option>)}</PFSelect>;
   })}</>;
 if(embedded&&mode==='detail'&&hasDetail){
  const current=unit??filtered[0];
  return <WireframeDetail name={model.name} code={current?.values.unit_code} sidebar={<>
    <div className="pf-detail-inventory-bar">{inventorySelector}{detailSourceControls}</div>
    {hierarchyControls}
    <WorkspaceUnitPicker key={inventoryId} rows={filtered} model={model} selected={current?.id} onOpen={setSelected}/>
   </>}>
    {current?<dl className="pf-cw-detail">{model.detailFields.map(id=><React.Fragment key={id}><dt>{fields.get(id).label}</dt><dd>{label(id,current.values[id])}</dd></React.Fragment>)}</dl>:<p role="status">{inventoryBusy?t('Loading inventory…','Đang tải giỏ hàng…'):t('No matching units.','Không có căn phù hợp.')}</p>}
     </WireframeDetail>;
 }
 const overviewPanel=hasOverview&&view?<PFPanel title={t('Overview','Tổng thể')} subtitle={filtered.length+' '+t('matching units','căn phù hợp')}>
     <PFSelect label={t('Configured view','Giao diện đã cấu hình')} aria-label={t('Configured view','Giao diện đã cấu hình')} value={view.id} onChange={e=>{setView(e.target.value);setPage(0);}}>{model.views.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</PFSelect>
     {view.layout==='map'?<p>{embedded?t('Floorplan is not connected yet.','Chưa kết nối mặt bằng tầng.'):t('This map view needs a verified plan binding; no map is fabricated.','Giao diện bản đồ cần kết nối mặt bằng đã kiểm tra; không tự tạo bản đồ giả.')}</p>:!rows.length?<p>{embedded?t('No saved inventory yet.','Chưa có giỏ hàng đã lưu.'):t('Import a CSV to view your actual units.','Nhập CSV để xem các căn thật của bạn.')}</p>:!filtered.length?<p>{t('No matching units.','Không có căn phù hợp.')}</p>:
      view.layout==='table'?<div className="pf-cw-table"><table><thead><tr>{view.fieldIds.map(id=><th key={id}>{fields.get(id).label}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.id}>{view.fieldIds.map(id=><td key={id}>{id==='unit_code'&&hasDetail?<PFButton onClick={()=>openUnit(r.id)}>{label(id,r.values[id])}</PFButton>:label(id,r.values[id])}</td>)}</tr>)}</tbody></table></div>:
      <div className="pf-cw-groups">{groupUnits(visible,view).map(g=><section key={g.key}><h3>{g.values.map((v,i)=>label(view.groupBy[i],v)).join(' / ')}</h3><div className="pf-cw-units">{g.rows.map(r=><article key={r.id}>{hasDetail?<PFButton onClick={()=>openUnit(r.id)}>{r.values.unit_code}</PFButton>:<strong>{r.values.unit_code}</strong>}<dl>{view.fieldIds.filter(id=>id!=='unit_code').map(id=><React.Fragment key={id}><dt>{fields.get(id).label}</dt><dd>{label(id,r.values[id])}</dd></React.Fragment>)}</dl></article>)}</div></section>)}</div>}
     {view.layout!=='map'&&filtered.length>PAGE_SIZE&&<div className="pf-cw-toolbar"><PFButton disabled={!page} onClick={()=>setPage(p=>p-1)}>{t('Previous','Trước')}</PFButton><span>{page+1} / {Math.ceil(filtered.length/PAGE_SIZE)}</span><PFButton disabled={(page+1)*PAGE_SIZE>=filtered.length} onClick={()=>setPage(p=>p+1)}>{t('Next','Sau')}</PFButton></div>}
    </PFPanel>:null;
 const planPreview=<>{hasOverview&&model.plans.length>0&&mode==='overview'&&<ConfiguredPlanPreview key={JSON.stringify([model.id,model.version,inventoryId,stored?.version,rawCsv!==null,scope])} api={api} model={model} scope={scope} rows={filtered} inventoryId={inventoryId} inventoryVersion={rawCsv===null&&stored?.storedConfigurationVersion===model.version?stored.version:0} lang={lang} openUnit={hasDetail?openUnit:undefined}/>}</>;
 const structureRail=<><PFInspectorSection title={t('Project structure','Cấu trúc dự án')} meta={model.kind==='high-rise'?t('High-rise','Cao tầng'):t('Low-rise','Thấp tầng')}><ol>{model.hierarchy.map(l=><li key={l.id}>{l.label}</li>)}<li>{model.fields.find(f=>f.id==='unit_code').label}</li></ol></PFInspectorSection>
    <PFInspectorSection title={t('Plan declarations','Khai báo mặt bằng')}>{model.plans.length?<ul>{model.plans.map(p=><li key={p.id}>{p.label}</li>)}</ul>:<p>{t('No plan declared.','Chưa khai báo mặt bằng.')}</p>}{!embedded&&<p>{t('Verified vector processing and design export are not enabled.','Chưa bật xử lý vector và xuất file thiết kế.')}</p>}</PFInspectorSection></>;
 if(embedded&&mode==='overview'&&hasOverview)return <OverviewWorkspaceFrame adapter="configured"
  header={<OverviewWorkspaceHeader title={model.name} className="pf-overview-hierarchy"><div className="pf-overview-inventory-context">{inventorySelector}{hierarchyControls}{sourceControls}</div></OverviewWorkspaceHeader>}
  rail={<>{masterStatus}{structureRail}{inventoryBusy&&<span role="status">{t('Loading inventory…','Đang tải giỏ hàng…')}</span>}</>}
  stage={<div className="pf-masterplan-stage pf-workspace-plan-viewport pf-workspace-configured-content" data-overview-render-mode="floorplan">
    {!rows.length&&<div className="pf-workspace-empty-plan"><OverviewWireframe label="MẶT BẰNG / FLOORPLAN" title={t('Workspace wireframe','Bản khung workspace')} description={t('Connect verified project data to fill this workspace.','Kết nối dữ liệu dự án đã xác minh để điền nội dung.')}/></div>}
    {!!rows.length&&overviewPanel}{!!rows.length&&planPreview}
  </div>}/>;
 return <main className={'pf-configured-workspace'+(embedded?' pf-cw-product':'')}>
  {embedded?<header className="pf-overview-intro"><div className="pf-overview-intro-copy"><h1>{uiText(mode==='overview'?'Overview':'Detail')}</h1><p>{model.name}</p></div></header>:<header className="pf-cw-header">
   <div><a href="/admin">{t('Back to CMS','Về CMS')}</a><h1>{model.name}</h1><p>{t('Private configuration preview','Workspace xem thử riêng tư')} · v{model.version}</p></div>
   {<a href={'/projects/cms-'+model.id}>{t('Open project','Mở dự án trên PlotFlow')} ↗</a>}
   {canDesign&&<a href={'/admin?'+new URLSearchParams({workspace:model.id,team:model.teamId,lang,view:'detail-design'})}>{t('Open Detail design preview','Mở Chấm chi tiết')} ↗</a>}
   <PFButton disabled={inventoryBusy} onClick={()=>setReload(v=>v+1)}>{t('Reload saved configuration','Tải lại cấu hình đã lưu')}</PFButton>
  </header>}
  {!embedded&&<p className="pf-cw-notice">{t('Staging workspace. Only explicitly saved inventory persists; local preview is temporary. Saved floorplan bindings require the staging feature; artwork export is not activated.','Workspace staging. Chỉ giỏ hàng được lưu mới tồn tại lâu dài; bản xem thử là tạm thời. Lưu vị trí căn trên mặt bằng cần bật tính năng staging; chưa kích hoạt xuất thiết kế.')}</p>}
  <div className="pf-cw-toolbar">
   {inventorySelector}{masterStatus}
   {embedded?sourceControls:<>
   {sourceControls}
   <PFButton onClick={download}>{t('Download CSV template','Tải CSV mẫu')}</PFButton>
   <label className="pf-cw-upload">{t('Import inventory CSV','Nhập giỏ hàng CSV')}<input type="file" accept=".csv,text/csv" disabled={inventoryBusy} onChange={importFile}/></label>
   {rows.length>0&&<PFButton disabled={inventoryBusy} onClick={clearRows}>{t('Clear imported data','Xóa dữ liệu đã nhập')}</PFButton>}
   {stored?.canEdit&&<PFButton variant="primary" disabled={inventoryBusy||!rawCsv} onClick={persist}>{t('Save inventory revision','Lưu phiên bản giỏ hàng')}</PFButton>}
   {stored&&<span>{t('Saved version','Phiên bản đã lưu')}: {stored.version}</span>}
   </>}
   {inventoryBusy&&<span role="status">{t('Loading inventory…','Đang tải giỏ hàng…')}</span>}
   {fileName&&<span>{fileName} · {rows.length} {t('units','căn')}</span>}
  </div>
  {fileError&&<p role="alert">{message(fileError)}</p>}
  {storageError&&<p role="alert">{storageError==='stored_configuration_stale'?t('Saved inventory belongs to an older configuration. Re-import a compatible CSV before saving.','Giỏ hàng đã lưu thuộc cấu hình cũ. Hãy nhập lại CSV tương thích trước khi lưu.'):storageError==='revision_conflict'||storageError==='configuration_changed'?t('Another version exists. Reload before saving again.','Đã có phiên bản khác. Tải lại trước khi lưu.'):message(storageError)}</p>}

  <div className="pf-cw-toolbar">
   {hierarchyControls}
   {!embedded&&hasOverview&&hasDetail&&<PFSegmentedControl label={t('Workspace section','Màn làm việc')} value={mode} onChange={setMode} options={[{value:'overview',label:t('Overview','Tổng thể')},{value:'detail',label:t('Detail','Chi tiết')}]}/>}
  </div>
  <div className="pf-cw-grid">
   <section className="pf-cw-stage">
    {!hasOverview&&!hasDetail?<PFPanel title={t('No enabled workspace module','Chưa bật mô-đun workspace')}>{t('Enable Overview or Detail in CMS.','Hãy bật Tổng thể hoặc Chi tiết trong CMS.')}</PFPanel>:
    mode==='overview'&&hasOverview?overviewPanel:hasDetail?<PFPanel title={t('Detail','Chi tiết')} subtitle={unit?.values.unit_code??t('Select a unit','Chọn căn')}>
     <PFSelect label={t('Unit','Căn')} aria-label={t('Unit','Căn')} value={selected} onChange={e=>setSelected(e.target.value)}><option value="">{t('Select unit','Chọn căn')}</option>{filtered.map(r=><option key={r.id} value={r.id}>{model.hierarchy.map(l=>r.values[l.fieldId]).join(' / ')} / {r.values.unit_code}</option>)}</PFSelect>
     {unit?<dl className="pf-cw-detail">{model.detailFields.map(id=><React.Fragment key={id}><dt>{fields.get(id).label}</dt><dd>{label(id,unit.values[id])}</dd></React.Fragment>)}</dl>:<p>{embedded?t('No unit selected.','Chưa chọn căn.'):t('Choose a unit after importing a CSV.','Chọn căn sau khi nhập CSV.')}</p>}
    </PFPanel>:null}
    {planPreview}
   </section>
   <aside className="pf-cw-rail">
    {structureRail}
   </aside>
  </div>
 </main>;
}


