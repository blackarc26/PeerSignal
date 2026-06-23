import { useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { FileDown, ChevronDown } from 'lucide-react';

const TYPES = [
  { key: 'facts', label: 'Facts & Figures', desc: 'Data-dense, raw numbers, charts — longer' },
  { key: 'full', label: 'Full Report', desc: 'Balanced narrative + evidence (~3 pages)' },
  { key: 'exec', label: 'Executive Summary', desc: 'Decision-oriented (~2 pages)' },
  { key: 'brief', label: 'Quick Brief', desc: 'Headline answer only (~1 page)' },
];

export default function ReportButton({ variant = 'solid' }: { variant?: 'solid' | 'outline' }) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [open, setOpen] = useState(false);

  const base = `inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
    isDark ? 'bg-[#151D30] border border-[#22314E] text-[#E5E7EB] hover:text-white'
           : 'bg-white border border-[#E5E7EB] text-[#374151] hover:text-[#111827]'}`;

  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className={variant === 'outline' ? base : base}>
        <FileDown className="h-4 w-4" /> Download report <ChevronDown className="h-3.5 w-3.5 opacity-60" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className={`absolute right-0 z-30 mt-2 w-72 rounded-xl border p-1 shadow-xl ${isDark ? 'bg-[#151D30] border-[#22314E]' : 'bg-white border-[#E5E7EB]'}`}>
            <div className={`px-3 py-1.5 text-[11px] uppercase tracking-wide ${isDark ? 'text-[#6B7280]' : 'text-[#9CA3AF]'}`}>Choose a format</div>
            {TYPES.map((t) => (
              <a key={t.key} href={`/api/research/report?type=${t.key}`} onClick={() => setOpen(false)}
                className={`block rounded-lg px-3 py-2 transition ${isDark ? 'hover:bg-[#0B0F19]' : 'hover:bg-[#F3F4F6]'}`}>
                <div className={`text-sm font-medium ${isDark ? 'text-white' : 'text-[#111827]'}`}>{t.label}</div>
                <div className={`text-xs ${isDark ? 'text-[#6B7280]' : 'text-[#9CA3AF]'}`}>{t.desc}</div>
              </a>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
