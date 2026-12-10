import { useId } from 'react';
import { ChevronDown } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { INACTIVITY_DAYS, stageLabel } from '../../lib/labels';
import type { ThesisView } from '../../lib/monitoringApi';

export interface ThesisPickerProps {
  theses: ThesisView[];
  value: ThesisView;
  onChange: (id: string) => void;
  /** Tautan menunjuk skripsi yang tidak ada di daftar bimbingan (`useSupervisedThesis().missingRequested`). */
  missingRequested?: boolean;
}

/** Pemilih mahasiswa bimbingan beserta ringkasan skripsi terpilih. */
export function ThesisPicker({ theses, value, onChange, missingRequested = false }: ThesisPickerProps) {
  const id = useId();
  return (
    <section
      aria-label="Mahasiswa bimbingan terpilih"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <label htmlFor={id} className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Mahasiswa bimbingan
      </label>
      <div className="relative mt-1.5">
        <select
          id={id}
          value={value.id}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-full cursor-pointer appearance-none truncate rounded-xl border border-slate-200 bg-white pl-3.5 pr-10 text-sm font-semibold text-slate-900 transition-[border-color,box-shadow] duration-150 hover:border-slate-300 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15"
        >
          {theses.map((item) => (
            <option key={item.id} value={item.id}>
              {item.studentName}
            </option>
          ))}
        </select>
        <ChevronDown
          size={18}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
      </div>
      <p className="mt-3 text-sm leading-relaxed text-slate-700">{value.title}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <StatusBadge tone="info" label={stageLabel(value.currentStage)} />
        {value.status === 'COMPLETED' && <StatusBadge tone="success" label="Selesai" />}
        {value.status === 'CANCELLED' && <StatusBadge tone="danger" label="Dihentikan" />}
        {value.isInactive && value.status === 'ACTIVE' && <StatusBadge tone="warning" label={`Tanpa aktivitas > ${INACTIVITY_DAYS} hari`} />}
      </div>
      {missingRequested && (
        <Alert tone="warning" className="mt-3">
          Skripsi pada tautan tidak ada di daftar bimbingan Anda. Yang ditampilkan adalah {value.studentName}; pilih mahasiswa lain bila perlu.
        </Alert>
      )}
    </section>
  );
}
