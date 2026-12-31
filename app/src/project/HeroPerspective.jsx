import React, {useId, useState} from 'react';
import {normalizedPolygonsToSvgStrings} from './hero-view-mapping.mjs';

export const DEFAULT_SPOTLIGHT_CONFIG = Object.freeze({
 enabled: true,
 direction: 'fan', // 'fan' (horizontal 3D perspective fan like reference) | 'left' | 'right'
 spread: 0.85,     // 0.45 (squeezed for tight gaps) .. 1.25 (wide)
 length: 1.0
});

function computeSpotlightGeometry(polygons, width, height, config = DEFAULT_SPOTLIGHT_CONFIG) {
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

 // Auto-tighten slightly for very narrow/small units (e.g. courtyard gap units)
 const sizeFactor = Math.min(1, Math.max(0.55, unitSpan / (minDim * 0.05)));
 const spread = Number.isFinite(config?.spread) ? Math.min(1.4, Math.max(0.35, config.spread)) : 0.85;
 const lenScale = Number.isFinite(config?.length) ? Math.min(1.5, Math.max(0.4, config.length)) : 1.0;
 const radius = minDim * 0.34 * sizeFactor * lenScale;
 const dir = config?.direction || 'fan';

 // Build a horizontal 3D-perspective light fan (parallel to the ground plane)
 // with apex at (cx, cy), two crisp glowing edge rays, and seamless radial fade-out.
 let x1, y1, x2, y2, midX, midY;
 if (dir === 'left') {
  const reachX = radius * 1.15;
  const fanY = radius * 0.28 * spread;
  x1 = cx - reachX; y1 = cy - fanY * 0.35;
  x2 = cx - reachX; y2 = cy + fanY * 0.95;
  midX = cx - reachX * 1.08; midY = cy + fanY * 0.3;
 } else if (dir === 'right') {
  const reachX = radius * 1.15;
  const fanY = radius * 0.28 * spread;
  x1 = cx + reachX; y1 = cy - fanY * 0.35;
  x2 = cx + reachX; y2 = cy + fanY * 0.95;
  midX = cx + reachX * 1.08; midY = cy + fanY * 0.3;
 } else {
  // 'fan' — wide 3D perspective horizontal light-fan radiating left & right parallel to the ground
  const reachX = radius * 1.15 * spread;
  const dropY = radius * 0.22;
  const frontY = radius * 0.68;
  x1 = cx - reachX; y1 = cy + dropY;
  x2 = cx + reachX; y2 = cy + dropY;
  midX = cx; midY = cy + frontY;
 }

 const fmt = (x, y) => `${x.toFixed(1)},${y.toFixed(1)}`;
 const fanPath = `M ${fmt(cx, cy)} L ${fmt(x1, y1)} Q ${fmt(midX, midY)} ${fmt(x2, y2)} Z`;

 return {
  cx, cy,
  x1, y1, x2, y2,
  radius: Math.max(Math.hypot(x1 - cx, y1 - cy), Math.hypot(x2 - cx, y2 - cy), Math.hypot(midX - cx, midY - cy)),
  fanPath,
  rayWidth: Math.max(1.2, +(minDim * 0.0018).toFixed(1))
 };
}

// Canonical 3D perspective highlight renderer.
// Renders the unmodified original perspective image plus crisp thin normalized SVG red polygon(s)
// and a horizontal 3D-perspective golden-white gradient light fan radiating from the selected apartment.
// Optional preview-only interactiveUnits enable hovering/clicking mapped units on the 3D facade;
// exports never pass interactiveUnits so exported PNGs stay clean.
export default function HeroPerspective({
 asset,
 polygons = [],
 geometryKind = null,
 unitCode = '',
 slotLabel = 'Phối cảnh',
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
 const hasOverlay = svgPolygons.length > 0 || guideItems.length > 0;
 // Thin, refined architectural stroke for the red apartment outline.
 const strokeWidth = hasDimensions ? Math.max(1.2, +(Math.min(asset.width, asset.height) * 0.0016).toFixed(1)) : 1.8;
 const guideStrokeWidth = hasDimensions ? Math.max(0.8, +(Math.min(asset.width, asset.height) * 0.001).toFixed(1)) : 1;
 const rootStyle = typeof document !== 'undefined' && typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
 const token = (name, fallback) => rootStyle?.getPropertyValue(name).trim() || fallback;
 const highlightFill = token('--pf-hero-highlight-fill', 'rgba(224, 0, 0, 0.28)');
 const highlightStroke = token('--pf-hero-highlight-stroke', 'rgb(224, 0, 0)');
 const beamStart = token('--pf-hero-beam-start', '#ffe45e');
 const beamMid = token('--pf-hero-beam-mid', '#f7c948');
 const beamEnd = token('--pf-hero-beam-end', '#ffd166');
 const beamCore = token('--pf-hero-beam-core', '#ffffff');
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
         <radialGradient id={fanGradId} gradientUnits="userSpaceOnUse" cx={spotlight.cx} cy={spotlight.cy} r={spotlight.radius}>
          <stop offset="0%" stopColor={beamCore} stopOpacity="0.62" />
          <stop offset="18%" stopColor={beamStart} stopOpacity="0.52" />
          <stop offset="55%" stopColor={beamMid} stopOpacity="0.24" />
          <stop offset="85%" stopColor={beamEnd} stopOpacity="0.06" />
          <stop offset="100%" stopColor={beamEnd} stopOpacity="0" />
         </radialGradient>
         <linearGradient id={ray1GradId} gradientUnits="userSpaceOnUse" x1={spotlight.cx} y1={spotlight.cy} x2={spotlight.x1} y2={spotlight.y1}>
          <stop offset="0%" stopColor={beamCore} stopOpacity="0.9" />
          <stop offset="45%" stopColor={beamStart} stopOpacity="0.55" />
          <stop offset="100%" stopColor={beamEnd} stopOpacity="0" />
         </linearGradient>
         <linearGradient id={ray2GradId} gradientUnits="userSpaceOnUse" x1={spotlight.cx} y1={spotlight.cy} x2={spotlight.x2} y2={spotlight.y2}>
          <stop offset="0%" stopColor={beamCore} stopOpacity="0.9" />
          <stop offset="45%" stopColor={beamStart} stopOpacity="0.55" />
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
         <path d={spotlight.fanPath} fill={`url(#${fanGradId})`} />
         <line x1={spotlight.cx} y1={spotlight.cy} x2={spotlight.x1} y2={spotlight.y1} stroke={`url(#${ray1GradId})`} strokeWidth={spotlight.rayWidth} strokeLinecap="round" />
         <line x1={spotlight.cx} y1={spotlight.cy} x2={spotlight.x2} y2={spotlight.y2} stroke={`url(#${ray2GradId})`} strokeWidth={spotlight.rayWidth} strokeLinecap="round" />
        </g>
       )}
       {svgPolygons.map((points, index) => (
        <polygon
         key={index}
         points={points}
         className="pf-hero-highlight-polygon"
         fill={highlightFill}
         stroke={highlightStroke}
         strokeWidth={strokeWidth}
         data-geometry-kind={geometryKind || 'standard'}
        />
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
