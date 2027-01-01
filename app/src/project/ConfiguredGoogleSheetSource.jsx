import {useEffect,useRef,useState} from 'react';
import GoogleSheetLinkForm from '../product/GoogleSheetLinkForm.jsx';
import {PFButton,PFSelect} from '../design-system/PlotFlowControls.jsx';
import {googleSheetSelection} from '../core/sales/googleSheetTabs.js';
import {requestGoogleSheetTabs} from '../core/sales/googleSheetReader.js';
import {canonicalSheetLink,fetchConfiguredSheet} from './configured-sheet.mjs';

const KEY='plotflow:configured-sheet:';
const readLink=scope=>{try{return localStorage.getItem(KEY+scope)||''}catch{return ''}};
const writeLink=(scope,url)=>{try{localStorage.setItem(KEY+scope,url)}catch{/* the server snapshot is still saved */}};
const errorLabels={
 invalid_sheet_tab:['Select a Google Sheets tab or paste its link.','Chọn tab Google Sheet hoặc dán link trực tiếp của tab.'],
 sheet_tabs_unavailable:['Cannot list tabs. Open the desired tab and copy its link.','Không đọc được danh sách tab. Hãy mở tab cần dùng rồi sao chép link.'],
 sheet_access:['Cannot read the Sheet. Check its viewing permission.','Không đọc được Sheet. Kiểm tra quyền xem của link.'],
 sheet_price_schema_missing:['This inventory needs a VND price field.','Giỏ hàng cần trường giá tiền VNĐ.'],
 sheet_required_columns:['Sheet must contain unit code and list price columns.','Sheet cần có cột mã căn và giá niêm yết.'],
 sheet_ambiguous_column:['Multiple columns match the same field.','Có nhiều cột trùng trường dữ liệu.'],
 sheet_invalid_price:['Every listed row must have an exact positive VND price.','Mỗi dòng phải có giá nguyên VNĐ hợp lệ, lớn hơn 0.'],
 sheet_unknown_code:['A code is missing from the project master; nothing was saved.','Có mã căn không thuộc kho dự án; chưa lưu thay đổi.'],
 sheet_duplicate_code:['Duplicate or empty unit code; nothing was saved.','Mã căn trùng hoặc bỏ trống; chưa lưu thay đổi.'],
 revision_conflict:['Another version was saved. Reload before syncing.','Giỏ hàng có phiên bản mới. Tải lại trước khi đồng bộ.'],
 sheet_save_unconfirmed:['The save was sent but could not be confirmed. Reload to verify.','Đã gửi yêu cầu lưu nhưng chưa xác minh được. Tải lại để kiểm tra.'],
 configuration_changed:['Configuration changed. Reload before syncing.','Cấu hình đã thay đổi. Tải lại trước khi đồng bộ.'],
 file_too_large:['Sheet exceeds the 512 KiB inventory limit.','Sheet vượt quá giới hạn 512 KiB.'],
};
export default function ConfiguredGoogleSheetSource({scope,lang,disabled,onSync,defaultUrl=''}){
 const vi=lang==='vi',t=(en,v)=>vi?v:en;
 const [url,setUrl]=useState(()=>readLink(scope)||defaultUrl),[active,setActive]=useState(()=>readLink(scope)||defaultUrl);
 const [tabs,setTabs]=useState([]),[gid,setGid]=useState(''),[busy,setBusy]=useState(false);
 const [error,setError]=useState(''),[result,setResult]=useState(null);
 const pending=useRef(null),mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;pending.current?.abort()}},[]);
 const selection=googleSheetSelection(url);
 const change=value=>{setUrl(value);setTabs([]);setGid('');setError('');setResult(null)};
 const run=async work=>{
  if(disabled||pending.current)return;
  const ctrl=new AbortController();pending.current=ctrl;setBusy(true);setError('');setResult(null);
  try{await work(ctrl.signal)}catch(e){if(!ctrl.signal.aborted&&mounted.current)setError(e.message||'sheet_access')}
  finally{if(pending.current===ctrl){pending.current=null;if(mounted.current)setBusy(false)}}
 };
 const lookup=()=>run(async signal=>{
  if(!selection)throw Error('invalid_sheet_tab');
  const next=await requestGoogleSheetTabs(selection.id,signal);
  if(signal.aborted)return;
  setTabs(next);setGid(next.some(x=>String(x.gid)===selection.gid)?selection.gid:next.length===1?String(next[0].gid):'');
 });
 const sync=target=>run(async signal=>{
  const canonical=canonicalSheetLink(target);
  const csv=await fetchConfiguredSheet(canonical,signal);
  if(signal.aborted)return;
  const saved=await onSync(csv);
  if(signal.aborted)return;
  writeLink(scope,canonical);setActive(canonical);setUrl(canonical);setResult(saved);
 });
 const submit=event=>{
  event.preventDefault();
  if(tabs.length&&!gid){setError('invalid_sheet_tab');return}
  if(gid)sync(canonicalSheetLink(url,gid));
  else if(selection?.gid!==null&&selection)sync(url);
  else lookup();
 };
 const message=errorLabels[error?.split('|')[0]];
 return <section className="pf-inventory-sheet-source" aria-label={t('Google Sheet source','Nguồn Google Sheet')}>
  <GoogleSheetLinkForm id="configured-sheet-url" value={url} onChange={change} onSubmit={submit}
    inputDisabled={busy||disabled} submitDisabled={busy||disabled||!url.trim()||!!(tabs.length&&!gid)}
    label={t('Google Sheet link','Link Google Sheet')} placeholder={t('Paste Google Sheet link','Dán link Google Sheet')}
    submitLabel={busy?t('Loading…','Đang xử lý…'):t('Connect & sync','Kết nối & đồng bộ')}>
   <div className="sheet-connect-actions"><PFButton disabled={busy||disabled||!selection} onClick={lookup}>{t('Select Google Sheet tab','Chọn tab Google Sheet')}</PFButton></div>
   {!!tabs.length&&<PFSelect label={t('Tab to connect','Tab cần kết nối')} value={gid} onChange={e=>setGid(e.target.value)} disabled={busy||disabled}>
    <option value="">{t('Choose a tab','Chọn một tab')}</option>
    {tabs.map(tab=><option key={tab.gid} value={String(tab.gid)}>{tab.name}</option>)}
   </PFSelect>}
  </GoogleSheetLinkForm>
  <p className="pf-workspace-note">{t('The Sheet must allow viewing by link. The project master remains unchanged; prices are matched by unit code.','Sheet cần cho phép xem bằng link. Kho căn gốc được giữ nguyên; giá được khớp theo mã căn.')}</p>
  {active&&<div className="sheet-connect-actions"><a href={active} target="_blank" rel="noopener noreferrer">{t('Open linked Sheet','Mở Sheet đã kết nối')}</a>
   <PFButton disabled={busy||disabled} onClick={()=>sync(active)}>{t('Refresh from Sheet','Cập nhật từ Sheet')}</PFButton></div>}
  {busy&&<p role="status">{t('Reading and validating prices…','Đang đọc và kiểm tra giá…')}</p>}
  {result&&<p role="status">{t('Saved','Đã lưu')} {result.matched} {t('matching unit prices · revision','giá đúng mã căn · phiên bản')} {result.version}</p>}
  {error&&<p role="alert">{message?message[vi?1:0]:t('Unable to confirm sync. Check the link, data format and saved revision.','Chưa xác nhận đồng bộ. Kiểm tra link, định dạng và phiên bản đã lưu.')}</p>}
 </section>;
}

