import { useId, type InputHTMLAttributes, type ReactNode } from 'react';

export type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  error?: string;
  hint?: string;
  rightElement?: ReactNode;
};

export function Input({ label, error, hint, rightElement, id, className, ...rest }: InputProps) {
  const generatedId = useId();
  const inputId = id ?? `ds-input-${generatedId}`;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  const inputClasses = [
    'w-full rounded-lg border bg-white px-3 py-2.5 text-[#1F2937] shadow-sm transition-colors placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-teal-100',
    rightElement ? 'pr-10' : '',
    error ? 'border-red-400' : 'border-slate-200',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-sm font-semibold text-slate-700" htmlFor={inputId}>
        {label}
      </label>
      <div className="relative">
        <input
          id={inputId}
          className={inputClasses}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          {...rest}
        />
        {rightElement && (
          <div className="absolute inset-y-0 right-0 flex items-center pr-2.5">
            {rightElement}
          </div>
        )}
      </div>
      {hint && (
        <p className="text-xs text-slate-500" id={hintId}>
          {hint}
        </p>
      )}
      {error && (
        <p className="text-sm font-medium text-red-600" id={errorId} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
