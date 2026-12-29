// Label + input + error message. Works for <input>, <select> via the `as` prop.
export default function FormField({ label, error, hint, as: Tag = 'input', id, className = '', children, ...props }) {
  const fieldId = id || props.name;
  return (
    <div className={className}>
      <label htmlFor={fieldId} className="mb-1.5 block text-sm font-medium text-text">
        {label}
      </label>
      <Tag
        id={fieldId}
        aria-invalid={error ? 'true' : undefined}
        className={`w-full rounded-lg border bg-surface px-3 py-2 text-sm text-text placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-brand ${
          error ? 'border-danger' : 'border-border'
        }`}
        {...props}
      >
        {children}
      </Tag>
      {error ? <p className="mt-1 text-xs text-danger">{error}</p> : hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );
}
