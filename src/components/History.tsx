import { useEffect, useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useData } from '../context/DataContext';
import { History as HistoryIcon, Loader as Loader2 } from 'lucide-react';

interface Session {
  id: string;
  topic: string;
  goal: string;
  date: string;
  totalRelevant: number;
  totalComments: number;
}

export default function History({ onOpened }: { onOpened: () => void }) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { refetch } = useData();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [opening, setOpening] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/sessions').then((r) => r.json()).then((s) => setSessions(Array.isArray(s) ? s : [])).catch(() => {}).finally(() => setLoading(false));
  }, []);

  async function open(id: string) {
    setOpening(id);
    try {
      await fetch('/api/sessions/load', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) });
      await refetch();
      onOpened();
    } finally {
      setOpening(null);
    }
  }

  const sub = isDark ? 'text-[#6B7280]' : 'text-[#9CA3AF]';
  const txt = isDark ? 'text-white' : 'text-[#111827]';
  const card = `rounded-2xl border p-5 ${isDark ? 'bg-[#151D30] border-[#22314E]' : 'bg-white border-[#E5E7EB]'}`;

  return (
    <div className={`min-h-screen ${isDark ? 'bg-[#0B0F19]' : 'bg-[#F9FAFB]'}`}>
      <div className="mx-auto max-w-3xl px-6 py-8">
        <h1 className={`text-2xl font-bold tracking-tight mb-1 ${txt}`}>Research history</h1>
        <p className={`mb-6 text-sm ${sub}`}>Your last 10 research sessions. Open one to revisit its insights &amp; report.</p>

        {loading ? (
          <div className={`flex items-center gap-2 text-sm ${sub}`}><Loader2 className="h-4 w-4 animate-spin text-neon-cyan" /> Loading…</div>
        ) : sessions.length === 0 ? (
          <div className={card + ' text-center'}>
            <HistoryIcon className={`mx-auto mb-3 h-8 w-8 ${sub}`} />
            <p className={`text-sm ${sub}`}>No saved sessions yet. Run a study from <strong>New Research</strong> and it’ll appear here.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sessions.map((s) => (
              <div key={s.id} className={card + ' flex items-center justify-between gap-4'}>
                <div className="min-w-0">
                  <div className={`font-semibold truncate ${txt}`}>{s.topic}</div>
                  {s.goal && <div className={`text-sm truncate ${sub}`}>{s.goal}</div>}
                  <div className={`mt-1 text-xs ${sub}`}>
                    {new Date(s.date).toLocaleString()} · {s.totalRelevant} tweets{s.totalComments ? ` · ${s.totalComments} replies` : ''}
                  </div>
                </div>
                <button onClick={() => open(s.id)} disabled={opening === s.id}
                  className="shrink-0 rounded-xl bg-gradient-to-r from-neon-cyan to-neon-magenta px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-60">
                  {opening === s.id ? 'Opening…' : 'Open'}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
