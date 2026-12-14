const inventories = [
  { id: "private", label: "Riêng" },
  { id: "common", label: "Chung" },
  { id: "vip", label: "VIP" },
];

export const greenParadise = {
  id: "vinhomes-green-paradise",
  code: "VGP",
  name: "Vinhomes Green Paradise",
  developer: "Vinhomes",
  location: "Cần Giờ, TP.HCM",
  status: "Planning",
  tone: "sea",
  profile: {
    inventoryWorkspace: {
      priceUnit: "VND",
      priceFields: [
        { field: "priceStandard", label: "Thanh toán chuẩn" },
        { field: "priceEarly", label: "Thanh toán sớm" },
      ],
      zones: [
        { id: "vinh-tien", label: "Vịnh Tiên", inventories },
        { id: "vinh-ngoc", label: "Vịnh Ngọc", inventories },
      ],
    },
  },
};
