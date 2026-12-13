import { createPortal } from "react-dom";
import { PFButton } from "../design-system/PlotFlowControls.jsx";
import { PlotFlowIcon } from "../design-system/PlotFlowIcon.jsx";
import { t } from "../i18n/language.js";
import "./InventorySourceDialog.css";

const id = "pf-inventory-source";

export function openInventorySource() {
  const dialog = document.getElementById(id);
  if (dialog && !dialog.open) dialog.showModal();
}

export function InventorySourceButton({ disabled }) {
  return <PFButton className="pf-inventory-source-button" aria-haspopup="dialog" aria-controls={id}
    icon={<PlotFlowIcon name="refresh" />} onClick={openInventorySource} disabled={disabled}>
    {t("Nguồn dữ liệu giỏ")}
  </PFButton>;
}

export function InventorySourceDialog({ scope, children }) {
  return createPortal(
    <dialog id={id} className="pf-inventory-source-dialog" aria-labelledby={id + "-title"}>
      <header>
        <div>
          <h2 id={id + "-title"}>{t("Nguồn dữ liệu giỏ")}</h2>
          {scope && <p>{scope}</p>}
        </div>
        <form method="dialog">
          <PFButton type="submit" variant="quiet" iconOnly icon={<PlotFlowIcon name="close" />} aria-label={t("Close")} />
        </form>
      </header>
      {children}
    </dialog>,
    document.body,
  );
}
