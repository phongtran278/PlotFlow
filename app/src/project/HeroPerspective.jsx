import React, {useState} from 'react';
import {normalizedPolygonsToSvgStrings} from './hero-view-mapping.mjs';

// Canonical 3D perspective highlight renderer.
// Renders the unmodified original perspective image plus normalized SVG red polygon(s)
// aligned to the image coordinate system so preview, zoom, and multi-scale PNG export stay identical.
export default function HeroPerspective({
 asset,
 polygons = [],
 geometryKind = null,
 unitCode = '',
 slotLabel = 'Phối cảnh'
}) {
 const [failed, setFailed] = useState('');
 const loaded = Boolean(asset?.url) && failed !== asset.url;
 const hasDimensions = Number.isFinite(asset?.width) && asset.width > 0 && Number.isFinite(asset?.height) && asset.height > 0;
 const svgPolygons = loaded && hasDimensions ? normalizedPolygonsToSvgStrings(polygons, asset.width, asset.height) : [];
 const strokeWidth = hasDimensions ? Math.max(2, Math.round(Math.min(asset.width, asset.height) * 0.0035)) : 3;
 const rootStyle = typeof document !== 'undefined' && typeof getComputedStyle === 'function' ? getComputedStyle(document.documentElement) : null;
 const highlightFill = rootStyle?.getPropertyValue('--pf-hero-highlight-fill').trim() || 'rgba(224, 0, 0, 0.34)';
 const highlightStroke = rootStyle?.getPropertyValue('--pf-hero-highlight-stroke').trim() || 'rgb(224, 0, 0)';

 return (
  <div className={'isp-asset pf-hero-perspective' + (loaded ? ' loaded' : '')} data-hero-view={asset?.key || ''} data-hero-highlight-count={svgPolygons.length}>
   {loaded ? (
    <>
     <img
      src={asset.url}
      alt={asset.label ? `${slotLabel} · ${asset.label}` : slotLabel}
      onError={() => setFailed(asset.url)}
     />
     {svgPolygons.length > 0 && (
      <svg
       xmlns="http://www.w3.org/2000/svg"
       className="pf-hero-highlight-overlay"
       viewBox={`0 0 ${asset.width} ${asset.height}`}
       preserveAspectRatio="xMidYMid meet"
       aria-label={unitCode ? `Vị trí căn ${unitCode} trên phối cảnh` : 'Vị trí căn hộ trên phối cảnh'}
       data-unit-code={unitCode || ''}
       data-geometry-kind={geometryKind || 'standard'}
      >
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
