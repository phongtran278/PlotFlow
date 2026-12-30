import { t } from "../i18n/language.js";
import "./InventoryTabs.css";

export default function InventoryTabs({ inventories, inventoryId, onInventory, disabled = false, showSingle = false }) {
  if (!inventories.length || (!showSingle && inventories.length < 2)) return null;
  return (
    <nav className="pf-inventory-tabs" aria-label={t("Giỏ hàng")}>
      {inventories.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === inventoryId}
          onClick={() => { if (!showSingle || id !== inventoryId) onInventory(id); }}
          disabled={disabled}
        >
          {t(label)}
        </button>
      ))}
    </nav>
  );
}
