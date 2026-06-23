import { useEffect, useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useSettings } from '../context/SettingsContext';
import { useData } from '../context/DataContext';
import { RefreshCw } from 'lucide-react';

interface Meta {
  topic?: string;
  goal?: string;
  totalCollected?: number;
  totalAnalyzed?: number;
  analyzedAt?: string;
}

export default function Settings() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const s = useSettings();
  const { tweets, refetch } = useData();
  const [meta, setMeta] = useState<Meta>({});

  useEffect(() => {
    fetch('/api/meta').then(r => r.json()).then(setMeta).catch(() => {});
  }, []);

  const card = `rounded-2xl border p-6 ${isDark ? 'bg-[#151D30] border-[#22314E]' : 'bg-white border-[#E5E7EB]'}`;
  const label = `block text-sm font-medium mb-1.5 ${isDark ? 'text-[#E5E7EB]' : 'text-[#374151]'}`;
  const hint = `text-xs ${isDark ? 'text-[#6B7280]' : 'text-[#9CA3AF]'}`;
  const control = `rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-neon-cyan/50 ${
    isDark ? 'bg-[#0B0F19] border border-[#22314E] text-white' : 'bg-[#F9FAFB] border border-[#E5E7EB] text-[#111827]'}`;

  return (
    <div className={`min-h-screen ${isDark ? 'bg-[#0B0F19]' : 'bg-[#F9FAFB]'}`}>
      <div className="mx-auto max-w-3xl px-6 py-8">
        <h1 className={`text-2xl font-bold tracking-tight mb-1 ${isDark ? 'text-white' : 'text-[#111827]'}`}>Settings</h1>
        <p className={`mb-6 text-sm ${hint}`}>Defaults applied to every new research run.</p>

        {/* Research defaults */}
        <div className={card + ' mb-5'}>
          <h2 className={`text-sm font-semibold uppercase tracking-wider mb-4 ${hint}`}>Scraping</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className={label}>Tweets per query (default)</label>
              <input type="number" min={1} max={1000} value={s.perQuery}
                onChange={e => s.update({ perQuery: Math.max(1, Math.min(1000, Number(e.target.value) || 30)) })}
                className={control + ' w-full'} />
              <p className={hint + ' mt-1'}>Default tweets per query. You can override it per run in the New Research dialog.</p>
            </div>

            <div>
              <label className={label}>Language filter</label>
              <select value={s.lang} onChange={e => s.update({ lang: e.target.value })} className={control + ' w-full'}>
                <option value="en">English (en)</option>
                <option value="es">Spanish (es)</option>
                <option value="fr">French (fr)</option>
                <option value="pt">Portuguese (pt)</option>
                <option value="">Any language</option>
              </select>
              <p className={hint + ' mt-1'}>Restrict scraped tweets to a language.</p>
            </div>

            <div>
              <label className={label}>Delay between queries (sec)</label>
              <input type="number" min={0} max={120} value={s.delayBetween}
                onChange={e => s.update({ delayBetween: Math.max(0, Math.min(120, Number(e.target.value) || 0)) })}
                className={control + ' w-full'} />
              <p className={hint + ' mt-1'}>Higher = safer against X rate-limits. 20s recommended.</p>
            </div>

            <div>
              <label className={label}>Search tab</label>
              <select value={s.searchTab} onChange={e => s.update({ searchTab: e.target.value as 'LATEST' | 'TOP' })} className={control + ' w-full'}>
                <option value="LATEST">Latest</option>
                <option value="TOP">Top</option>
              </select>
              <p className={hint + ' mt-1'}>“Latest” = recent tweets; “Top” = most engaged.</p>
            </div>

            <div>
              <label className={label}>Location (optional)</label>
              <input value={s.location} onChange={e => s.update({ location: e.target.value })} placeholder="e.g. London, India, New York"
                className={control + ' w-full'} />
              <p className={hint + ' mt-1'}>Restrict the search to an area via <code>near:</code>. Leave blank for worldwide.</p>
            </div>

            <div>
              <label className={label}>Location radius (miles)</label>
              <input type="number" min={1} max={500} value={s.within} disabled={!s.location}
                onChange={e => s.update({ within: Math.max(1, Math.min(500, Number(e.target.value) || 30)) })}
                className={control + ' w-full disabled:opacity-50'} />
              <p className={hint + ' mt-1'}>Radius around the location. Only used when a location is set.</p>
            </div>
          </div>

          <div className="mt-5 flex items-start gap-3">
            <input id="expand" type="checkbox" checked={s.expand}
              onChange={e => s.update({ expand: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[#00E5FF]" />
            <label htmlFor="expand" className="cursor-pointer">
              <span className={`text-sm font-medium ${isDark ? 'text-[#E5E7EB]' : 'text-[#374151]'}`}>Snowball expansion</span>
              <p className={hint}>After the first pass, run extra searches built from the phrases &amp; hashtags real tweets used — finds more relevant content.</p>
            </label>
          </div>

        </div>

        {/* Current dataset */}
        <div className={card}>
          <div className="flex items-center justify-between mb-4">
            <h2 className={`text-sm font-semibold uppercase tracking-wider ${hint}`}>Current dataset</h2>
            <button onClick={() => refetch()} className={`inline-flex items-center gap-1.5 text-xs ${isDark ? 'text-neon-cyan' : 'text-cyan-600'} hover:opacity-80`}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>
          {meta.topic ? (
            <div className="space-y-2 text-sm">
              <div><span className={hint}>Topic: </span><span className={isDark ? 'text-white' : 'text-[#111827]'}>{meta.topic}</span></div>
              {meta.goal && <div><span className={hint}>Goal: </span><span className={isDark ? 'text-[#E5E7EB]' : 'text-[#374151]'}>{meta.goal}</span></div>}
              <div className="flex gap-6 pt-1">
                <span className={hint}>Loaded: <span className={isDark ? 'text-white' : 'text-[#111827]'}>{tweets.length}</span> tweets</span>
                <span className={hint}>Collected: <span className={isDark ? 'text-white' : 'text-[#111827]'}>{meta.totalCollected ?? '—'}</span></span>
                <span className={hint}>Analyzed: <span className={isDark ? 'text-white' : 'text-[#111827]'}>{meta.totalAnalyzed ?? '—'}</span></span>
              </div>
            </div>
          ) : (
            <p className={hint}>No research run yet — click “New Research” to start one.</p>
          )}
        </div>
      </div>
    </div>
  );
}
