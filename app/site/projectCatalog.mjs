export const publicProjects = [
  {
    id: "vinhomes-saigon-park",
    name: "Vinhomes Saigon Park",
    developer: "Vinhomes",
    location: "Xuân Thới Sơn, TP.HCM",
    description: "Khám phá cách PlotFlow trình bày một dự án thấp tầng, từ sơ đồ tổng quan đến thiết kế cho từng căn.",
    tone: "forest",
    workspace: true,
  },
  {
    id: "vinhomes-green-paradise",
    name: "Vinhomes Green Paradise",
    developer: "Vinhomes",
    location: "Cần Giờ, TP.HCM",
    description: "Dự án đô thị ven biển tại Cần Giờ.",
    tone: "mist",
  },
  {
    id: "the-global-city",
    name: "The Global City",
    developer: "Masterise Homes",
    location: "Khu Đông TP.HCM",
    description: "Dự án đô thị tại khu Đông TP.HCM.",
    tone: "sand",
  },
];

export const publicProjectPath = id => `/du-an/${id}`;
