import { useMemo, useState } from 'react';
import { BarChart, Bar, Cell, XAxis, YAxis, ResponsiveContainer, Tooltip } from 'recharts';
import { useTheme } from '../context/ThemeContext';
import { useData } from '../context/DataContext';
import type { FullTweet } from '../lib/types';
import {
  EMPTY_FILTERS, applyFilters, emotionDist, sentimentDist, kpis,
  opportunitiesByTheme, emColor, SENTIMENT_COLORS, cap, type Filters,
} from '../lib/insights';
import { Search, Sparkles, Quote, Lightbulb, Hash, MapPin } from 'lucide-react';

export default function InsightsView() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { insights, loading } = useData();
  const { tweets, reasons, keywordGroups, locations } = insights;
  const [f, setF] = useState<Filters>(EMPTY_FILTERS);

  const filtered = useMemo(() => applyFilters(tweets, f), [tweets, f]);
  const k = useMemo(() => kpis(tweets, reasons.length, reasons[0]?.category || ''), [tweets, reasons]);
  const emo = useMemo(() => emotionDist(filtered), [filtered]);
  const sent = useMemo(() => sentimentDist(filtered), [filtered]);
  const opps = useMemo(() => opportunitiesByTheme(tweets), [tweets]);

  const sub = isDark ? 'text-[#6B7280]' : 'text-[#9CA3AF]';
  const heading = `text-sm font-semibold uppercase tracking-wider ${sub}`;
  const txt = isDark ? 'text-white' : 'text-[#111827]';
  const update = (p: Partial<Filters>) => setF((s) => ({ ...s, ...p }));
  const active = f.emotion || f.sentiment || f.reason || f.minConfidence > 0 || f.firstPerson || f.search;

  if (loading) return <div className={`flex items-center justify-center min-h-[60vh] text-sm ${sub}`}>Loading insights…</div>;

  if (!tweets.length) {
    return (
      <div className="max-w-[1100px] mx-auto px-6 py-20 text-center">
        <Sparkles className="mx-auto mb-4 h-10 w-10 text-neon-cyan" />
        <h2 className={`text-2xl font-bold ${txt}`}>No insights yet</h2>
        <p className={`mt-2 ${sub}`}>Run a study from <strong>New Research</strong>. Once tweets are scraped &amp; analyzed, the answers to your question appear here.</p>
      </div>
    );
  }

  const ctrl = `rounded-lg px-2.5 py-1.5 text-sm outline-none ${isDark ? 'bg-[#0B0F19] border border-[#22314E] text-white' : 'bg-white border border-[#E5E7EB] text-[#111827]'}`;
  const maxReason = reasons[0]?.count || 1;

  return (
    <div className={`min-h-screen ${isDark ? 'bg-[#0B0F19]' : 'bg-[#F9FAFB]'}`}>
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6 space-y-6">

        {/* Scope */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          {[
            { label: 'Relevant tweets', value: k.relevant },
            { label: 'Distinct reasons', value: k.reasons, accent: '#00E5FF' },
            { label: 'Top reason', value: k.topReason, small: true },
            { label: 'Negative', value: `${k.negativePct}%`, accent: '#fb7185' },
            { label: 'Avg confidence', value: `${k.avgConfidence}%` },
            { label: 'First-person', value: k.firstPerson, accent: '#39FF14' },
            { label: 'Opportunities', value: k.opportunities, accent: '#22d3ee' },
          ].map((s) => (
            <div key={s.label} className="bento-card !p-4">
              <div className={`text-xs ${sub}`}>{s.label}</div>
              <div className={`mt-1 font-bold ${s.small ? 'text-sm leading-tight' : 'text-2xl'}`} style={{ color: s.accent || (isDark ? '#fff' : '#111827') }}>{s.value}</div>
            </div>
          ))}
        </div>

        {/* Filter bar */}
        <div className="bento-card !p-3 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className={`absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 ${sub}`} />
            <input value={f.search} onChange={(e) => update({ search: e.target.value })} placeholder="Search tweets, reasons, insights…" className={`${ctrl} pl-8 w-full`} />
          </div>
          <select value={f.reason} onChange={(e) => update({ reason: e.target.value })} className={ctrl}>
            <option value="">All reasons</option>
            {reasons.map((r) => <option key={r.category} value={r.category}>{r.category}</option>)}
          </select>
          <select value={f.emotion} onChange={(e) => update({ emotion: e.target.value })} className={ctrl}>
            <option value="">All emotions</option>
            {emotionDist(tweets).map((d) => <option key={d.key} value={d.key}>{d.label}</option>)}
          </select>
          <select value={f.sentiment} onChange={(e) => update({ sentiment: e.target.value })} className={ctrl}>
            <option value="">All sentiment</option>
            <option value="negative">Negative</option><option value="neutral">Neutral</option>
            <option value="positive">Positive</option><option value="mixed">Mixed</option>
          </select>
          <label className={`flex items-center gap-2 text-xs ${sub}`}>
            conf ≥ {Math.round(f.minConfidence * 100)}%
            <input type="range" min={0} max={1} step={0.1} value={f.minConfidence} onChange={(e) => update({ minConfidence: Number(e.target.value) })} className="accent-[#00E5FF]" />
          </label>
          <label className={`flex items-center gap-1.5 text-xs cursor-pointer ${sub}`}>
            <input type="checkbox" checked={f.firstPerson} onChange={(e) => update({ firstPerson: e.target.checked })} className="h-3.5 w-3.5 accent-[#00E5FF]" />
            First-person
          </label>
          {active ? <button onClick={() => setF(EMPTY_FILTERS)} className="text-xs text-neon-cyan hover:opacity-80">clear ✕</button> : null}
        </div>

        {/* TOP REASONS — the headline */}
        <div>
          <h2 className={heading + ' mb-3'}>🎯 Top reasons — answers to your question</h2>
          {reasons.length ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {reasons.map((r, i) => {
                const sel = f.reason === r.category;
                return (
                  <div key={r.category} className={`bento-card cursor-pointer transition ${sel ? 'ring-2 ring-neon-cyan' : ''}`} onClick={() => update({ reason: sel ? '' : r.category })}>
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className={`font-semibold ${txt}`}><span className={sub}>#{i + 1}</span> {r.category}</h3>
                      <span className={`shrink-0 text-sm font-bold`} style={{ color: '#00E5FF' }}>{r.pct}% · {r.count}</span>
                    </div>
                    <div className="mt-2 h-2 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full rounded-full bg-gradient-to-r from-neon-cyan to-neon-magenta" style={{ width: `${Math.round((r.count / maxReason) * 100)}%` }} />
                    </div>
                    {r.sampleQuotes?.slice(0, 2).map((q, j) => (
                      <p key={j} className={`mt-2 border-l-2 pl-2 text-xs italic ${isDark ? 'border-[#22314E] text-[#9CA3AF]' : 'border-[#E5E7EB] text-[#6B7280]'}`}>“{q.text}”</p>
                    ))}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className={`bento-card text-sm ${sub}`}>No reasons extracted yet — the tweets may be off-topic, or analysis hasn’t produced answers.</div>
          )}
        </div>

        {/* Emotions + language */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bento-card">
            <h2 className={heading + ' mb-3'}>💓 Emotional tone</h2>
            <ResponsiveContainer width="100%" height={Math.max(150, emo.length * 32)}>
              <BarChart data={emo} layout="vertical" margin={{ left: 4, right: 20 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="label" width={96} tick={{ fill: isDark ? '#cbd5e1' : '#475569', fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: isDark ? '#151D30' : '#fff', border: `1px solid ${isDark ? '#22314E' : '#E5E7EB'}`, borderRadius: 10, fontSize: 12 }} formatter={((v: any, _n: any, p: any) => [`${v} (${p?.payload?.pct ?? 0}%)`, 'Count']) as any} />
                <Bar dataKey="count" radius={[0, 6, 6, 0]} barSize={16} cursor="pointer" onClick={(d: any) => update({ emotion: f.emotion === d.key ? '' : d.key })}>
                  {emo.map((d) => <Cell key={d.key} fill={emColor(d.key)} fillOpacity={f.emotion && f.emotion !== d.key ? 0.35 : 1} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
            <div className="mt-3 flex h-6 w-full overflow-hidden rounded-full">
              {sent.map((s) => (
                <div key={s.key} title={`${s.label} ${s.pct}%`} style={{ width: `${s.pct}%`, background: SENTIMENT_COLORS[s.key] || '#94a3b8' }} className="flex items-center justify-center text-[11px] font-medium text-black/70">
                  {s.pct >= 12 ? `${s.label} ${s.pct}%` : ''}
                </div>
              ))}
            </div>
          </div>

          <div className="bento-card">
            <h2 className={heading + ' mb-3'}><Hash className="inline h-3.5 w-3.5" /> Language patterns</h2>
            {keywordGroups.length ? (
              <div className="flex flex-wrap gap-2">
                {keywordGroups.map((g) => (
                  <span key={g.label} title={g.phrases.join(', ')} className={`rounded-lg border px-2.5 py-1.5 ${isDark ? 'border-[#22314E] bg-white/5 text-[#E5E7EB]' : 'border-[#E5E7EB] bg-black/5 text-[#374151]'}`} style={{ fontSize: `${Math.min(13 + g.count, 22)}px` }}>
                    {g.label}{g.phrases.length > 1 && <span className={`ml-1 text-[10px] ${sub}`}>+{g.phrases.length - 1}</span>}
                    <span className={`ml-1.5 text-xs ${sub}`}>{g.count}</span>
                  </span>
                ))}
              </div>
            ) : <p className={`text-sm ${sub}`}>No keyword groups yet.</p>}
            {locations.length > 0 && (
              <div className="mt-4">
                <div className={`mb-2 text-xs uppercase tracking-wide ${sub}`}><MapPin className="inline h-3 w-3" /> Locations</div>
                <div className="flex flex-wrap gap-1.5">
                  {locations.slice(0, 10).map((l) => (
                    <span key={l.location} className={`rounded px-2 py-0.5 text-xs ${isDark ? 'bg-white/5 text-[#9CA3AF]' : 'bg-black/5 text-[#6B7280]'}`}>{l.location} · {l.count}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Opportunities */}
        {opps.length > 0 && (
          <div>
            <h2 className={heading + ' mb-3'}><Lightbulb className="inline h-3.5 w-3.5 text-amber-400" /> Opportunities — unmet needs</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {opps.slice(0, 6).map((o) => (
                <div key={o.theme} className="bento-card">
                  <div className="flex items-center justify-between">
                    <h3 className={`font-semibold ${txt}`}>{o.theme}</h3>
                    <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-xs text-cyan-300">{o.count}</span>
                  </div>
                  <ul className={`mt-2 space-y-1 text-sm ${sub}`}>
                    {o.items.slice(0, 2).map((x) => <li key={x.id}>• {x.analysis.opportunity}</li>)}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Evidence */}
        <div>
          <h2 className={heading + ' mb-3'}><Quote className="inline h-3.5 w-3.5" /> Evidence — {filtered.length} tweet{filtered.length === 1 ? '' : 's'}</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {filtered.slice(0, 60).map((t) => <EvidenceCard key={t.id} t={t} isDark={isDark} />)}
            {!filtered.length && <p className={`text-sm ${sub}`}>No tweets match the current filters.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

function EvidenceCard({ t, isDark }: { t: FullTweet; isDark: boolean }) {
  const sub = isDark ? 'text-[#6B7280]' : 'text-[#9CA3AF]';
  const txt = isDark ? 'text-white' : 'text-[#111827]';
  const a = t.analysis;
  return (
    <div className="bento-card flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className={`text-sm font-medium ${sub}`}>@{t.username}</span>
        <div className="flex items-center gap-2">
          {t.isComment && <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] text-violet-300">reply</span>}
          {t.personalExperience && <span className="rounded-full bg-neon-lime/15 px-2 py-0.5 text-[10px] text-neon-lime">first-person</span>}
          <span className="rounded-full px-2 py-0.5 text-xs" style={{ background: `${emColor(a.emotion)}26`, color: emColor(a.emotion) }}>{a.emotion}</span>
        </div>
      </div>
      {t.reasonCategory && (
        <span className="self-start rounded-md bg-cyan-500/15 px-2 py-0.5 text-xs font-medium text-cyan-300">{t.reasonCategory}</span>
      )}
      <p className={`text-[15px] leading-relaxed ${txt}`}>{t.full_text}</p>
      {a.reason && (
        <div className={`rounded-lg px-2.5 py-2 text-sm ${isDark ? 'bg-[#0B0F19] border border-[#22314E]' : 'bg-[#F9FAFB] border border-[#E5E7EB]'}`}>
          <span className={`text-[10px] uppercase tracking-wide ${sub}`}>Answer</span>
          <div className={isDark ? 'text-[#E5E7EB]' : 'text-[#374151]'}>{a.reason}</div>
        </div>
      )}
      {a.follow_up_question && <p className="text-sm text-cyan-400/90">↪ {a.follow_up_question}</p>}
      <div className={`flex items-center justify-between border-t pt-2 ${isDark ? 'border-[#22314E]' : 'border-[#E5E7EB]'}`}>
        <span className={`text-xs ${sub}`}>{cap(a.theme)}{t.location ? ` · ${t.location}` : ''}</span>
        <div className={`flex items-center gap-3 text-xs ${sub}`}>
          <span>conf {Math.round(a.confidence * 100)}%</span>
          {t.tweet_url && <a href={t.tweet_url} target="_blank" rel="noreferrer" className="text-neon-cyan hover:opacity-80">view ↗</a>}
        </div>
      </div>
    </div>
  );
}
