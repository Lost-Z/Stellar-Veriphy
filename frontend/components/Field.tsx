import type { FieldError } from "@stellarveriphy/shared";

interface FieldProps {
  id: string;
  label: string;
  help?: string;
  error?: FieldError;
  children: React.ReactNode;
}

// Label + input + help text + validation message, wired up for screen readers.
// Inputs should set aria-describedby={`${id}-desc`} and aria-invalid={!!error}.
// Error wording comes from the shared validation message catalog (see
// frontend/lib/validationMessages.ts) so feature forms stay consistent and
// localizable. Layout uses logical properties (text-start, ms/me) so the
// component mirrors correctly in right-to-left locales.
export function Field({ id, label, help, error, children }: FieldProps) {
  const descriptionId = `${id}-desc`;
  const errorId = `${id}-error`;

  return (
    <div className={`field${error ? " field-invalid" : ""}`}>
      <label htmlFor={id} className="text-start">
        {label}
      </label>
      {children}
      <div id={descriptionId} className="text-start">
        {help && <p className="muted">{help}</p>}
        {error && (
          <p id={errorId} className="error-text" role="alert" aria-live="polite">
            {error.message}
            {error.hint && <span className="hint"> {error.hint}</span>}
          </p>
        )}
      </div>
    </div>
  );
}