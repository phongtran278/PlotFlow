import {PFButton} from '../design-system/PlotFlowControls.jsx';
import {workspaceDesignEnabled} from '../design-system/workspaceDesign.js';
import {t} from '../i18n/language.js';
export function SaveDesignButton({dirty,...props}){
 const Button=workspaceDesignEnabled?PFButton:'button';
 return <Button {...(workspaceDesignEnabled?{variant:dirty?'primary':'secondary'}:{})}
  type="button" className="pf-design-save-primary" aria-keyshortcuts="Control+S Meta+S"
  title={t("Save design (Ctrl/Cmd+S)")} {...props}/>;
}
