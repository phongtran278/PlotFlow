// Shared, editable defaults for new configuration drafts only.
// Neither presets nor copies create a live workspace, import inventory or bind media.
const level = (id,label,role=id)=>({id,label,role});
const field = (id,label,type,extra={})=>({id,label,type,required:false,...extra});
const number = (id,label,unit)=>field(id,label,'number',{unit});
const choice = (id,label,options)=>field(id,label,'choice',{options:options.map(([id,label])=>({id,label}))});
const plan = (id,label,scopeLevelId)=>({id,label,scopeLevelId,assetId:null,sourceKind:'vector-pdf',tilePolicy:'auto-pyramid',locatorStrategy:'native-vector',codeRule:'exact'});

export function buildProjectBlueprint(kind) {
 if (!['low-rise','high-rise'].includes(kind)) throw new RangeError('unsupported_topology');
 const high=kind==='high-rise';
 const levels=high?[level('building','Tòa'),level('floor','Tầng')]:[level('area','Phân khu'),level('row','Dãy')];
 const fields=[
  field('unit_code','Mã căn','text',{required:true}),
  ...levels.map(l=>field(l.id,l.label,'location',{levelId:l.id})),
  choice('unit_type','Loại sản phẩm',high?[['studio','Studio'],['one_bed','1 phòng ngủ'],['two_bed','2 phòng ngủ'],['three_bed','3 phòng ngủ'],['other','Khác']]:[['townhouse','Nhà phố'],['villa','Biệt thự'],['shophouse','Shophouse'],['other','Khác']]),
  ...(high?[number('net_area','Diện tích thông thủy','m2'),number('gross_area','Diện tích tim tường','m2'),number('bedrooms','Số phòng ngủ','count'),field('balcony_direction','Hướng ban công','text')]:[number('land_area','Diện tích đất','m2'),number('built_area','Diện tích xây dựng','m2'),number('frontage','Mặt tiền','m'),number('storeys','Số tầng','count')]),
  field('price','Giá bán','money',{currency:'VND'}),
  choice('availability','Trạng thái',[['available','Còn hàng'],['reserved','Giữ chỗ'],['sold','Đã bán'],['unknown','Chưa xác định']]),
 ];
 const fieldIds=fields.map(f=>f.id);
 return {schemaVersion:1,topology:{kind,levels:[...levels,level('unit','Căn')]},fields,
  views:[
   {id:'overview',label:'Tổng quan',layout:'board',groupBy:[levels[0].id],fieldIds},
   {id:'level_overview',label:high?'Theo tòa và tầng':'Theo phân khu và dãy',layout:'board',groupBy:levels.map(l=>l.id),fieldIds:[...fieldIds]},
   {id:'inventory_table',label:'Danh sách căn',layout:'table',groupBy:[],fieldIds:[...fieldIds]},
  ],defaultViewId:'overview',
  inventories:[{id:'common',label:'Giỏ hàng chung',source:{kind:'manual',mapping:[]}}],
  plans:high?[plan('building_plan','Mặt bằng tòa', 'building'),plan('floor_plan','Mặt bằng tầng','floor')]:[plan('area_plan','Mặt bằng phân khu','area'),plan('row_plan','Mặt bằng dãy','row')],
  templates:[],modules:['overview','detail','export']};
}
