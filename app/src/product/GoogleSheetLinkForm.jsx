// Shared form; source lookup, persistence and project-specific mapping stay in adapters.
export default function GoogleSheetLinkForm({
  id, inputRef, value, onChange, onSubmit, inputDisabled, submitDisabled,
  label, placeholder, submitLabel, children,
}) {
  return <form className="sheet-connect-form" onSubmit={onSubmit}>
    <label htmlFor={id}>{label}</label>
    <div className="sheet-connect-row">
      <input id={id} ref={inputRef} type="url" value={value}
        onChange={event => onChange(event.target.value)} placeholder={placeholder}
        disabled={inputDisabled} required />
      <button type="submit" disabled={submitDisabled}>{submitLabel}</button>
    </div>
    {children}
  </form>;
}

