import { useEffect, useMemo, useRef, useState } from "react";
import { listAutoPin3dTargets, lookupAutoPin3dTarget } from "../data/pin3dAutoLookup.js";
import "./VspPin3dGridOverlay.css";

const ARTBOARD_W = 1080;
const ARTBOARD_H = 1920;

export default function VspPin3dGridOverlay({
  projectId = "vinhomes-saigon-park",
  activeUnitCode = "",
  visible = false,
  onSelectUnit = null,
}) {
  const canvasRef = useRef(null);
  const [hovered, setHovered] = useState(null);

  const targets = useMemo(() => (visible ? listAutoPin3dTargets(projectId) : []), [visible, projectId]);
  const activeTarget = useMemo(
    () => (visible && activeUnitCode ? lookupAutoPin3dTarget(activeUnitCode, projectId) : null),
    [visible, activeUnitCode, projectId]
  );
  const activeStreet = useMemo(() => {
    const code = activeTarget?.matchedCode || "";
    const dash = code.indexOf("-");
    return dash > 0 ? code.slice(0, dash) : "";
  }, [activeTarget]);

  useEffect(() => {
    if (!visible || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, ARTBOARD_W, ARTBOARD_H);

    // Subtle dark vignette over the 3D aerial band so glowing dots pop clearly
    const topBandH = 1360;
    ctx.fillStyle = "rgba(8, 16, 28, 0.22)";
    ctx.fillRect(0, 0, ARTBOARD_W, topBandH);

    // Pass 1: All mapped 3D pin coordinates (cool cyan luminous points)
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const sameStreet = activeStreet && t.street === activeStreet;
      if (sameStreet) continue;
      ctx.fillStyle = "rgba(56, 224, 255, 0.22)";
      ctx.beginPath();
      ctx.arc(t.x, t.y, 4.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(186, 248, 255, 0.85)";
      ctx.beginPath();
      ctx.arc(t.x, t.y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pass 2: Same street/block as active unit (warm golden luminous points)
    if (activeStreet) {
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        if (t.street !== activeStreet) continue;
        ctx.fillStyle = "rgba(255, 214, 70, 0.34)";
        ctx.beginPath();
        ctx.arc(t.x, t.y, 6.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "rgba(255, 244, 179, 0.96)";
        ctx.beginPath();
        ctx.arc(t.x, t.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pass 3: Hovered point highlight
    if (hovered) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(hovered.x, hovered.y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Pass 4: Active unit bright glowing target halo & crosshair
    if (activeTarget) {
      const grad = ctx.createRadialGradient(activeTarget.x, activeTarget.y, 2, activeTarget.x, activeTarget.y, 34);
      grad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      grad.addColorStop(0.28, "rgba(255, 224, 94, 0.72)");
      grad.addColorStop(0.65, "rgba(255, 82, 82, 0.28)");
      grad.addColorStop(1, "rgba(255, 82, 82, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(activeTarget.x, activeTarget.y, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 59, 48, 0.95)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(activeTarget.x, activeTarget.y, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }, [visible, targets, activeTarget, activeStreet, hovered]);

  if (!visible || !targets.length) return null;

  function findNearest(event) {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = ((event.clientX - rect.left) / rect.width) * ARTBOARD_W;
    const y = ((event.clientY - rect.top) / rect.height) * ARTBOARD_H;
    let best = null;
    let bestD2 = 16 * 16;
    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const dx = t.x - x;
      const dy = t.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = t;
      }
    }
    return best;
  }

  return (
    <div className="pf-vsp-pin3d-grid" data-export-ignore="true" aria-label="Lưới điểm thả Pin 3D (chỉ xem trước)">
      <canvas
        ref={canvasRef}
        width={ARTBOARD_W}
        height={ARTBOARD_H}
        className="pf-vsp-pin3d-canvas"
        onMouseMove={(e) => setHovered(findNearest(e))}
        onMouseLeave={() => setHovered(null)}
        onClick={(e) => {
          const hit = findNearest(e);
          if (hit && onSelectUnit) onSelectUnit(hit.code);
        }}
      />
      <div className="pf-vsp-pin3d-legend">
        <span className="pf-vsp-pin3d-badge">✦ Lưới Pin 3D · {targets.length.toLocaleString("vi-VN")} điểm (chỉ xem trước, không xuất PNG)</span>
        <span className="pf-vsp-pin3d-key"><i className="is-all" />Toàn khu</span>
        {activeStreet && <span className="pf-vsp-pin3d-key"><i className="is-street" />Dãy {activeStreet}</span>}
        {activeTarget && <span className="pf-vsp-pin3d-key"><i className="is-active" />Căn đang chọn ({activeTarget.matchedCode})</span>}
      </div>
      {hovered && (
        <div
          className="pf-vsp-pin3d-tooltip"
          style={{ left: `${(hovered.x / ARTBOARD_W) * 100}%`, top: `${(hovered.y / ARTBOARD_H) * 100}%` }}
        >
          <strong>{hovered.code}</strong>
          <span>({Math.round(hovered.x)}, {Math.round(hovered.y)})</span>
        </div>
      )}
    </div>
  );
}
