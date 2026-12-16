// The team shares a daily message based on the Vietnam calendar, not the
// device's timezone or page refresh count. No network or project data writes.
export const DAILY_INSIGHTS = Object.freeze([
  ["Làm đúng trước khi làm nhanh.", "Accuracy first. Speed follows."],
  ["Kiểm tra mã căn trước khi xuất.", "Check the unit code before export."],
  ["Một bố cục, một điểm nhấn.", "One layout, one focal point."],
  ["Lưu từng căn trước khi chuyển.", "Save each unit before switching."],
  ["Đọc dữ liệu trước khi thiết kế.", "Read the data before designing."],
  ["Căn chỉnh nhỏ, khác biệt lớn.", "Small alignments. Big impact."],
  ["Chậm một nhịp để tránh làm lại.", "Pause now to avoid rework."],
  ["Giữ dây nối rõ và dễ theo dõi.", "Keep connectors easy to follow."],
  ["Ưu tiên độ rõ hơn trang trí.", "Clarity over decoration."],
  ["Kiểm tra đơn vị trước khi xuất.", "Verify units before exporting."],
  ["Mỗi con số là một trách nhiệm.", "Every number carries responsibility."],
  ["Khoảng trắng cũng là thiết kế.", "Whitespace is design, too."],
  ["Ctrl/Cmd + S để lưu thiết kế.", "Ctrl/Cmd + S saves your design."],
  ["Đừng đoán khi có thể kiểm chứng.", "Verify instead of guessing."],
  ["Soát giá trước khi gửi khách.", "Review prices before sharing."],
  ["Giữ nhịp điệu thị giác nhất quán.", "Keep visual rhythm consistent."],
  ["Kiểm tra vùng tô đúng với mã căn.", "Check that the highlight matches."],
  ["Tự động hóa việc lặp lại.", "Automate repetitive work."],
  ["Xem lại toàn cảnh trước khi xuất.", "Review the whole layout first."],
  ["Đơn giản là kết quả của tinh chỉnh.", "Simplicity comes from refinement."],
  ["Chất lượng đến từ thói quen tốt.", "Quality comes from good habits."],
  ["Một bước nhỏ, một tiến bộ.", "One small step is progress."],
  ["Kiểm tra nguồn trước khi cập nhật.", "Check the source before updating."],
  ["Thông tin quan trọng cần dễ đọc.", "Make key information easy to read."],
  ["Làm rõ trước khi làm đẹp.", "Make it clear before making it beautiful."],
  ["Giữ nguyên tỷ lệ khi chỉnh hình.", "Preserve proportions when editing."],
  ["Sửa một lỗi, học thêm một điều.", "Fix one issue, learn one thing."],
  ["Đối chiếu Overview và Detail.", "Cross-check Overview and Detail."],
  ["Thiết kế tốt phục vụ người xem.", "Good design serves the reader."],
  ["Nhất quán giúp giảm sai sót.", "Consistency reduces mistakes."],
].map(pair => Object.freeze(pair)));

const vietnamDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit",
});

export function insightForDate(date = new Date()) {
  const parts = Object.fromEntries(vietnamDate.formatToParts(date).map(part => [part.type, part.value]));
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  const ordinal = Date.UTC(+parts.year, +parts.month - 1, +parts.day) / 86400000;
  const index = ((ordinal % DAILY_INSIGHTS.length) + DAILY_INSIGHTS.length) % DAILY_INSIGHTS.length;
  const [vi, en] = DAILY_INSIGHTS[index];
  return { day, vi, en };
}
