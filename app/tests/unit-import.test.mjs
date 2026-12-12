import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import {normalizeRow,parseCSV,parseWorkbookUnits,getGoogleSheetCSVUrl} from '../src/core/sales/unitImport.js';

test('Vietnamese and legacy field aliases preserve existing unit contract',()=>{
 const row=normalizeRow({'Mã căn':' 00015 ','LOẠI HÌNH SẢN PHẨM':' Liền kề ','SỐ TẦNG':4,'DT ĐẤT M2':125.5,'DTXD M2':200,'Giá TT chuẩn':12345678900,'Giá TT sớm':0,'Mã mẫu nhà':' CH-71 ','Tên mẫu nhà':' Nhật Bản ','TIÊU CHUẨN BÀN GIAO':' Hoàn thiện '});
 assert.equal(row.unitCode,'00015');assert.equal(row.type,'Liền kề');assert.equal(row.floors,4);assert.equal(row.landArea,125.5);assert.equal(row.constructionArea,200);assert.equal(row.priceStandard,12345678900);assert.equal(row.priceEarly,0);assert.equal(row.houseModel,'CH-71');assert.equal(row.architectureCode,'CH-71');assert.equal(row.architectureLabel,'Nhật Bản');assert.equal(row.handover,'Hoàn thiện');
});
test('canonical fields take precedence, including explicit empty strings and zero',()=>{
 const row=normalizeRow({unitCode:'CH-01',MA_CAN:'other',priceStandard:0,TIEN_DO_CHUAN:50,houseModel:'',houseName:'fallback',landArea:0,DT_DAT_M2:99});
 assert.equal(row.unitCode,'CH-01');assert.equal(row.priceStandard,0);assert.equal(row.houseModel,'');assert.equal(row.landArea,0);
 assert.equal(normalizeRow({}).unitCode,'');assert.equal(normalizeRow({}).priceStandard,'');
});
test('existing 30/36-month alias compatibility is preserved without changing payment rules',()=>{
 assert.deepEqual([normalizeRow({VAY_70_30T:30}).price30,normalizeRow({VAY_70_30T:30}).price36],[30,30]);
 assert.deepEqual([normalizeRow({VAY_70_36T:36}).price30,normalizeRow({VAY_70_36T:36}).price36],[36,36]);
 const r=normalizeRow({price30:30,price36:36});assert.equal(r.price30,30);assert.equal(r.price36,36);
});
test('Excel import prioritizes nonempty UNITS sheet, retains leading zeros and ignores blank codes',()=>{
 const wb=XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['MA_CAN'],['A'],['B'],['C']]),'Other');
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Mã căn','Giá TT chuẩn'],['00015','12345678900'],['','999']]),' units ');
 const result=parseWorkbookUnits(wb,XLSX);
 assert.equal(result.sheetName,' units ');assert.equal(result.units.length,1);assert.equal(result.units[0].unitCode,'00015');assert.equal(result.units[0].priceStandard,'12345678900');
});
test('Excel falls back to sheet with most valid units and returns empty for no units',()=>{
 const wb=XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Note'],['none']]),'UNITS');
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['MA_CAN'],['P-01']]),'A');
 XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['MA_CAN'],['P-01'],['P-02']]),'B');
 assert.equal(parseWorkbookUnits(wb,XLSX).sheetName,'B');
 assert.deepEqual(parseWorkbookUnits(XLSX.utils.book_new(),XLSX),{units:[],sheetName:''});
});
test('CSV import processes the first worksheet and filters invalid unit codes',async()=>{
 const units=await parseCSV('MA_CAN,TIEN_DO_CHUAN,LOAI_HINH_SAN_PHAM\nQA-01,12345678900,Liền kề\n,123,Khác\nQA-02,0,Song lập\n');
 assert.deepEqual(units.map(u=>u.unitCode),['QA-01','QA-02']);assert.equal(units[0].priceStandard,12345678900);assert.equal(units[1].priceStandard,0);assert.equal(units[0].type,'Liền kề');
});
test('Google Sheets CSV URL conversion is pure and preserves existing query rules',()=>{
 assert.equal(getGoogleSheetCSVUrl(' https://docs.google.com/spreadsheets/d/fixture-id/edit#gid=42 '),'https://docs.google.com/spreadsheets/d/fixture-id/export?format=csv&gid=42');
 assert.equal(getGoogleSheetCSVUrl('https://docs.google.com/spreadsheets/d/fixture-id/edit'),'https://docs.google.com/spreadsheets/d/fixture-id/export?format=csv&gid=0');
 const url='https://docs.google.com/spreadsheets/d/fixture-id/pub?output=csv';assert.equal(getGoogleSheetCSVUrl(url),url);
 assert.throws(()=>getGoogleSheetCSVUrl(' '),/nhập link/);assert.throws(()=>getGoogleSheetCSVUrl('not-a-sheet'),/không hợp lệ/);
});
test('independent import calls do not share mutable row data across synthetic projects',()=>{
 const a=normalizeRow({unitCode:'QA-01',priceStandard:100}),b=normalizeRow({unitCode:'QA-01',priceStandard:200});
 a.priceStandard=300;assert.equal(b.priceStandard,200);
});

test('Overview and Detail agree on area, type and handover for the same sales row', async () => {
  const { normalizeOverviewRow } = await import('../src/core/sales/overviewRow.js');
  const row = { MA_CAN: 'QA-01', DT_DAT_M2: 0, DTXD_M2: 189.6, LOAI_HINH_SAN_PHAM: 'Liền kề', TIEU_CHUAN_BAN_GIAO: 'Giãn xây', priceAllIn: 123 };
  const detail = normalizeRow(row);
  const overview = normalizeOverviewRow(row);
  assert.deepEqual([overview.code, overview.land, overview.floor, overview.type, overview.handover],
    [detail.unitCode, String(detail.landArea), String(detail.constructionArea), detail.type, detail.handover]);
  assert.equal(overview.priceAllIn, '123');
  assert.equal(normalizeOverviewRow({'Mã lô':'QA-02', 'DT sàn':100}).floor, '100');
});

test('Overview prefers explicitly named prices regardless of workbook column order', async () => {
  const { normalizeOverviewRow } = await import('../src/core/sales/overviewRow.js');
  const prices = [['price18', 3], ['priceEarly', 2], ['Giá All-in', 6], ['priceLandVat', 0]];
  for (const entries of [prices, [...prices].reverse()]) {
    const row = normalizeOverviewRow({ unitCode: 'QA-01', ...Object.fromEntries(entries) });
    assert.deepEqual([row.priceAllIn, row.priceLandVat], ['6', '0']);
  }
  assert.equal(normalizeOverviewRow({unitCode: 'QA-01', price18: 3, priceAllIn: ''}).priceAllIn, '');
  assert.equal(normalizeOverviewRow({unitCode: 'QA-01', price18: 3}).priceAllIn, '');
});

test('project views share workbook selection while retaining both sets of prices', async () => {
  const { normalizeProjectSalesRow } = await import('../src/core/sales/overviewRow.js');
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ unitCode: 'GUIDE-01' }]), 'Guide');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{
    'Mã lô': 'TL12-51', 'TCBG': 'Thô', 'DT đất': 121, 'DT sàn': 177,
    priceStandard: 8000000000, priceEarly: 8100000000,
    price18: 8200000000, price24: 8300000000, priceAllIn: 8400000000,
  }]), 'UNITS');
  const { units: [unit], sheetName } = parseWorkbookUnits(wb, XLSX, normalizeProjectSalesRow);
  assert.equal(sheetName, 'UNITS');
  assert.deepEqual([unit.unitCode, unit.handover, unit.landArea, unit.constructionArea], ['TL12-51', 'Thô', '121', '177']);
  assert.deepEqual([unit.priceStandard, unit.priceEarly, unit.price18, unit.price24], ['8000000000', '8100000000', '8200000000', '8300000000']);
  assert.equal(unit.overview.priceAllIn, '8400000000');
});

test('disconnect clears the active Sheet while restoring a previously imported workbook if available', async () => {
  const { activeSalesDataset, disconnectSalesSheet, overviewSalesUnits } = await import('../src/core/sales/projectSalesSource.js');
  const sheet = { units: [{ overview: { code: 'SHEET-01' } }] };
  const excel = { units: [{ overview: { code: 'EXCEL-01' } }] };
  assert.deepEqual(overviewSalesUnits({ active: 'sheet', sheet, excel }), [{ code: 'SHEET-01' }]);
  assert.equal(activeSalesDataset(disconnectSalesSheet({ active: 'sheet', sheet, excel })), excel);
  assert.deepEqual(overviewSalesUnits(disconnectSalesSheet({ active: 'sheet', sheet, excel: null })), []);
});

test('each inventory keeps separate Sheet rows while common reads the existing project cache', async (context) => {
  const { readSalesSource, writeSalesSource, disconnectSalesSheet } = await import('../src/core/sales/projectSalesSource.js');
  const memory = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) },
  });
  context.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous);
    else delete globalThis.localStorage;
  });
  const project = 'vinhomes-saigon-park';
  const common = { active: 'sheet', sheet: { url: 'common', units: [{ unitCode: 'QA-01', priceStandard: 7 }] } };
  const exclusive = { active: 'sheet', sheet: { url: 'exclusive', units: [{ unitCode: 'QA-01', priceStandard: 9 }] } };
  writeSalesSource(project, common);
  assert.deepEqual(readSalesSource(project, 'common'), common);
  assert.equal(readSalesSource(project, 'exclusive').active, null);
  writeSalesSource(project, exclusive, 'exclusive');
  assert.deepEqual(readSalesSource(project, 'exclusive'), exclusive);
  writeSalesSource(project, disconnectSalesSheet(exclusive), 'exclusive');
  assert.equal(readSalesSource(project, 'exclusive').active, null);
  assert.deepEqual(readSalesSource(project, 'common'), common);
});

test('uses the PlotFlow tab and keeps the workbook price categories separate', async () => {
  const { normalizeProjectSalesRow } = await import('../src/core/sales/overviewRow.js');
  const workbook = XLSX.utils.book_new();
  const append = (name, rows) => XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), name);
  append('GIỎ HÀNG', [{ 'MÃ CĂN': 'OTHER-01' }, { 'MÃ CĂN': 'OTHER-02' }]);
  append('PlotFlow', [{
    'MÃ CĂN': ' QA-01\n',
    'LOẠI CĂN': 'Nhà Phố Liền Kề',
    'ĐẶC ĐIỂM': 'Căn góc',
    'HÌNH THỨC\nBÀN GIAO': 'Giãn xây',
    'DIỆN TÍCH': 60,
    DTXD: 186.7,
    ' GIÁ TRƯỚC VAT': '7,001,000,000',
    ' GIÁ ALL IN': '8,006,000,000',
    ' GIÁ GỐC (CHƯA VAT & KPBT)': 7002000000,
    ' GIÁ TIẾN ĐỘ CHUẨN': 7003000000,
    ' GIÁ TIẾN ĐỘ SỚM': 7004000000,
    ' GIÁ VAY 70% - 18T': 7005000000,
    ' GIÁ VAY 70% - 24T': 7006000000,
    'Tổng Đất và GT TM': '4,000,000,000',
  }]);
  const { sheetName, units } = parseWorkbookUnits(workbook, XLSX, normalizeProjectSalesRow);
  assert.equal(sheetName, 'PlotFlow');
  assert.equal(units.length, 1);
  const [unit] = units;
  assert.deepEqual([unit.unitCode, unit.handover, unit.landArea, unit.constructionArea, unit.floors, unit.roadWidth],
    ['QA-01', 'Giãn xây', '60', '186.7', '', '']);
  assert.deepEqual([unit.priceOriginal, unit.priceStandard, unit.priceEarly, unit.price18, unit.price24],
    ['7002000000', '7003000000', '7004000000', '7005000000', '7006000000']);
  assert.deepEqual([unit.overview.priceBeforeVat, unit.overview.priceAllIn, unit.overview.sourceFeature],
    ['7,001,000,000', '8,006,000,000', 'Căn góc']);
});

test("Saigon Park exclusive imports the sales header below the title and keeps the Overview and Detail prices separate", async () => {
  const { parseProjectSalesCSV } = await import("../src/core/sales/overviewRow.js");
  const { withUnitProfile } = await import("../src/core/sales/unitProfiles.js");
  const rows = [
    ["GIỎ HÀNG ĐQ"],
    ["", "Ngày update"],
    ["STT", "MÃ CĂN", "LOẠI CĂN", "HÌNH THỨC\nBÀN GIAO", "DIỆN TÍCH", "DTXD", "LỘ GIỚI",
      " GIÁ TRƯỚC VAT", " GIÁ ALL IN", "Giá thanh toán chuẩn", "Giá thanh toán sớm",
      "Giá thanh toán vay 70%\n18T", "Giá thanh toán vay 70%\n24T", "ĐẶC ĐIỂM"],
    [1, "TL11-07", "Nhà Phố Liền Kề", "Thô", 50, 159.3, "", "6,000,000,000", "7,000,000,000",
      "6,100,000,000", "5,900,000,000", "6,300,000,000", "6,500,000,000", "Quỹ căn (vos)"],
    ["", "TỔNG"],
    [2, "AS86-49", "Nhà Phố Liền Kề", "Giãn xây", 60, 182, "", 6000000000, 7000000000,
      6100000000, 5900000000, 6300000000, 6500000000, "LK xẻ khe"],
  ];
  const csv = XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet(rows));
  const units = await parseProjectSalesCSV(csv, "vsp-exclusive");
  assert.deepEqual(units.map(unit => unit.unitCode), ["TL11-07", "AS86-49"]);
  assert.deepEqual(units.map(({ showHotDeal, showEarlyMoveIn }) => [showHotDeal, showEarlyMoveIn]),
    [["true", "true"], ["true", ""]]);
  assert.ok(units.every(unit => unit.logoVariant === "LOGO_WHITE"));
  assert.deepEqual(units.map(unit => unit.overview.isVos), [true, false]);
  const [unit] = units;
  const digits = value => String(value).replace(/,/g, "");
  assert.equal(digits(unit.overview.priceBeforeVat), "6000000000");
  assert.equal(digits(unit.overview.priceAllIn), "7000000000");
  assert.equal(unit.priceOriginal, "");
  assert.deepEqual(unit.sheetPriceFields, ["priceStandard", "priceEarly", "price18", "price24"]);
  assert.deepEqual(unit.sheetPriceFields.map(key => digits(unit[key])),
    ["6100000000", "5900000000", "6300000000", "6500000000"]);
  const { detailPriceRows } = await import("../src/core/sales/detailPriceRows.js");
  assert.deepEqual(detailPriceRows(unit).map(({ value }) => digits(value)),
    ["6000000000", "6100000000", "5900000000", "6300000000", "6500000000"]);
  assert.equal(detailPriceRows(unit)[0].label, "GIÁ CHƯA VAT VÀ KPBT");
  assert.equal(detailPriceRows({ ...unit, priceOriginal: "6050000000" })[0].value, "6050000000");
  assert.equal(detailPriceRows({ ...unit, overview: { ...unit.overview, priceBeforeVat: "" } }).length, 4);
  const resolved = withUnitProfile(unit, { "TL11-07": { roadWidth: "13", floors: "3", architectureCode: "LK01" } });
  assert.deepEqual([resolved.roadWidth, resolved.floors, resolved.architectureCode, digits(resolved.priceEarly)],
    ["13", "3", "LK01", "5900000000"]);
  const duplicates = XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet([...rows, rows[3]]));
  await assert.rejects(parseProjectSalesCSV(duplicates, "vsp-exclusive"), /TL11-07/);
  const [legacy] = await parseProjectSalesCSV("MA_CAN,TIEN_DO_SOM\nQA-01,123", "vsp-exclusive");
  assert.equal(legacy.priceEarly, 123);
  assert.equal(legacy.showHotDeal, "");
  assert.equal(legacy.logoVariant, "");
});

test("shared Sheet imports the two current rows below a banner and ignores blank rows", async () => {
  const { parseProjectSalesCSV } = await import("../src/core/sales/overviewRow.js");
  const units = await parseProjectSalesCSV([
    "GIỎ HÀNG CHUNG,,,,,",
    ",,,,,",
    "STT,MÃ CĂN,TIÊU CHUẨN BÀN GIAO,DIỆN TÍCH,LỘ GIỚI,GIÁ TT SỚM",
    ",,,,,",
    "1,TL11-07,Hoàn thiện,80,13,4000000000",
    "2,AS83-32,Giãn xây,100,20,5000000000",
  ].join("\n"));
  assert.deepEqual(units.map(unit => unit.unitCode), ["TL11-07", "AS83-32"]);
  assert.equal(units[0].handover, "Hoàn thiện");
  assert.equal(Number(units[1].priceEarly), 5000000000);
});

test("shared Sheet sends price before VAT and all four payment prices to Detail", async () => {
  const { parseProjectSalesCSV } = await import("../src/core/sales/overviewRow.js");
  const { detailPriceRows } = await import("../src/core/sales/detailPriceRows.js");
  const [unit] = await parseProjectSalesCSV([
    "GIỎ HÀNG CHUNG,,,,,",
    ",,,,,",
    'MÃ CĂN, GIÁ TRƯỚC VAT,Giá thanh toán chuẩn,Giá thanh toán sớm,"Giá thanh toán vay 70%\n18T","Giá thanh toán vay 70%\n24T"',
    "QA-01,5000000000,5100000000,4900000000,5300000000,5400000000",
  ].join("\n"));
  const prices = detailPriceRows(unit);
  assert.deepEqual(prices.map(({ value }) => Number(value)), [5000000000, 5100000000, 4900000000, 5300000000, 5400000000]);
  assert.equal(prices[0].label, "GIÁ TRƯỚC VAT");
  const explicit = detailPriceRows({ ...unit, priceOriginal: "6000000000" });
  assert.equal(explicit[0].label, "GIÁ CHƯA VAT VÀ KPBT");
  assert.equal(explicit[0].value, "6000000000");
});
