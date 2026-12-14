import { t as uiText } from "../i18n/language.js";
import "./BrandWordmark.css";

export default function BrandWordmark({ onClick, className = "" }) {
  return (
    <button
      type="button"
      className={`pf-brand-wordmark ${className}`.trim()}
      onClick={onClick}
      aria-label={uiText("Back to PlotFlow home")}
    >
      PlotFlow
    </button>
  );
}
