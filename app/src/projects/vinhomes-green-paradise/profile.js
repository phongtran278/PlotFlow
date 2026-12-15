const inventories = [
  { id: "private", label: "Riêng" },
  { id: "common", label: "Chung" },
  { id: "vip", label: "VIP" },
];

const zones = [
  { id: "vinh-tien", label: "Vịnh Tiên", inventories },
  { id: "vinh-ngoc", label: "Vịnh Ngọc", inventories },
];

const salesInventories = zones.flatMap((zone) =>
  zone.inventories.map((inv) => ({
    id: `${zone.id}:${inv.id}`,
    zoneId: zone.id,
    label: inv.label,
  }))
);

export const greenParadise = {
  id: "vinhomes-green-paradise",
  code: "VGP",
  name: "Vinhomes Green Paradise",
  developer: "Vinhomes",
  location: "Cần Giờ, TP.HCM",
  status: "Planning",
  tone: "sea",
  profile: {
    legacyStorage: false,
    sharedWorkspace: true,
    sales: {
      zones: zones.map(({ id, label }) => ({ id, label })),
      inventories: salesInventories,
    },
    overview: { configured: false, groups: ["Hoàn thiện", "Giãn xây", "Xây thô"] },
    inventoryWorkspace: {
      priceUnit: "VND",
      priceFields: [
        { field: "priceStandard", label: "Thanh toán chuẩn" },
        { field: "priceEarly", label: "Thanh toán sớm" },
      ],
      zones,
    },
  },
};
