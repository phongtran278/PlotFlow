import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import DetailEmptyPreview from "./DetailEmptyPreview.jsx";

function countUnits() {
  return document.querySelectorAll(".unit-select").length;
}

export default function EmptyWorkspaceEnhancer() {
  const [target, setTarget] = useState(null);
  const [empty, setEmpty] = useState(countUnits() === 0);

  useEffect(() => {
    const sync = () => {
      setTarget(document.querySelector(".component-canvas"));
      setEmpty(countUnits() === 0);
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  if (!target || !empty) return null;

  return createPortal(<DetailEmptyPreview />, target);
}
