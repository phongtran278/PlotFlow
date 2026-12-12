const DETAIL_PRICE_FIELDS = [
  ["priceOriginal", "GIÁ CHƯA VAT VÀ KPBT"],
  ["priceStandard", "GIÁ TT CHUẨN"],
  ["priceEarly", "GIÁ TT SỚM"],
  ["price18", "GIÁ HTLS 70% - 18TH"],
  ["price24", "GIÁ HTLS 70% - 24TH"],
];

export function detailPriceRows(unit) {
  const fields = unit.sheetPriceFields;
  const rows = DETAIL_PRICE_FIELDS
    .filter(([key]) => !fields || fields.includes(key))
    .map(([key, label]) => ({ key, label, value: unit[key] }));

  const original = rows.find(({ key }) => key === "priceOriginal");
  if (original && !String(original.value ?? "").trim() && String(unit.overview?.priceBeforeVat ?? "").trim()) {
    original.label = "GIÁ TRƯỚC VAT";
    original.value = unit.overview.priceBeforeVat;
  }

  // The exclusive sheet supplies the four payment prices separately from its base price.
  if (fields && !fields.includes("priceOriginal")) {
    if (String(unit.priceOriginal ?? "").trim()) {
      rows.unshift({ key: "priceOriginal", label: DETAIL_PRICE_FIELDS[0][1], value: unit.priceOriginal });
    } else if (String(unit.overview?.priceBeforeVat ?? "").trim()) {
      rows.unshift({ key: "priceOriginal", label: "GIÁ CHƯA VAT VÀ KPBT", value: unit.overview.priceBeforeVat });
    }
  }
  return rows;
}
