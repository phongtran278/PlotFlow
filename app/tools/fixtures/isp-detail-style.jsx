import React from 'react';
import {createRoot} from 'react-dom/client';
import '../../src/index.css';
import '../../src/styles/plotflow-tokens.css';
import {captureConfiguredPoster} from '../../src/project/ConfiguredExport.jsx';
import {Poster,imperiaStyle} from '../../src/project/HighRiseDetailStudio.jsx';
import header from '../../src/project/isp-art/header.webp';
import amenities from '../../src/project/isp-art/amenities.webp';
import policy from '../../src/project/isp-art/policy.webp';
import tag from '../../src/project/isp-art/tag.webp';

// Public-safe synthetic visual fixtures, not a project inventory or supplied photos.
const img=(w,h,color)=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'"><rect width="100%" height="100%" fill="'+color+'"/><path d="M0 0 L'+w+' '+h+' M'+w+' 0 L0 '+h+'" stroke="white" stroke-width="4"/></svg>');
const query=new URLSearchParams(location.search),count=Number(query.get('count')||1);
const value=query.has('long')?'12345678901234567890123':'8123456789';
const assets={
 header:{url:header,referenceStrip:true},amenities:{url:amenities},policy:{url:policy,referenceStrip:true},tag:{url:tag},
 hero:{key:'view-1',url:img(1920,1080,'#577050'),width:1920,height:1080,
  ...(query.has('highlight')?{polygons:[[[0.4,0.35],[0.55,0.35],[0.55,0.55],[0.4,0.55]]],geometryKind:'standard'}:{})},
 floor:{url:img(2000,1363,'#91a77f')},layout:{url:img(2000,1921,'#ddd8c4')},
 ...(query.has('missing')?{}:{interior1:{url:img(960,600,'#a58872')},interior2:{url:img(960,600,'#b8a08b')}})
};
const draft={fields:{code:'QA.00.01',type:'2PN',gross:'70.4',net:'63.8',view:'Công viên nội khu',discount:query.has('missing')?'':'6'},count,
 prices:Array.from({length:6},(_,i)=>({label:i===0?'GIÁ NIÊM YẾT':'PHƯƠNG ÁN '+(i+1),amount:query.has('missing')?'':value,note:'(CHÚ THÍCH KIỂM THỬ)'}))};
const poster=()=> <Poster draft={draft} assets={assets} style={imperiaStyle} imperia/>;
createRoot(document.getElementById('root')).render(poster());
window.ispQaExport=()=>captureConfiguredPoster(poster(),1,{});
