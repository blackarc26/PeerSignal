import { useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useData } from '../context/DataContext';
import InsightsView from './InsightsView';
import MetricsView from './MetricsView';
import { Loader as Loader2, Lightbulb, BarChart3 } from 'lucide-react';
import ReportButton from './ReportButton';

type Tab = 'insights' | 'metrics';

export default function Dashboard() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { loading, tweets } = useData();
  const [tab, setTab] = useState<Tab>('insights');

  if (loading) {
    return (
      <div className={`flex items-center justify-center min-h-[70vh] ${isDark ? 'bg-[#0B0F19]' : 'bg-[#F9FAFB]'}`}>
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-neon-cyan animate-spin" />
          <p className={`text-sm ${isDark ? 'text-[#6B7280]' : 'text-[#9CA3AF]'}`}>Loading insights…</p>
        </div>
      </div>
    );
  }

  const tabBtn = (active: boolean) =>
    `inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition ${
      active
        ? isDark ? 'bg-[#22314E] text-white' : 'bg-[#EEF2FF] text-[#111827]'
        : isDark ? 'text-[#9CA3AF] hover:text-white' : 'text-[#6B7280] hover:text-[#111827]'
    }`;

  return (
    <div className={isDark ? 'bg-[#0B0F19]' : 'bg-[#F9FAFB]'}>
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 pt-5 flex items-center justify-between gap-3">
        <div className={`inline-flex gap-1 rounded-2xl p-1 ${isDark ? 'bg-[#151D30] border border-[#22314E]' : 'bg-white border border-[#E5E7EB]'}`}>
          <button className={tabBtn(tab === 'insights')} onClick={() => setTab('insights')}>
            <Lightbulb className="h-4 w-4" /> Insights
          </button>
          <button className={tabBtn(tab === 'metrics')} onClick={() => setTab('metrics')}>
            <BarChart3 className="h-4 w-4" /> Metrics
          </button>
        </div>
        {tweets.length > 0 && <ReportButton />}
      </div>
      {tab === 'insights' ? <InsightsView /> : <MetricsView />}
    </div>
  );
}
