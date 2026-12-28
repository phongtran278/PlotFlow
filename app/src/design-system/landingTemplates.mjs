// Canonical landing block catalog and starter templates shared by Design System and CMS LandingBuilder.
// Kept strictly compatible with services/cms-api/src/landing.js schema v1.

export const LANDING_SECTION_CATALOG = [
  { type: "hero", imageLimit: 1, pinnedFirst: true, label: { vi: "Hero / mở đầu", en: "Hero" }, defaultHeading: { vi: "Tổng quan dự án", en: "Project overview" } },
  { type: "intro", imageLimit: 1, pinnedFirst: false, label: { vi: "Giới thiệu", en: "Introduction" }, defaultHeading: { vi: "Giới thiệu dự án", en: "Introduction" } },
  { type: "facts", imageLimit: 0, pinnedFirst: false, label: { vi: "Thông tin dự án", en: "Project facts" }, defaultHeading: { vi: "Thông số nổi bật", en: "Key project facts" } },
  { type: "gallery", imageLimit: 8, pinnedFirst: false, label: { vi: "Thư viện ảnh", en: "Gallery" }, defaultHeading: { vi: "Thư viện hình ảnh", en: "Visual gallery" } },
  { type: "amenities", imageLimit: 0, pinnedFirst: false, label: { vi: "Tiện ích", en: "Amenities" }, defaultHeading: { vi: "Hệ tiện ích", en: "Amenities" } },
  { type: "location", imageLimit: 1, pinnedFirst: false, label: { vi: "Vị trí", en: "Location" }, defaultHeading: { vi: "Vị trí kết nối", en: "Location & connectivity" } },
  { type: "masterplan", imageLimit: 1, pinnedFirst: false, label: { vi: "Mặt bằng", en: "Masterplan" }, defaultHeading: { vi: "Mặt bằng tổng thể", en: "Masterplan" } },
  { type: "products", imageLimit: 0, pinnedFirst: false, label: { vi: "Loại hình", en: "Product types" }, defaultHeading: { vi: "Loại hình sản phẩm", en: "Product types" } },
  { type: "cta", imageLimit: 0, pinnedFirst: false, label: { vi: "Kêu gọi hành động", en: "Call to action" }, defaultHeading: { vi: "Nhận tư vấn & bảng hàng", en: "Request consultation & inventory" } },
];

const catalogByType = new Map(LANDING_SECTION_CATALOG.map(item => [item.type, item]));

export function sectionMeta(type) {
  return catalogByType.get(type) ?? LANDING_SECTION_CATALOG[0];
}

export function sectionImageLimit(type) {
  return sectionMeta(type).imageLimit;
}

export function sectionLabel(type, lang = "vi") {
  const meta = sectionMeta(type);
  return meta.label[lang] || meta.label.vi;
}

export const LANDING_PRESET_TEMPLATES = [
  {
    id: "saigon-park-standard-v1",
    version: 1,
    name: { vi: "Mẫu chuẩn Saigon Park (đầy đủ 9 khối)", en: "Saigon Park standard (full 9 sections)" },
    sections: ["hero", "intro", "facts", "masterplan", "products", "amenities", "location", "gallery", "cta"],
  },
  {
    id: "compact-launch-v1",
    version: 1,
    name: { vi: "Mẫu ra mắt nhanh (5 khối cốt lõi)", en: "Compact launch (5 core sections)" },
    sections: ["hero", "intro", "facts", "masterplan", "cta"],
  },
];

export function buildTemplateSections(templateId, lang = "vi", projectName = "", projectDescription = "", createId = () => crypto.randomUUID()) {
  const preset = LANDING_PRESET_TEMPLATES.find(item => item.id === templateId) ?? LANDING_PRESET_TEMPLATES[0];
  const locale = lang === "en" ? "en" : "vi";
  return preset.sections.map((type, index) => {
    const meta = sectionMeta(type);
    const heading = index === 0 && projectName.trim() ? projectName.trim() : meta.defaultHeading[locale];
    const text = index === 0 && projectDescription.trim() ? projectDescription.trim() : "";
    return { id: createId(), type, heading, text, images: [] };
  });
}

// Pure reorder helper: preserves index 0 (hero) as pinned first section per CMS schema invariant.
export function reorderLandingSections(sections, fromIndex, toIndex) {
  if (!Array.isArray(sections) || sections.length < 3) return sections;
  if (fromIndex <= 0 || toIndex <= 0 || fromIndex >= sections.length || toIndex >= sections.length || fromIndex === toIndex) {
    return sections;
  }
  const next = [...sections];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}
