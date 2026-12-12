import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '../../lib/utils';

interface FieldShellProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}

function FieldShell({ id, label, error, hint, required, children, className }: FieldShellProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-slate-700">
          {label}
          {required && (
            <span className="text-rose-500" aria-hidden="true">
              {' '}
              *
            </span>
          )}
        </label>
        {hint && (
          <span id={`${id}-hint`} className="text-right text-xs font-normal text-slate-500">
            {hint}
          </span>
        )}
      </div>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-rose-600">
          {error}
        </p>
      )}
    </div>
  );
}

/** Menghubungkan hint dan pesan error ke kontrol (`aria-describedby`). */
function describedBy(id: string, hint?: string, error?: string): string | undefined {
  const ids = [hint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean);
  return ids.length > 0 ? ids.join(' ') : undefined;
}

const BASE_CONTROL_CLASS =
  'w-full min-h-11 rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none placeholder:text-slate-400 transition-[border-color,box-shadow] duration-150 focus:ring-4 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500';

function controlClass(hasError: boolean, className?: string) {
  return cn(
    BASE_CONTROL_CLASS,
    hasError
      ? 'border-rose-300 focus:border-rose-400 focus:ring-rose-100'
      : 'border-slate-200 hover:border-slate-300 focus:border-primary focus:ring-primary/15',
    className,
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
}

export function Input({ id, label, error, hint, required, className, ...props }: InputProps) {
  const fallbackId = useId();
  const inputId = id ?? fallbackId;

  return (
    <FieldShell id={inputId} label={label} error={error} hint={hint} required={required}>
      <input
        id={inputId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(inputId, hint, error)}
        className={controlClass(Boolean(error), className)}
        {...props}
      />
    </FieldShell>
  );
}

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
  hint?: string;
}

export function Textarea({ id, label, error, hint, required, className, rows = 4, ...props }: TextareaProps) {
  const fallbackId = useId();
  const textareaId = id ?? fallbackId;

  return (
    <FieldShell id={textareaId} label={label} error={error} hint={hint} required={required}>
      <textarea
        id={textareaId}
        rows={rows}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(textareaId, hint, error)}
        className={controlClass(Boolean(error), cn('resize-none', className))}
        {...props}
      />
    </FieldShell>
  );
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label: string;
  error?: string;
  hint?: string;
}

export function Select({ id, label, error, hint, required, className, children, ...props }: SelectProps) {
  const fallbackId = useId();
  const selectId = id ?? fallbackId;

  return (
    <FieldShell id={selectId} label={label} error={error} hint={hint} required={required}>
      <select
        id={selectId}
        required={required}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(selectId, hint, error)}
        className={controlClass(Boolean(error), cn('cursor-pointer', className))}
        {...props}
      >
        {children}
      </select>
    </FieldShell>
  );
}
