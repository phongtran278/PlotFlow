export default function AssetChip({ label, asset, onClick, expanded, emptyLabel = "Choose" }) {
  return (
    <button
      type="button"
      className="design-asset-chip"
      data-asset-picker-trigger
      aria-haspopup="dialog"
      aria-expanded={expanded}
      onClick={onClick}
    >
      <span>{label}</span>
      <div>
        {asset ? <img src={asset.thumbnailSrc || asset.src} alt="" /> : <i>＋</i>}
        <strong>{asset?.name || emptyLabel}</strong>
      </div>
      <b aria-hidden="true">›</b>
    </button>
  );
}
