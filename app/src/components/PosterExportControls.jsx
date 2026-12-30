import {t as uiText} from "../i18n/language.js";
export function PosterExportControls({exportScale,setExportScale,exportDetailPngs,selectedUnit,isExporting,sourceClass,exportUnits,exportMessage,exportProgress}){
 return <>
          <div className="export-scale-picker">
            {[1,2,3,4,5].map((scale) => <button key={scale} type="button" className={exportScale === scale ? "active" : ""} onClick={() => setExportScale(scale)}>{scale}×</button>)}
          </div>
          <small className="export-scale-note">{uiText("3× là preset cân bằng. 5× dùng cho zoom sâu / gửi dạng file.")}</small>
          <button type="button" className="export-current-button" onClick={() => exportDetailPngs(selectedUnit ? [selectedUnit] : [])} disabled={!selectedUnit || isExporting || sourceClass === "loading"}>{uiText("Xuất PNG ·") + " "}{selectedUnit?.unitCode || uiText("căn đang xem")}</button>
          <button type="button" className="export-all-button" onClick={() => exportDetailPngs(exportUnits)} disabled={!exportUnits.length || isExporting || sourceClass === "loading"}>
            {exportUnits.length > 1 ? uiText("Xuất ZIP · {{1}} căn", exportUnits.length) : exportUnits.length === 1 ? uiText("Xuất PNG · {{1}} đã chọn", exportUnits[0].unitCode) : uiText("Xuất căn đã chọn")}</button>
          {exportMessage && <div className="export-status"><span>{exportMessage}</span>{isExporting && exportProgress.total > 0 && <div className="export-progress-track"><div className="export-progress-bar" style={{ width: `${(exportProgress.current / exportProgress.total) * 100}%` }} /></div>}</div>}
 </>;
}
