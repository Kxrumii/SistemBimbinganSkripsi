import { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface FilterOption {
  value: string;
  label: string;
}

export interface FilterSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
  /** Label untuk pembaca layar. */
  label: string;
  className?: string;
}

/** Dropdown filter; nilai `'all'` berarti tanpa filter. */
export function FilterSelect({ value, onChange, options, label, className }: FilterSelectProps) {
  const id = useId();
  return (
    <div className={cn('relative w-full md:w-auto md:min-w-44', className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          'h-10 w-full cursor-pointer appearance-none truncate rounded-xl border bg-white pl-3.5 pr-9 text-sm transition-[border-color,box-shadow] duration-150 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15',
          value !== 'all' ? 'border-primary/40 font-semibold text-primary' : 'border-slate-200 text-slate-700',
        )}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
    </div>
  );
}
