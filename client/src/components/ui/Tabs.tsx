import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { EASE_EMPHASIZED } from '../../lib/motion';
import { cn } from '../../lib/utils';

export interface TabItem {
  id: string;
  label: string;
  /** Angka kecil di samping label (mis. jumlah yang perlu ditanggapi). */
  count?: number;
  /** Tandai angka sebagai perlu perhatian. */
  attention?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  value: string;
  onChange: (id: string) => void;
  label: string;
  children?: ReactNode;
  className?: string;
}

/** Tab dengan navigasi panah kiri/kanan, Home, dan End (pola WAI-ARIA). */
export function Tabs({ items, value, onChange, label, children, className }: TabsProps) {
  const baseId = useId();
  const reduceMotion = useReducedMotion();
  const listRef = useRef<HTMLDivElement>(null);
  // Tab yang tidak muat di layar sempit: tepi yang terpotong diberi gradasi agar terlihat bisa digeser.
  const [edges, setEdges] = useState({ start: false, end: false });

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const update = () =>
      setEdges({
        start: list.scrollLeft > 2,
        end: list.scrollLeft + list.clientWidth < list.scrollWidth - 2,
      });
    update();
    list.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(list);
    return () => {
      list.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, [items.length]);

  // Tab terpilih selalu terlihat, termasuk saat dibuka lewat `?tab=`.
  useEffect(() => {
    // Hanya menggeser daftar tab secara horizontal; halaman tidak ikut bergulir.
    const list = listRef.current;
    const tab = list?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(value)}"]`);
    if (!list || !tab) return;
    const left = tab.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft) list.scrollLeft = left - 8;
    else if (left + tab.offsetWidth > list.scrollLeft + list.clientWidth) {
      list.scrollLeft = left + tab.offsetWidth - list.clientWidth + 8;
    }
  }, [value]);

  // Tombol geser untuk sentuhan/mouse; pengguna keyboard memakai panah kiri/kanan.
  const scrollTabs = (direction: 1 | -1) => {
    const list = listRef.current;
    if (!list) return;
    list.scrollBy({ left: direction * list.clientWidth * 0.6, behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  const focusTab = (index: number) => {
    const next = items[(index + items.length) % items.length];
    onChange(next.id);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-tab="${next.id}"]`)?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowRight') focusTab(index + 1);
    else if (event.key === 'ArrowLeft') focusTab(index - 1);
    else if (event.key === 'Home') focusTab(0);
    else if (event.key === 'End') focusTab(items.length - 1);
    else return;
    event.preventDefault();
  };

  return (
    <div className={className}>
      <div className="relative">
        <div
          ref={listRef}
          role="tablist"
          aria-label={label}
          className={cn(
            '-mx-1 flex gap-0.5 overflow-x-auto border-b border-slate-200 px-1 pb-px [scrollbar-width:none] sm:gap-1',
            edges.start && edges.end
              ? '[mask-image:linear-gradient(to_right,transparent,black_2rem,black_calc(100%-2.5rem),transparent)]'
              : edges.end
                ? '[mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)]'
                : edges.start
                  ? '[mask-image:linear-gradient(to_right,transparent,black_2rem)]'
                  : undefined,
          )}
        >
          {items.map((item, index) => {
            const selected = item.id === value;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                data-tab={item.id}
                id={`${baseId}-tab-${item.id}`}
                aria-selected={selected}
                aria-controls={`${baseId}-panel`}
                tabIndex={selected ? 0 : -1}
                onClick={() => onChange(item.id)}
                onKeyDown={(event) => onKeyDown(event, index)}
                className={cn(
                  'relative inline-flex h-11 shrink-0 items-center gap-1.5 rounded-t-xl px-2.5 sm:gap-2 sm:px-4 text-sm font-semibold whitespace-nowrap',
                  'transition-colors duration-150 focus:outline-none focus-visible:bg-slate-100',
                  selected ? 'text-primary' : 'text-slate-500 hover:text-slate-900',
                )}
              >
                {item.label}
                {item.count !== undefined && (
                  <span
                    className={cn(
                      'min-w-5 rounded-full px-1.5 py-0.5 text-center text-xs font-bold leading-none',
                      item.attention && item.count > 0
                        ? 'bg-amber-100 text-amber-800'
                        : selected
                          ? 'bg-primary/10 text-primary'
                          : 'bg-slate-100 text-slate-600',
                    )}
                  >
                    {item.count}
                  </span>
                )}
                {selected && (
                  <motion.span
                    layoutId={reduceMotion ? undefined : `${baseId}-indicator`}
                    transition={{ type: 'tween', duration: 0.25, ease: EASE_EMPHASIZED }}
                    className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
        {edges.start && (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => scrollTabs(-1)}
            className="absolute left-0 top-0 inline-flex h-11 w-8 items-center justify-start bg-gradient-to-r from-white from-60% to-transparent text-slate-400 hover:text-slate-700"
          >
            <ChevronLeft size={18} />
          </button>
        )}
        {edges.end && (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            onClick={() => scrollTabs(1)}
            className="absolute right-0 top-0 inline-flex h-11 w-8 items-center justify-end bg-gradient-to-l from-white from-60% to-transparent text-slate-400 hover:text-slate-700"
          >
            <ChevronRight size={18} />
          </button>
        )}
      </div>
      {children !== undefined && (
        <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${value}`} className="pt-4 sm:pt-5 outline-none">
          {children}
        </div>
      )}
    </div>
  );
}
