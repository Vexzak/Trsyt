import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes
} from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

// 16px text stops iOS zooming into a focused field.
const base =
  'min-h-12 w-full rounded-field border border-sand bg-paper px-4 py-3 text-base text-ink placeholder:text-muted/75 transition focus:border-wine focus:outline-none focus:ring-2 focus:ring-wine/20 disabled:opacity-60';

export function FieldLabel({
  label,
  htmlFor,
  hint,
  required
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  required?: boolean;
}) {
  return (
    <div className="mb-1.5 flex items-baseline justify-between gap-2">
      <label htmlFor={htmlFor} className="text-sm font-medium text-charcoal-light">
        {label}
        {required && (
          <span className="text-wine" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {hint && <span className="text-[13px] text-muted">{hint}</span>}
    </div>
  );
}

function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <p id={id} role="alert" className="mt-1 text-[13px] text-brick">
      {error}
    </p>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, label, error, hint, id, ...props },
  ref
) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <div className="w-full min-w-0">
      {label && <FieldLabel label={label} htmlFor={inputId} hint={hint} required={props.required} />}
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-error` : undefined}
        className={cn(base, error && 'border-brick', className)}
        {...props}
      />
      <FieldError id={`${inputId}-error`} error={error} />
    </div>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, label, error, hint, id, ...props },
  ref
) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <div className="w-full min-w-0">
      {label && <FieldLabel label={label} htmlFor={inputId} hint={hint} required={props.required} />}
      <textarea
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${inputId}-error` : undefined}
        className={cn(base, 'min-h-[96px] resize-y', error && 'border-brick', className)}
        {...props}
      />
      <FieldError id={`${inputId}-error`} error={error} />
    </div>
  );
});

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, label, error, hint, id, children, ...props },
  ref
) {
  const autoId = useId();
  const inputId = id || autoId;
  return (
    <div className="w-full min-w-0">
      {label && <FieldLabel label={label} htmlFor={inputId} hint={hint} required={props.required} />}
      <div className="relative">
        <select
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${inputId}-error` : undefined}
          className={cn(base, 'appearance-none pr-11', error && 'border-brick', className)}
          {...props}
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      </div>
      <FieldError id={`${inputId}-error`} error={error} />
    </div>
  );
});
