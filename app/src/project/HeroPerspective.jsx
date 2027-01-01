import React, {useId, useState} from 'react';
import {normalizedPolygonsToSvgStrings} from './hero-view-mapping.mjs';

export const DEFAULT_SPOTLIGHT_CONFIG = Object.freeze({
 enabled: true,
 angle: 90,        // -180..180 deg (90 = wide horizontal front fan like reference, 180 = left, 0 = right)
 spread: 145,      // 20..170 deg opening angle
 length: 1.45,     // 0.3..2.2 reach multiplier
 perspective: 0.44,// 0.2..1.0 vertical foreshortening (lower = flatter, parallel to ground)
 tilt: 0           // -30..30 deg horizon tilt
});

export const SPOTLIGHT_PRESETS = Object.freeze({
 fan: Object.freeze({angle: 90, spread: 145, length: 1.45, perspective: 0.44, tilt: 0}),
 left: Object.freeze({angle: 168, spread: 64, length: 1.4, perspective: 0.48, tilt: 0}),
 right: Object.freeze({angle: 12, spread: 64, length: 1.4, perspective: 0.48, tilt: 0}),
 tight: Object.freeze({angle: 90, spread: 72, length: 1.0, perspective: 0.4, tilt: 0})
});

export function normalizeSpotlightConfig(raw) {
 const c = raw && typeof raw === 'object' ? raw : {};
 const clamp = (v, min, max, fallback) => Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : fallback;
 return {
  enabled: c.enabled !== false,
  angle: clamp(c.angle, -180, 180, DEFAULT_SPOTLIGHT_CONFIG.angle),
  spread: clamp(c.spread, 20, 170, DEFAULT_SPOTLIGHT_CONFIG.spread),
  length: clamp(c.length, 0.3, 2.2, DEFAULT_SPOTLIGHT_CONFIG.length),
  perspective: clamp(c.perspective, 0.2, 1.0, DEFAULT_SPOTLIGHT_CONFIG.perspective),
  tilt: clamp(c.tilt, -30, 30, DEFAULT_SPOTLIGHT_CONFIG.tilt)
 };
}

function computeSpotlightGeometry(polygons, width, height, rawConfig = DEFAULT_SPOTLIGHT_CONFIG) {
 if (!Array.isArray(polygons) || !polygons.length || !width || !height) return null;
 let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
 for (const poly of polygons) {
  for (const [nx, ny] of poly) {
   const px = nx * width, py = ny * height;
   if (px < minX) minX = px;
   if (px > maxX) maxX = px;
   if (py < minY) minY = py;
   if (py > maxY) maxY = py;
  }
 }
 if (!Number.isFinite(minX)) return null;
 const cx = (minX + maxX) / 2;
 const cy = (minY + maxY) / 2;
 const unitSpan = Math.max(maxX - minX, maxY - minY);
 const minDim = Math.min(width, height);

 const cfg = normalizeSpotlightConfig(rawConfig);
 // Auto-scale slightly for very narrow/small units while honoring user's length slider
 const sizeFactor = Math.min(1.15, Math.max(0.75, unitSpan / (minDim * 0.042)));
 const radius = minDim * 0.5 * sizeFactor * cfg.length;

 const theta = (cfg.angle * Math.PI) / 180;
 const halfSpread = ((cfg.spread / 2) * Math.PI) / 180;
 const a1 = theta - halfSpread;
 const a2 = theta + halfSpread;
 const tiltRad = (cfg.tilt * Math.PI) / 180;
 const cosT = Math.cos(tiltRad);
 const sinT = Math.sin(tiltRad);

 // Local circular sector in unprojected ground-plane coordinates (origin at 0,0)
 // SVG <g transform="translate(cx,cy) rotate(tilt) scale(1,perspective)"> turns both the sector
 // AND its radialGradient into a true 3D-foreshortened elliptical light fan.
 const u1 = radius * Math.cos(a1);
 const v1 = radius * Math.sin(a1);
 const u2 = radius * Math.cos(a2);
 const v2 = radius * Math.sin(a2);
 const largeArc = cfg.spread > 180 ? 1 : 0;
 const localSectorPath = `M 0,0 L ${u1.toFixed(1)},${v1.toFixed(1)} A ${radius.toFixed(1)},${radius.toFixed(1)} 0 ${largeArc} 1 ${u2.toFixed(1)},${v2.toFixed(1)} Z`;

 // Project the two edge endpoints to screen coordinates so edge rays keep crisp uniform strokeWidth
 const project = (u, v) => {
  const sx = u;
  const sy = v * cfg.perspective;
  return [cx + sx * cosT - sy * sinT, cy + sx * sinT + sy * cosT];
 };
 const [x1, y1] = project(u1, v1);
 const [x2, y2] = project(u2, v2);

 return {
  cx, cy,
  x1, y1, x2, y2,
  radius,
  perspective: cfg.perspective,
  tilt: cfg.tilt,
  localSectorPath,
  fanTransform: `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${cfg.tilt.toFixed(1)}) scale(1 ${cfg.perspective.toFixed(3)})`,
  rayWidth: Math.max(2.0, +(minDim * 0.0026).toFixed(1))
 };
}

// Canonical 3D perspective highlight renderer.
// Renders the unmodified original perspective image plus crisp toggleable normalized SVG red polygon(s)
// and a bold horizontal 3D-perspective red gradient light fan radiating from the selected apartment.
// Optional preview-only interactiveUnits enable hovering/clicking mapped units on the 3D facade;
// exports never pass interactiveUnits so exported PNGs stay clean.
export default function HeroPerspective({
 asset,
 polygons = [],
 geometryKind = null,
 unitCode = '',
 slotLabel = 'Phối cảnh',
 showOutline = true,
 showSpotlight = true,
 spotlightConfig = DEFAULT_SPOTLIGHT_CONFIG,
 interactiveUnits = [],
 onSelectUnit = null,
 onHoverUnit = null
}) {
 const [failed, setFailed] = useState('');
 const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
 const loaded = Boolean(asset?.url) && failed !== asset.url;
 const hasDimensions = Number.isFinite(asset?.width) && asset.width > 0 && Number.isFinite(asset?.height) && asset.height > 0;
 const svgPolygons = loaded && hasDimensions ? normalizedPolygonsToSvgStrings(polygons, asset.width, asset.height) : [];
 const effectiveSpotlightOn = showSpotlight && spotlightConfig?.enabled !== false;
 const spotlight = effectiveSpotlightOn && svgPolygons.length > 0
  ? computeSpotlightGeometry(polygons, asset.width, asset.height, spotlightConfig)
  : null;
 const guideItems = loaded && hasDimensions && interactiveUnits.length > 0
  ? interactiveUnits
   .filter(item => item.unitCode !== unitCode)
   .map(item => ({
    unitCode: item.unitCode,
    unitType: item.unitType || '',
    unitTypeKey: item.unitTypeKey || '',
    geometryKind: item.geometryKind || 'standard',
    svgList: normalizedPolygonsToSvgStrings(item.polygons, asset.width, asset.height)
   }))
   .filter(item => item.svgList.length > 0)
  : [];
 const hasOverlay = (showOutline && svgPolygons.length > 0) || Boolean(spotlight) || guideItems.length > 0;
 // Crisp architectural stroke for the red apartment outline with white contrast halo.
 const strokeWidth = hasDimensions ? Math.max(3, +(Math.min(asset.width, asset.height) * 0.0036).toFixed(1)) : 3.5;
 const haloWidth = +(strokeWidth * 1.65).toFixed(1);
 const guideStrokeWidth = hasDimensions ? Math.max(0.8, +(Math.min(asset.width, asset.height) * 0.001).toFixed(1)) : 1;
 const rootStyle = typeof document !== 'undefined' && typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
 const token = (name, fallback) => rootStyle?.getPropertyValue(name).trim() || fallback;
 const highlightFill = token('--pf-hero-highlight-fill', 'rgba(224, 0, 0, 0.28)');
 const highlightStroke = token('--pf-hero-highlight-stroke', '#e00000');
 const beamStart = token('--pf-hero-beam-start', '#ff2d2d');
 const beamMid = token('--pf-hero-beam-mid', '#e00000');
 const beamEnd = token('--pf-hero-beam-end', '#ff5252');
 const beamCore = token('--pf-hero-beam-core', '#fff0f0');
 const fanGradId = 'pf-fan-grad-' + uid;
 const ray1GradId = 'pf-ray1-grad-' + uid;
 const ray2GradId = 'pf-ray2-grad-' + uid;

 return (
  <div className={'isp-asset pf-hero-perspective' + (loaded ? ' loaded' : '')} data-hero-view={asset?.key || ''} data-hero-highlight-count={svgPolygons.length}>
   {loaded ? (
    <>
     <img
      src={asset.url}
      alt={asset.label ? `${slotLabel} · ${asset.label}` : slotLabel}
      onError={() => setFailed(asset.url)}
     />
     {hasOverlay && (
      <svg
       xmlns="http://www.w3.org/2000/svg"
       className={'pf-hero-highlight-overlay' + (guideItems.length > 0 ? ' is-interactive' : '')}
       viewBox={`0 0 ${asset.width} ${asset.height}`}
       preserveAspectRatio="xMidYMid meet"
       aria-label={unitCode ? `Vị trí căn ${unitCode} trên phối cảnh` : 'Vị trí căn hộ trên phối cảnh'}
       data-unit-code={unitCode || ''}
       data-geometry-kind={geometryKind || 'standard'}
       onMouseLeave={() => onHoverUnit?.('')}
      >
       {spotlight && (
        <defs>
         <radialGradient id={fanGradId} gradientUnits="userSpaceOnUse" cx="0" cy="0" r={spotlight.radius}>
          <stop offset="0%" stopColor={beamCore} stopOpacity="0.82" />
          <stop offset="16%" stopColor={beamStart} stopOpacity="0.72" />
          <stop offset="48%" stopColor={beamMid} stopOpacity="0.42" />
          <stop offset="78%" stopColor={beamEnd} stopOpacity="0.16" />
          <stop offset="100%" stopColor={beamEnd} stopOpacity="0" />
         </radialGradient>
         <linearGradient id={ray1GradId} gradientUnits="userSpaceOnUse" x1={spotlight.cx} y1={spotlight.cy} x2={spotlight.x1} y2={spotlight.y1}>
          <stop offset="0%" stopColor={beamCore} stopOpacity="0.95" />
          <stop offset="40%" stopColor={beamStart} stopOpacity="0.78" />
          <stop offset="100%" stopColor={beamEnd} stopOpacity="0" />
         </linearGradient>
         <linearGradient id={ray2GradId} gradientUnits="userSpaceOnUse" x1={spotlight.cx} y1={spotlight.cy} x2={spotlight.x2} y2={spotlight.y2}>
          <stop offset="0%" stopColor={beamCore} stopOpacity="0.95" />
          <stop offset="40%" stopColor={beamStart} stopOpacity="0.78" />
          <stop offset="100%" stopColor={beamEnd} stopOpacity="0" />
         </linearGradient>
        </defs>
       )}
       {guideItems.map(item => (
        <g
         key={item.unitCode}
         className="pf-hero-guide-unit"
         role={onSelectUnit ? 'button' : undefined}
         tabIndex={onSelectUnit ? 0 : undefined}
         aria-label={'Chọn căn ' + item.unitCode + (item.unitType ? ' · ' + item.unitType : '')}
         onMouseEnter={() => onHoverUnit?.(item.unitCode)}
         onClick={() => onSelectUnit?.(item.unitCode)}
         onKeyDown={e => {
          if (onSelectUnit && (e.key === 'Enter' || e.key === ' ')) {
           e.preventDefault();
           onSelectUnit(item.unitCode);
          }
         }}
        >
         <title>{item.unitType ? `${item.unitCode} · ${item.unitType}` : item.unitCode}</title>
         {item.svgList.map((points, idx) => (
          <polygon
           key={idx}
           points={points}
           className="pf-hero-guide-polygon"
           data-unit-type={item.unitTypeKey || undefined}
           strokeWidth={guideStrokeWidth}
          />
         ))}
        </g>
       ))}
       {spotlight && (
        <g className="pf-hero-spotlight" style={{pointerEvents: 'none'}}>
         <g transform={spotlight.fanTransform}>
          <path d={spotlight.localSectorPath} fill={`url(#${fanGradId})`} />
         </g>
         <line x1={spotlight.cx} y1={spotlight.cy} x2={spotlight.x1} y2={spotlight.y1} stroke={`url(#${ray1GradId})`} strokeWidth={spotlight.rayWidth} strokeLinecap="round" />
         <line x1={spotlight.cx} y1={spotlight.cy} x2={spotlight.x2} y2={spotlight.y2} stroke={`url(#${ray2GradId})`} strokeWidth={spotlight.rayWidth} strokeLinecap="round" />
        </g>
       )}
       {showOutline && svgPolygons.map((points, index) => (
        <g key={index} style={{pointerEvents: 'none'}}>
         <polygon
          points={points}
          fill="none"
          stroke="#ffffff"
          strokeOpacity="0.86"
          strokeWidth={haloWidth}
          strokeLinejoin="round"
          strokeLinecap="round"
         />
         <polygon
          points={points}
          className="pf-hero-highlight-polygon"
          fill={highlightFill}
          stroke={highlightStroke}
          strokeWidth={strokeWidth}
          data-geometry-kind={geometryKind || 'standard'}
         />
        </g>
       ))}
      </svg>
     )}
    </>
   ) : (
    <div>
     <span className="isp-placeholder-icon" aria-hidden="true" />
     <strong>{slotLabel}</strong>
     <small>{asset ? 'Không tải được ảnh' : 'Chưa có ảnh'}</small>
    </div>
   )}
  </div>
 );
}
