import { useLayoutEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';

// Kelas ditulis lengkap agar terdeteksi Tailwind saat build.
const CLAMP_CLASS = { 2: 'line-clamp-2', 3: 'line-clamp-3', 4: 'line-clamp-4' } as const;

/**
 * Teks panjang (catatan admin, abstrak) dipotong beberapa baris dan dapat
 * dibuka penuh. Tombol hanya muncul bila teks memang terpotong.
 */
export function ClampedNote({
  note,
  lines,
  className,
  empty = '—',
}: {
  note: string | null | undefined;
  lines: keyof typeof CLAMP_CLASS;
  className?: string;
  empty?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const element = textRef.current;
    if (!element || expanded) return;
    const measure = () => setOverflowing(element.scrollHeight > element.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [note, expanded]);

  if (!note) return <span className="text-slate-500">{empty}</span>;

  return (
    <div>
      <p ref={textRef} className={cn('whitespace-pre-line wrap-break-word', className, !expanded && CLAMP_CLASS[lines])}>
        {note}
      </p>
      {(overflowing || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          className="mt-1 inline-flex min-h-10 items-center text-xs font-semibold text-primary hover:underline"
        >
          {expanded ? 'Sembunyikan' : 'Selengkapnya'}
        </button>
      )}
    </div>
  );
}
