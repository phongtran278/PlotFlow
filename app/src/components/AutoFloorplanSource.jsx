import { subscribeLanguage, t as uiText } from "../i18n/language.js";
import { useEffect, useRef } from "react";
import { releasePreparedFallbackPdf } from "../floorplan/pdfLocator";
import "./AutoFloorplanSource.css";

function setText(node, value) {
  if (!node) return;
  const next = String(value ?? "");
  if (node.textContent !== next) node.textContent = next;
}

function setBooleanProperty(node, property, value) {
  if (!node) return;
  const next = Boolean(value);
  if (Boolean(node[property]) !== next) node[property] = next;
}

export default function AutoFloorplanSource() {
  const pendingLotHighlightRef = useRef(false);
  const bridgeButtonRef = useRef(null);
  const autoConnectKeyRef = useRef("");

  useEffect(() => {
    const root = document.getElementById("root") || document.body;
    let observer;
    let raf = null;
    let lotEditorWasOpen = Boolean(document.querySelector(".lot-editor-shell"));

    function removeBridge() {
      bridgeButtonRef.current?.remove();
      bridgeButtonRef.current = null;
    }

    function releaseRemovedEditorTree(node) {
      if (!(node instanceof Element)) return false;
      const editor = node.matches(".lot-editor-shell") ? node : node.querySelector?.(".lot-editor-shell");
      if (!editor) return false;

      editor.querySelectorAll("img").forEach((img) => {
        const src = img.currentSrc || img.src || "";
        try {
          img.removeAttribute("src");
          img.srcset = "";
        } catch {}
        if (src.startsWith("blob:")) {
          try { URL.revokeObjectURL(src); } catch {}
        }
      });
      editor.querySelectorAll("canvas").forEach((canvas) => {
        try {
          canvas.width = 1;
          canvas.height = 1;
        } catch {}
      });
      return true;
    }

    function releaseLotEditorMemory() {
      releasePreparedFallbackPdf().catch(() => {});
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.dispatchEvent(new CustomEvent("plotflow:lot-memory-released"));
        });
      });
    }

    function findRealLotButton() {
      return document.querySelector(".stage-actions .lot-button:not(.lazy-lot-button)");
    }

    function findBundledButton() {
      const buttons = Array.from(document.querySelectorAll(".locator-card button"));
      return buttons.find((button) => String(button.textContent || "").includes("Use Bundled Masterplan"));
    }

    function findReviewButton() {
      return document.querySelector(".locator-card [data-issue-count]");
    }

    function selectedUnitCode() {
      return document.querySelector(".unit-selector .unit-select.active .unit-main strong")?.textContent?.trim()
        || document.querySelector(".stage-actions > strong")?.textContent?.trim()
        || "";
    }

    function unitButtons() {
      return Array.from(document.querySelectorAll(".unit-selector .unit-select"));
    }

    function locatorState() {
      const status = document.querySelector(".locator-card .locator-status");
      if (!status) return "idle";
      if (status.classList.contains("indexing")) return "indexing";
      if (status.classList.contains("ready")) return "ready";
      if (status.classList.contains("error")) return "error";
      return "idle";
    }

    function locatorCounts() {
      const total = unitButtons().length;
      const summary = document.querySelector(".locator-card .locator-summary");
      const values = summary ? Array.from(summary.querySelectorAll("strong")).map((node) => Number(node.textContent || 0)) : [];
      return {
        total,
        ready: values[0] || 0,
        review: values[1] || 0,
        notFound: values[2] || 0,
      };
    }

    function selectedBadgeState() {
      const badge = document.querySelector(".unit-selector .unit-select.active .floorplan-badge");
      if (!badge) return "unindexed";
      if (badge.classList.contains("ready")) return "ready";
      if (badge.classList.contains("review")) return "review";
      if (badge.classList.contains("not-found")) return "not_found";
      return "unindexed";
    }

    function autoConnectPreparedMasterplan() {
      const buttons = unitButtons();
      if (!buttons.length || locatorState() !== "idle") return;
      const first = buttons[0]?.querySelector(".unit-main strong")?.textContent?.trim() || "";
      const last = buttons.at(-1)?.querySelector(".unit-main strong")?.textContent?.trim() || "";
      const key = `${buttons.length}:${first}:${last}`;
      if (autoConnectKeyRef.current === key) return;

      const bundled = findBundledButton();
      if (!bundled || bundled.disabled) return;
      autoConnectKeyRef.current = key;
      bundled.click();
    }

    function ensureSimpleLocatorCard() {
      const card = document.querySelector(".locator-card");
      if (!card) return;
      if (!card.classList.contains("plotflow-locator-simplified")) card.classList.add("plotflow-locator-simplified");

      let panel = card.querySelector(".plotflow-locator-simple");
      if (!panel) {
        panel = document.createElement("div");
        panel.className = "plotflow-locator-simple";
        panel.innerHTML = `
          <div class="plotflow-locator-simple__status">
            <strong></strong>
            <span></span>
          </div>
          <div class="plotflow-locator-simple__selected"><span></span><strong>—</strong></div>
          <div class="plotflow-locator-simple__actions">
            <button type="button" class="plotflow-locator-simple__edit" aria-describedby="pf-lot-map-availability"></button>
            <button type="button" class="plotflow-locator-simple__review"></button>
          </div>
          <small id="pf-lot-map-availability" hidden></small>`;
        card.querySelector(".unit-list-header")?.after(panel);

        panel.querySelector(".plotflow-locator-simple__edit")?.addEventListener("click", () => {
          const realButton = findRealLotButton();
          if (realButton) {
            realButton.click();
            return;
          }
          const bundled = findBundledButton();
          if (bundled && !bundled.disabled) {
            pendingLotHighlightRef.current = true;
            bundled.click();
          }
        });
        panel.querySelector(".plotflow-locator-simple__review")?.addEventListener("click", () => findReviewButton()?.click());
      }

      const counts = locatorCounts();
      const state = locatorState();
      const found = Math.max(0, counts.total - counts.notFound);
      const statusStrong = panel.querySelector(".plotflow-locator-simple__status strong");
      const statusText = panel.querySelector(".plotflow-locator-simple__status span");
      const selected = selectedUnitCode();
      const badgeState = selectedBadgeState();
      const edit = panel.querySelector(".plotflow-locator-simple__edit");
      const review = panel.querySelector(".plotflow-locator-simple__review");

      setText(panel.querySelector(".plotflow-locator-simple__selected span"), uiText("Selected lot"));
      setText(panel.querySelector(".plotflow-locator-simple__selected strong"), selected || "—");

      if (!counts.total) {
        setText(statusStrong, uiText("Waiting for unit data"));
        setText(statusText, uiText("Connect Google Sheets or import Excel first."));
      } else if (state === "indexing") {
        setText(statusStrong, uiText("Matching {{1}} lots…", counts.total));
        setText(statusText, uiText("Using the prepared masterplan in the background."));
      } else if (state === "ready") {
        setText(statusStrong, uiText("{{1}} / {{2}} lots found", found, counts.total));
        const notes = [];
        if (counts.notFound) notes.push(uiText("{{1}} not found", counts.notFound));
        if (counts.review) notes.push(uiText("{{1}} need review", counts.review));
        setText(statusText, notes.length ? notes.join(" · ") : uiText("All lots are connected and ready."));
      } else if (state === "error") {
        setText(statusStrong, uiText("Masterplan needs attention"));
        setText(statusText, uiText("The prepared locator could not be loaded."));
      } else {
        setText(statusStrong, uiText("Preparing {{1}} lots…", counts.total));
        setText(statusText, uiText("PlotFlow will match the masterplan automatically."));
      }

      const editable = state === "ready" && (badgeState === "ready" || badgeState === "review");
      setBooleanProperty(edit, "disabled", !editable);
      setText(edit, editable && selected ? uiText("Mở bản đồ · {{1}}", selected) : uiText("Mở bản đồ lô"));

      const availability = panel.querySelector("#pf-lot-map-availability");
      const missingLot = Boolean(selected && !editable && state === "ready");
      setBooleanProperty(availability, "hidden", !missingLot);
      setText(availability, missingLot ? uiText("This unit has no map match. Open Map issues to check its unit code.") : "");

      const issueCount = Number(findReviewButton()?.dataset.issueCount || 0);
      setBooleanProperty(review, "hidden", state !== "ready" || issueCount === 0);
      setText(review, issueCount ? uiText("Vấn đề bản đồ · {{1}}", issueCount) : uiText("Vấn đề bản đồ"));
    }

    function handOffIfReady() {
      const realButton = findRealLotButton();
      if (!realButton) return false;
      removeBridge();
      if (pendingLotHighlightRef.current) {
        pendingLotHighlightRef.current = false;
        requestAnimationFrame(() => realButton.click());
      }
      return true;
    }

    function ensureBridge() {
      if (handOffIfReady()) return;
      const stage = document.querySelector(".component-stage");
      const actions = stage?.querySelector(".stage-actions");
      const unitCode = actions?.querySelector("strong")?.textContent?.trim();
      const isEditor = stage?.classList.contains("layout-studio-mode") || stage?.classList.contains("finetune-mode");
      if (!actions || !unitCode || unitCode === "NO DATA" || isEditor) {
        removeBridge();
        return;
      }
      if (bridgeButtonRef.current?.isConnected) return;

      const button = document.createElement("button");
      button.type = "button";
      button.className = "edit-floorplan-top lot-button lazy-lot-button";
      button.textContent = "✦ Lot Highlight";
      button.title = "Edit highlight for the selected lot";
      button.addEventListener("click", () => {
        const realButton = findRealLotButton();
        if (realButton) return realButton.click();
        const bundled = findBundledButton();
        if (!bundled || bundled.disabled) return;
        pendingLotHighlightRef.current = true;
        button.disabled = true;
        button.textContent = "… Loading Lot Highlight";
        bundled.click();
      });
      actions.insertBefore(button, actions.querySelector(".edit-layout-button") || null);
      bridgeButtonRef.current = button;
    }

    function reconcile() {
      raf = null;
      autoConnectPreparedMasterplan();
      ensureSimpleLocatorCard();
      ensureBridge();
    }

    function schedule() {
      if (raf != null) return;
      raf = requestAnimationFrame(reconcile);
    }

    reconcile();
    const unsubscribeLanguage = subscribeLanguage(schedule);
    observer = new MutationObserver((records) => {
      let editorRemoved = false;
      records.forEach((record) => {
        record.removedNodes.forEach((node) => {
          if (releaseRemovedEditorTree(node)) editorRemoved = true;
        });
      });

      const editorIsOpen = Boolean(document.querySelector(".lot-editor-shell"));
      if ((lotEditorWasOpen && !editorIsOpen) || editorRemoved) releaseLotEditorMemory();
      lotEditorWasOpen = editorIsOpen;
      schedule();
    });

    // Observe structural and relevant attribute changes only. Character data used to
    // create a self-sustaining loop because reconcile() rewrote the text it observed.
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "disabled", "data-issue-count"],
    });

    return () => {
      unsubscribeLanguage();
      observer?.disconnect();
      if (raf != null) cancelAnimationFrame(raf);
      removeBridge();
      document.querySelector(".plotflow-locator-simple")?.remove();
      document.querySelector(".locator-card")?.classList.remove("plotflow-locator-simplified");
    };
  }, []);

  return null;
}
