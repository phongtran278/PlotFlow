export function resolveInventoryScope(project, zoneId, inventoryId) {
  const zone = project?.profile?.inventoryPreview?.zones?.find(({ id }) => id === zoneId);
  const inventory = zone?.inventories.find(({ id }) => id === inventoryId);
  return inventory ? { zone, inventory } : null;
}

const inventoryKey = ({ zone, inventory }) => `${zone.id}/${inventory.id}`;
const unitKey = ({ zone }, code) => `${zone.id}/${code}`;

export function createInventorySnapshot(projectId) {
  return { projectId, units: {}, inventories: {} };
}

export function replaceInventory(snapshot, scope, rows) {
  const units = { ...snapshot.units };
  const offers = rows.map(({ unit, offer }) => {
    const key = unitKey(scope, unit.unitCode);
    const facts = Object.fromEntries(Object.entries(unit).filter(([, value]) => value !== ""));
    units[key] = { ...units[key], ...facts };
    return { ...offer, unitCode: unit.unitCode };
  });
  return {
    ...snapshot,
    units,
    inventories: { ...snapshot.inventories, [inventoryKey(scope)]: offers },
  };
}

export function inventoryUnits(snapshot, scope) {
  return (snapshot.inventories[inventoryKey(scope)] || []).map(({ unitCode, ...offer }) => ({
    ...snapshot.units[unitKey(scope, unitCode)],
    ...offer,
    unitCode,
  }));
}
