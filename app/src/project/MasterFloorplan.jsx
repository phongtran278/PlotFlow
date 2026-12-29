import React,{useState} from 'react';
import {polygonPoints,masterAssetUrl} from './master-data.mjs';
import {PFSelect,PFButton,PFPanel} from '../design-system/PlotFlowControls.jsx';
import './MasterFloorplan.css';
export function Floorplan({unit,assets,root,units=[],onSelect}){
 const descriptor=assets.find(a=>a.asset_id===unit?.floor_asset);
 const [failed,setFailed]=useState('');
 if(!descriptor)return <p>Chưa có mặt bằng tầng.</p>;
 const {width,height,asset_id}=descriptor;
 return <div className="pf-master-plan" style={{aspectRatio:width+'/'+height}}>
  {failed===asset_id?<div role="alert" className="pf-master-placeholder">Không tải được ảnh mặt bằng.</div>:<>
   <img src={masterAssetUrl(root,asset_id)} alt={'Mặt bằng '+unit.source_group} onError={()=>setFailed(asset_id)} onLoad={()=>setFailed('')}/>
   <svg viewBox={'0 0 '+width+' '+height} aria-label={'Vị trí căn '+unit.unit_code} className="pf-master-polygons">
    {units.filter(u=>u.unit_code!==unit.unit_code&&u.floor_asset===asset_id).map(u=><polygon key={u.unit_code} points={polygonPoints(u,width,height)} className="pf-master-pick" role="button" tabIndex={0} aria-label={u.unit_code} onClick={()=>onSelect?.(u.unit_code)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect?.(u.unit_code)}}}/>)}
    <polygon points={polygonPoints(unit,width,height)} className="pf-master-selected" data-position-id={unit.position_id}/>
   </svg>
  </>}
 </div>
}
export default function MasterFloorplan({master,root,selected,onSelect,onDetail}){
 const initial=master.units.find(u=>'master:'+u.unit_code===selected);
 const [tower,setTower]=useState(initial?.tower||'A'),[floor,setFloor]=useState(initial?.floor||'07'),[search,setSearch]=useState('');
 const floors=[...new Set(master.units.filter(u=>u.tower===tower).map(u=>u.floor))];
 const choices=master.units.filter(u=>u.tower===tower&&u.floor===floor);
 const unit=choices.find(u=>'master:'+u.unit_code===selected)??choices[0];
 const results=search.trim()?master.units.filter(u=>u.unit_code.includes(search.trim().toUpperCase())).slice(0,15):[];
 const choose=u=>{setTower(u.tower);setFloor(u.floor);onSelect('master:'+u.unit_code);setSearch('')};
 return <PFPanel title="Mặt bằng căn hộ" subtitle={master.units.length+' căn · dữ liệu chủ đầu tư'}>
  <div className="pf-cw-toolbar"><PFSelect label="Tòa" value={tower} onChange={e=>{const t=e.target.value;setTower(t);const next=master.units.find(u=>u.tower===t&&u.floor===floor)??master.units.find(u=>u.tower===t);setFloor(next.floor);onSelect('master:'+next.unit_code)}}>{['A','B'].map(t=><option key={t} value={t}>Sensa {t}</option>)}</PFSelect><PFSelect label="Tầng" value={floor} onChange={e=>{const f=e.target.value;setFloor(f);onSelect('master:'+master.units.find(u=>u.tower===tower&&u.floor===f).unit_code)}}>{floors.map(f=><option key={f}>{f}</option>)}</PFSelect><PFSelect label="Mã căn" value={unit?.unit_code||''} onChange={e=>choose(choices.find(u=>u.unit_code===e.target.value))}>{choices.map(u=><option key={u.unit_code}>{u.unit_code}</option>)}</PFSelect><PFButton variant="primary" disabled={!unit} onClick={()=>onDetail('master:'+unit.unit_code)}>Chấm chi tiết</PFButton></div>
  <label className="pf-master-search">Tìm mã căn<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Ví dụ A.11.18"/></label>{results.length>0&&<div className="pf-master-results">{results.map(u=><PFButton key={u.unit_code} onClick={()=>choose(u)}>{u.unit_code}</PFButton>)}</div>}
  {unit&&<><Floorplan key={unit.floor_asset} unit={unit} assets={master.assets} root={root} units={master.units.filter(u=>u.floor===floor)} onSelect={code=>choose(master.units.find(u=>u.unit_code===code))}/><dl className="pf-cw-detail"><dt>Mã căn</dt><dd>{unit.unit_code}</dd><dt>Loại hình</dt><dd>{unit.unit_type}</dd><dt>Tim tường</dt><dd>{unit.gross_area_m2} m²</dd><dt>Thông thủy</dt><dd>{unit.net_area_m2} m²</dd><dt>Ban công</dt><dd>{unit.balcony}</dd><dt>Hướng view</dt><dd>{unit.view}</dd></dl>{unit.floor_label_status!=='explicit'&&<p className="pf-master-note">Nhãn tầng cần đối chiếu với bảng hàng.</p>}</>}
 </PFPanel>
}
