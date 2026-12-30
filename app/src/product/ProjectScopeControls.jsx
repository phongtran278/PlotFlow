import { PFSelect } from "../design-system/PlotFlowControls.jsx";
import { t } from "../i18n/language.js";
import InventoryTabs from "./InventoryTabs.jsx";

// Presentational only. Callers own the active project, data scope, permissions,
// persistence and route changes. Keep existing layout hooks and DOM order.
export default function ProjectScopeControls({
  showSingle = false, zones = [], zoneId = "", onZone,
  inventories = [], inventoryId, onInventory,
  disabled = false, showInventoryLabel = false, inventoryFirst = false, inventoryMode = 'tabs',
}) {
  const zoneControl = zones.length > 0 ? (
    <PFSelect className="pf-animated-select" label={t("Phân khu / Vịnh")}
      value={zoneId} onChange={event => onZone?.(event.target.value)} disabled={disabled}>
      {zones.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
    </PFSelect>
  ) : null;
  const tabs = <InventoryTabs showSingle={showSingle} inventories={inventories} inventoryId={inventoryId}
    onInventory={onInventory} disabled={disabled} />;
  const inventoryControl = inventoryMode === 'select' ? <PFSelect className="pf-animated-select" label={t("Giỏ hàng")} aria-label={t("Giỏ hàng")} value={inventoryId} onChange={event=>onInventory?.(event.target.value)} disabled={disabled}>
    {inventories.map(({id,label})=><option key={id} value={id}>{label}</option>)}
  </PFSelect> : showInventoryLabel ? (
    <div className="pf-overview-inventory-parent">
      <span>{t("Giỏ hàng")}</span>
      {tabs}
    </div>
  ) : tabs;

  return inventoryFirst
    ? <>{inventoryControl}{zoneControl}</>
    : <>{zoneControl}{inventoryControl}</>;
}
