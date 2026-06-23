import { useTheme } from '../context/ThemeContext';
import { LayoutDashboard, Sparkles, Settings as SettingsIcon, History as HistoryIcon, ChevronLeft } from 'lucide-react';
import { Brand } from './Logo';

export type View = 'dashboard' | 'settings' | 'history';

export default function Sidebar({
  view,
  onView,
  onNewResearch,
  onCollapse,
}: {
  view: View;
  onView: (v: View) => void;
  onNewResearch: () => void;
  onCollapse: () => void;
}) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const navBtn = (active: boolean) =>
    `flex items-center gap-3 w-full rounded-xl px-3 py-2.5 text-sm font-medium transition ${
      active
        ? isDark
          ? 'bg-[#22314E] text-white'
          : 'bg-[#EEF2FF] text-[#111827]'
        : isDark
        ? 'text-[#9CA3AF] hover:bg-[#1B2438] hover:text-white'
        : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]'
    }`;

  return (
    <aside
      className={`flex w-60 shrink-0 flex-col gap-2 border-r p-4 ${
        isDark ? 'bg-[#0E1424] border-[#22314E]' : 'bg-white border-[#E5E7EB]'
      }`}
    >
      {/* Brand + collapse */}
      <div className="mb-5 flex items-start justify-between gap-2 px-1">
        <Brand size={38} tagline />
        <button
          onClick={onCollapse}
          aria-label="Collapse menu"
          className={`shrink-0 rounded-lg p-1.5 transition ${isDark ? 'text-[#6B7280] hover:bg-[#1B2438] hover:text-white' : 'text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#111827]'}`}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
      </div>

      <button onClick={() => onView('dashboard')} className={navBtn(view === 'dashboard')}>
        <LayoutDashboard className="h-4 w-4" /> Dashboard
      </button>

      <button
        onClick={onNewResearch}
        className="flex items-center gap-3 w-full rounded-xl px-3 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-neon-cyan to-neon-magenta transition hover:opacity-90"
      >
        <Sparkles className="h-4 w-4" /> New Research
      </button>

      <button onClick={() => onView('history')} className={navBtn(view === 'history')}>
        <HistoryIcon className="h-4 w-4" /> History
      </button>

      <button onClick={() => onView('settings')} className={navBtn(view === 'settings')}>
        <SettingsIcon className="h-4 w-4" /> Settings
      </button>

      <div className={`mt-auto px-1 text-xs ${isDark ? 'text-[#4B5563]' : 'text-[#9CA3AF]'}`}>
        Scraper + GPT pipeline
      </div>
    </aside>
  );
}
