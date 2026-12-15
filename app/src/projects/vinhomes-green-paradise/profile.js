const inventories = [
  { id: "private", label: "Riêng" },
  { id: "common", label: "Chung" },
  { id: "vip", label: "VIP" },
];

const vinhTienMasterplan = {
  sourceId: "vgp-vinh-tien-page-1",
  manifestUrl: "/masterplan/vinhomes-green-paradise/vinh-tien/manifest.json",
  tileBase: "/masterplan/vinhomes-green-paradise/vinh-tien/page-tiles",
  tileVersion: "32k-1024",
  baseWidth: 32000,
  baseHeight: 22192,
  levelWidths: [1800, 2625, 5250, 10500, 21000, 32000],
  tileSize: 1024,
  frameHeaderRatio: 0.186,
  frames: {
    "vinh-tien:private": "/masterplan/vinhomes-green-paradise/vinh-tien/frames/frame-private.webp",
    "vinh-tien:common": "/masterplan/vinhomes-green-paradise/vinh-tien/frames/frame-common.webp",
    "vinh-tien:vip": "/masterplan/vinhomes-green-paradise/vinh-tien/frames/frame-vip.webp",
  },
};

const zones = [
  { id: "vinh-tien", label: "Vịnh Tiên", inventories, masterplan: vinhTienMasterplan },
  { id: "vinh-ngoc", label: "Vịnh Ngọc", inventories },
];

const salesInventories = zones.flatMap((zone) =>
  zone.inventories.map((inv) => ({
    id: `${zone.id}:${inv.id}`,
    zoneId: zone.id,
    label: inv.label,
  }))
);

function makeSampleUnit(unit) {
  return {
    ...unit,
    sample: true,
    overview: {
      code: unit.unitCode,
      unitCode: unit.unitCode,
      type: unit.unitType,
      unitType: unit.unitType,
      handover: unit.handover,
      land: unit.landArea,
      floor: unit.floorArea,
      landArea: unit.landArea,
      floorArea: unit.floorArea,
      floors: unit.floors,
      direction: unit.direction,
      priceBeforeVat: unit.priceEarly,
      priceAllIn: unit.priceStandard,
      price: unit.priceEarly,
      priceOriginal: unit.priceStandard,
      priceEarly: unit.priceEarly,
      priceStandard: unit.priceStandard,
    },
  };
}

const sampleUnitsByZone = {
  "vinh-tien": [
    makeSampleUnit({
      unitCode: "VT-276",
      unitType: "Liền kề",
      zone: "Vịnh Tiên",
      handover: "Hoàn thiện",
      landArea: "90 m²",
      floorArea: "245 m²",
      floors: "4 tầng",
      direction: "Đông Nam",
      roadWidth: "15m",
      priceStandard: "18.500 tỷ",
      priceEarly: "16.850 tỷ",
      priceVay: "19.200 tỷ",
      price: "16.850 tỷ",
      priceOriginal: "18.500 tỷ",
      promotion: "Ưu đãi Vịnh Tiên",
    }),
    makeSampleUnit({
      unitCode: "SX10-01",
      unitType: "Biệt thự song lập",
      zone: "Vịnh Tiên",
      handover: "Giãn xây",
      landArea: "150 m²",
      floorArea: "310 m²",
      floors: "3 tầng",
      direction: "Tây Bắc",
      roadWidth: "20m",
      priceStandard: "31.200 tỷ",
      priceEarly: "28.400 tỷ",
      priceVay: "32.500 tỷ",
      price: "28.400 tỷ",
      priceOriginal: "31.200 tỷ",
      promotion: "Chiết khấu thanh toán sớm",
    }),
  ],
  "vinh-ngoc": [
    makeSampleUnit({
      unitCode: "VN12-01",
      unitType: "Liền kề",
      zone: "Vịnh Ngọc",
      handover: "Hoàn thiện",
      landArea: "85 m²",
      floorArea: "230 m²",
      floors: "4 tầng",
      direction: "Đông Bắc",
      roadWidth: "13m",
      priceStandard: "17.900 tỷ",
      priceEarly: "16.200 tỷ",
      priceVay: "18.600 tỷ",
      price: "16.200 tỷ",
      priceOriginal: "17.900 tỷ",
      promotion: "Ưu đãi Vịnh Ngọc",
    }),
    makeSampleUnit({
      unitCode: "VN08-15",
      unitType: "Biệt thự đơn lập",
      zone: "Vịnh Ngọc",
      handover: "Xây thô",
      landArea: "240 m²",
      floorArea: "410 m²",
      floors: "3 tầng",
      direction: "Nam",
      roadWidth: "24m",
      priceStandard: "46.800 tỷ",
      priceEarly: "42.500 tỷ",
      priceVay: "48.200 tỷ",
      price: "42.500 tỷ",
      priceOriginal: "46.800 tỷ",
      promotion: "Quà tặng nội thất",
    }),
  ],
};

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
      zones: zones.map(({ id, label, masterplan }) => ({ id, label, ...(masterplan ? { masterplan } : {}) })),
      inventories: salesInventories,
      sampleUnitsByZone,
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
