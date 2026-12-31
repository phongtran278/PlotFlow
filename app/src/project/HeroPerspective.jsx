import React, {useId, useState} from 'react';
import {normalizedPolygonsToSvgStrings} from './hero-view-mapping.mjs';

export const DEFAULT_SPOTLIGHT_CONFIG = Object.freeze({
 enabled: true,
 direction: 'auto', // 'auto' | 'left' | 'right' | 'up-left' | 'up-right'
 spread: 0.75,      // 0.35 (narrow/squeezed) .. 1.4 (wide)
 length: 1.0        // 0.5 (short) .. 1.5 (long)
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

 // Default: horizontal beam parallel to the ground, flaring outward from building center.
 // Avoids top-left discount ribbon when unit is high and near left edge.
 const dir = config?.direction || 'auto';
 let dx, dy;
 if (dir === 'left') {
  dx = -1; dy = 0;
 } else if (dir === 'right') {
  dx = 1; dy = 0;
 } else if (dir === 'up-left') {
  dx = -0.82; dy = -0.57;
 } else if (dir === 'up-right') {
  dx = 0.82; dy = -0.57;
 } else {
  const avoidLeftRibbon = cx < width * 0.28 && cy < height * 0.32;
  const goRight = avoidLeftRibbon || cx >= width * 0.48;
  dx = goRight ? 1 : -1;
  dy = 0;
 }
 const norm = Math.hypot(dx, dy);
 const ux = dx / norm, uy = dy / norm;
 const px = -uy, py = ux;

 // Auto-tighten beam slightly for small/narrow units (e.g. courtyard gap units) so it stays refined.
 const minDim = Math.min(width, height);
 const sizeFactor = Math.min(1, Math.max(0.58, unitSpan / (minDim * 0.055)));
 const spreadScale = Number.isFinite(config?.spread) ? Math.min(1.5, Math.max(0.3, config.spread)) : 0.75;
 const lengthScale = Number.isFinite(config?.length) ? Math.min(1.6, Math.max(0.4, config.length)) : 1.0;

 const len = minDim * 0.22 * sizeFactor * lengthScale;
 const halfBase = len * 0.22 * spreadScale;
 const coreHalfBase = halfBase * 0.36;
 const bx = cx + ux * len;
 const by = cy + uy * len;

 const fmt = (x, y) => `${x.toFixed(1)},${y.toFixed(1)}`;
 const outerPoints = [
  fmt(cx, cy),
  fmt(bx + px * halfBase, by + py * halfBase),
  fmt(bx - px * halfBase, by - py * halfBase)
 ].join(' ');
 const corePoints = [
  fmt(cx, cy),
  fmt(bx + px * coreHalfBase, by + py * coreHalfBase),
  fmt(bx - px * coreHalfBase, by - py * coreHalfBase)
 ].join(' ');

 return {
  cx, cy, bx, by,
  outerPoints,
  corePoints,
  pinRadius: Math.max(2.2, minDim * 0.0028 * sizeFactor)
 };
}

// Canonical 3D perspective highlight renderer.
// Renders the unmodified original perspective image plus crisp normalized SVG red polygon(s)
// and an adjustable horizontal gradient spotlight beam pointing directly into the selected apartment.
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
 const beamStart = token('--pf-hero-beam-start', '#ff2e2e');
 const beamMid = token('--pf-hero-beam-mid', '#ff6b4a');
 const beamEnd = token('--pf-hero-beam-end', '#ffd166');
 const beamCore = token('--pf-hero-beam-core', '#ffffff');
 const outerGradId = 'pf-beam-outer-' + uid;
 const coreGradId = 'pf-beam-core-' + uid;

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
         <linearGradient id={outerGradId} gradientUnits="userSpaceOnUse" x1={spotlight.cx} y1={spotlight.cy} x2={spotlight.bx} y2={spotlight.by}>
          <stop offset="0%" stopColor={beamStart} stopOpacity="0.86" />
          <stop offset="34%" stopColor={beamMid} stopOpacity="0.44" />
          <stop offset="74%" stopColor={beamEnd} stopOpacity="0.14" />
          <stop offset="100%" stopColor={beamEnd} stopOpacity="0" />
         </linearGradient>
         <linearGradient id={coreGradId} gradientUnits="userSpaceOnUse" x1={spotlight.cx} y1={spotlight.cy} x2={spotlight.bx} y2={spotlight.by}>
          <stop offset="0%" stopColor={beamCore} stopOpacity="0.72" />
          <stop offset="45%" stopColor={beamEnd} stopOpacity="0.22" />
          <stop offset="100%" stopColor={beamCore} stopOpacity="0" />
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
       {spotlight && (
        <g className="pf-hero-spotlight" style={{pointerEvents: 'none'}}>
         <polygon points={spotlight.outerPoints} fill={`url(#${outerGradId})`} />
         <polygon points={spotlight.corePoints} fill={`url(#${coreGradId})`} />
         <circle cx={spotlight.cx} cy={spotlight.cy} r={spotlight.pinRadius * 1.8} fill={beamStart} fillOpacity="0.32" />
         <circle cx={spotlight.cx} cy={spotlight.cy} r={spotlight.pinRadius} fill={beamCore} stroke={highlightStroke} strokeWidth={Math.max(1, strokeWidth * 0.7)} />
        </g>
       )}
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
