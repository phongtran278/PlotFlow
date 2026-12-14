import { t as uiText } from "../i18n/language.js";
import { createPortal } from "react-dom";
import * as XLSX from "xlsx";
import { houseCatalog } from "../data/assetCatalog.js";
import { architectureExportRows, resolveArchitectureHouseAsset, resolveArchitectureMatch } from "../data/architectureAutoMatch.js";
import "./ArchitectureAutoMatchCard.css";

function percent(value) {
  return `${Math.round(Math.max(0, Math.min(1, Number(value) || 0)) * 100)}%`;
}

function downloadArchitectureWorkbook() {
  const rows = architectureExportRows(houseCatalog);
  const sheet = XLSX.utils.json_to_sheet(rows, {
    header: [
      "unitCode",
      "architectureCode",
      "architectureLabel",
      "expectedAssetKey",
      "houseModel",
      "houseAssetStatus",
      "architectureSource",
      "architectureConfidence",
    ],
  });
  sheet["!cols"] = [
    { wch: 14 },
    { wch: 18 },
    { wch: 42 },
    { wch: 28 },
    { wch: 30 },
    { wch: 20 },
    { wch: 20 },
    { wch: 24 },
  ];
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "ARCHITECTURE_AUTO_MATCH");
  XLSX.writeFile(workbook, "PlotFlow_Architecture_AutoMatch.xlsx");
}

export default function ArchitectureAutoMatchCard({ unit, target, isEditing = false, manualHouse, sheetHouse, onResetHouse }) {
  if (!target || isEditing || !unit) return null;
  const match = resolveArchitectureMatch(unit);
  const house = resolveArchitectureHouseAsset(unit, houseCatalog);
  const effectiveHouse = manualHouse || sheetHouse || house.asset;
  const isManual = match.source === "MANUAL";
  const isAuto = ["AUTO", "DATA_CODE", "DATA_INFERRED"].includes(match.source);
  const hasHouse = Boolean(effectiveHouse);

  return createPortal(
    <section className={`architecture-auto-card ${isManual ? "is-manual" : isAuto ? "is-auto" : "is-empty"}`}>
      <div className="architecture-auto-head">
        <div>
          <span>{uiText("KIẾN TRÚC")}</span>
          <strong>{match.architectureCode || uiText("Chưa xác định")}</strong>
        </div>
        <em>{isManual ? uiText("Chọn tay") : isAuto ? uiText("Tự nhận diện · {{1}}", percent(match.confidence)) : "—"}</em>
      </div>

      <div className="architecture-auto-label">
        {match.architectureLabel || uiText("Chưa xác định kiến trúc")}
      </div>

      {(hasHouse || match.source !== "NONE") && (
        <div className={`architecture-house-status ${hasHouse ? "found" : "missing"}`}>
          <span>{manualHouse ? uiText("ẢNH CHỌN TAY") : sheetHouse ? uiText("ẢNH TỪ DỮ LIỆU NHẬP") : hasHouse ? uiText("ẢNH TỰ ĐỘNG") : uiText("THIẾU ẢNH NHÀ")}</span>
          <strong>{hasHouse ? effectiveHouse.id : (house.suggestedHouseModel || house.expectedAssetKey || match.architectureCode)}</strong>
        </div>
      )}

      {!hasHouse && (
        <div className="architecture-auto-note">
          {match.source !== "NONE"
            ? uiText("Chưa có ảnh khớp mã kiến trúc. Có thể chọn ảnh nhà cho căn này.")
            : match.unmatchedReason === "TYPE_MISMATCH"
              ? uiText("Loại hình trong bảng khác bản đồ kiến trúc. Kiểm tra lại loại hình hoặc bổ sung mã CH đã xác nhận.")
              : uiText("Mã căn chưa có trong dữ liệu kiến trúc đã xác minh. Bổ sung mã CH hoặc tên kiến trúc từ nguồn đã xác nhận.")}
        </div>
      )}

      {manualHouse && onResetHouse && (
        <button type="button" className="architecture-export-button" onClick={onResetHouse}>{uiText("Dùng lại mẫu tự động") + " "}</button>
      )}
      <button type="button" className="architecture-export-button" onClick={downloadArchitectureWorkbook}>{uiText("Xuất Excel đối chiếu kiến trúc") + " "}</button>
    </section>,
    target
  );
}
