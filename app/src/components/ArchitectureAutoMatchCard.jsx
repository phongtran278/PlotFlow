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
          <span>KIẾN TRÚC</span>
          <strong>{match.architectureCode || "Chưa xác định"}</strong>
        </div>
        <em>{isManual ? "Chọn tay" : isAuto ? `Tự nhận diện · ${percent(match.confidence)}` : "—"}</em>
      </div>

      <div className="architecture-auto-label">
        {match.architectureLabel || "Chưa xác định kiến trúc"}
      </div>

      {(hasHouse || match.source !== "NONE") && (
        <div className={`architecture-house-status ${hasHouse ? "found" : "missing"}`}>
          <span>{manualHouse ? "ẢNH CHỌN TAY" : sheetHouse ? "ẢNH TỪ DỮ LIỆU NHẬP" : hasHouse ? "ẢNH TỰ ĐỘNG" : "THIẾU ẢNH NHÀ"}</span>
          <strong>{hasHouse ? effectiveHouse.id : (house.suggestedHouseModel || house.expectedAssetKey || match.architectureCode)}</strong>
        </div>
      )}

      {!hasHouse && (
        <div className="architecture-auto-note">
          {match.source !== "NONE"
            ? "Chưa có ảnh khớp mã kiến trúc. Có thể chọn ảnh nhà cho căn này."
            : match.unmatchedReason === "TYPE_MISMATCH"
              ? "Loại hình trong bảng khác bản đồ kiến trúc. Kiểm tra lại loại hình hoặc bổ sung mã CH đã xác nhận."
              : "Mã căn chưa có trong dữ liệu kiến trúc đã xác minh. Bổ sung mã CH hoặc tên kiến trúc từ nguồn đã xác nhận."}
        </div>
      )}

      {manualHouse && onResetHouse && (
        <button type="button" className="architecture-export-button" onClick={onResetHouse}>
          Dùng lại mẫu tự động
        </button>
      )}
      <button type="button" className="architecture-export-button" onClick={downloadArchitectureWorkbook}>
        Xuất Excel đối chiếu kiến trúc
      </button>
    </section>,
    target
  );
}
