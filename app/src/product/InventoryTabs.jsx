import { t } from "../i18n/language.js";
import "./InventoryTabs.css";

export default function InventoryTabs({ inventories, inventoryId, onInventory, disabled = false }) {
  if (inventories.length < 2) return null;
  return (
    <nav className="pf-inventory-tabs" aria-label={t("Giỏ hàng")}>
      {inventories.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === inventoryId}
          onClick={() => onInventory(id)}
          disabled={disabled}
        >
          {t(label)}
        </button>
      ))}
    </nav>
  );
}
