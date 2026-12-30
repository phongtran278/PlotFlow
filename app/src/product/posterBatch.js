import { t as uiText } from "../i18n/language.js";
function downloadBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function encodeDetailPng(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error(uiText("Xuất PNG thất bại."))), "image/png");
  });
}

export async function runPosterBatch({targets,onProgress,onMessage,render,signal}) {
  const total = targets.length;
  const zip = total > 1 ? new (await import("jszip")).default() : null;
  const names = new Set();
  for (const [index, unit] of targets.entries()) {
    onProgress({ current: index + 1, total });
    onMessage(uiText("Đang xuất {{1}}/{{2}} · {{3}}", index + 1, total, unit.unitCode));
    signal?.throwIfAborted();
    const filename = String(unit.unitCode).replace(/[^A-Za-z0-9._-]/g,"_")+".png";
    if(names.has(filename.toLowerCase()))throw Error("Mã căn trùng tên tệp: "+filename);
    names.add(filename.toLowerCase());
    const canvas=await render(unit);
    const blob = await encodeDetailPng(canvas).finally(() => { canvas.width = 0; });
    signal?.throwIfAborted();
    if (zip) zip.file(filename, blob);
    else {
      downloadBlob(blob, filename);
      onMessage(uiText("Đã xuất {{1}}", filename));
    }
  }
  if (zip) {
    onMessage(uiText("Đang đóng gói ZIP…"));
    const blob = await zip.generateAsync({ type: "blob", compression: "STORE" });
    signal?.throwIfAborted();
    downloadBlob(blob, `PlotFlow_Export_${total}_Units.zip`);
    onMessage(uiText("Đã xuất {{1}} PNG", total));
  }
}
