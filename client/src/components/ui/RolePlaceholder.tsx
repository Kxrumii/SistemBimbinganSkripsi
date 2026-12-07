import { Hammer, CheckCircle2 } from 'lucide-react';

interface RolePlaceholderProps {
  issue: string;
  items: string[];
}

export function RolePlaceholder({ issue, items }: RolePlaceholderProps) {
  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-8 lg:p-12 shadow-sm flex flex-col items-center justify-center text-center min-h-[400px]">
      <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-6">
        <Hammer size={32} className="text-primary" />
      </div>
      
      <h3 className="text-xl font-bold text-slate-900 mb-2">
        Fitur Sedang Dikembangkan
      </h3>
      <p className="text-slate-500 mb-8 max-w-md">
        Halaman ini akan diimplementasikan oleh tim pada Issue <strong className="text-primary">{issue}</strong>. 
        Kerangka UI, rute, dan hak akses sudah disiapkan.
      </p>

      <div className="w-full max-w-md bg-slate-50 rounded-2xl p-4 sm:p-6 border border-slate-100 text-left">
        <h4 className="text-sm font-bold text-slate-700 mb-4 uppercase tracking-wider">Rencana Fitur:</h4>
        <ul className="space-y-3">
          {items.map((item, index) => (
            <li key={index} className="flex items-start gap-3 text-sm text-slate-600">
              <CheckCircle2 size={18} className="text-emerald-500 shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}