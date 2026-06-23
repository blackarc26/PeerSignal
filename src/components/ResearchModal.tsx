import { useEffect, useRef, useState } from 'react';
import { useTheme } from '../context/ThemeContext';
import { useData } from '../context/DataContext';
import { useSettings } from '../context/SettingsContext';
import { X, Sparkles, Loader as Loader2, Search, Brain, Check } from 'lucide-react';
import ReportButton from './ReportButton';

type Step = 'inputs' | 'review' | 'running' | 'done' | 'error';

const SAMPLES = [
  { label: '🎂 Skipped birthdays', topic: 'Why people stop celebrating birthdays', goal: 'Understand the emotions and root causes behind it' },
  { label: '💻 Remote work burnout', topic: 'How remote workers experience burnout and isolation', goal: 'Find the unmet emotional needs of burned-out remote workers' },
  { label: '📵 Quitting social media', topic: 'People who want to quit social media', goal: 'Understand what emotionally drives the urge to disconnect' },
];

export default function ResearchModal({ open, onClose, resumeJobId }: { open: boolean; onClose: () => void; resumeJobId?: string | null }) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { refetch } = useData();
  const settings = useSettings();

  const [step, setStep] = useState<Step>('inputs');
  const [topic, setTopic] = useState('');
  const [goal, setGoal] = useState('');
  const [queriesText, setQueriesText] = useState('');
  const [anchor, setAnchor] = useState<string[]>([]);
  const [perQuery, setPerQuery] = useState(settings.perQuery);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  type QP = { label: string; status: 'pending' | 'running' | 'done'; count: number };
  const [progress, setProgress] = useState<{ phase: string; message: string; collected: number; comments: number; analyzed: number; queryProgress: QP[] }>({
    phase: 'queued', message: 'Starting…', collected: 0, comments: 0, analyzed: 0, queryProgress: [],
  });
  const doneRef = useRef(false);

  // Poll job status while running.
  useEffect(() => {
    if (step !== 'running' || !jobId) return;
    let active = true;
    const tick = async () => {
      try {
        const res = await fetch(`/api/research/status?id=${jobId}`);
        const j = await res.json();
        if (!active) return;
        setProgress(j);
        if (j.topic) setTopic((t) => t || j.topic);
        if (j.phase === 'done' && !doneRef.current) {
          doneRef.current = true;
          await refetch();
          if (active) setStep('done');
          return;
        }
        if (j.phase === 'error') {
          setError(j.error || j.message);
          setStep('error');
          return;
        }
        setTimeout(tick, 1500);
      } catch {
        if (active) setTimeout(tick, 2000);
      }
    };
    tick();
    return () => { active = false; };
  }, [step, jobId, refetch]);

  // Resume an in-progress run after a refresh / reopen.
  useEffect(() => {
    if (open && resumeJobId && step === 'inputs' && !jobId) {
      doneRef.current = false;
      setJobId(resumeJobId);
      setStep('running');
    }
  }, [open, resumeJobId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clear the persisted job once the run finishes or errors.
  useEffect(() => {
    if (step === 'done' || step === 'error') {
      try { localStorage.removeItem('peersignal_job'); } catch { /* ignore */ }
    }
  }, [step]);

  if (!open) return null;

  const card = isDark ? 'bg-[#151D30] border-[#22314E] text-[#F9FAFB]' : 'bg-white border-[#E5E7EB] text-[#111827]';
  const input = `w-full rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-neon-cyan/50 ${
    isDark ? 'bg-[#0B0F19] border border-[#22314E] text-[#F9FAFB] placeholder-[#6B7280]'
           : 'bg-[#F9FAFB] border border-[#E5E7EB] text-[#111827] placeholder-[#9CA3AF]'}`;
  const subtle = isDark ? 'text-[#6B7280]' : 'text-[#9CA3AF]';
  const cta = 'rounded-xl bg-gradient-to-r from-neon-cyan to-neon-magenta px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50';

  function reset() {
    setStep('inputs'); setError(null); setJobId(null); doneRef.current = false;
  }

  async function generate() {
    if (!topic.trim()) { setError('Tell us what you want to research first.'); return; }
    setError(null); setBusy(true);
    try {
      const res = await fetch('/api/research/generate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, goal }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to generate queries');
      setQueriesText((json.queries as string[]).join('\n'));
      setAnchor(Array.isArray(json.anchor) ? json.anchor : []);
      setStep('review');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to generate queries');
    } finally { setBusy(false); }
  }

  async function start() {
    const queries = queriesText.split('\n').map(q => q.trim()).filter(Boolean);
    if (!queries.length) { setError('Add at least one query.'); return; }
    setError(null); setBusy(true);
    try {
      const res = await fetch('/api/research/start', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic, goal, queries, perQuery, anchor,
          lang: settings.lang, searchTab: settings.searchTab, delayBetween: settings.delayBetween,
          expand: settings.expand, location: settings.location, within: settings.within,
          comments: settings.comments, commentTop: settings.commentTop,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to start');
      doneRef.current = false;
      try { localStorage.setItem('peersignal_job', json.jobId); } catch { /* ignore */ }
      setJobId(json.jobId);
      setStep('running');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start');
    } finally { setBusy(false); }
  }

  const STEPS = [
    { key: 'collecting', label: 'Scraping', icon: Search },
    { key: 'analyzing', label: 'GPT analysis', icon: Brain },
    { key: 'done', label: 'Insights ready', icon: Sparkles },
  ];
  const activeIdx = progress.phase === 'queued' ? 0 : STEPS.findIndex(s => s.key === progress.phase);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => { if (step !== 'running') onClose(); }} />
      <div className={`relative w-full max-w-2xl rounded-3xl border p-6 sm:p-8 shadow-2xl fade-in ${card}`}>
        <button onClick={onClose} className={`absolute right-4 top-4 ${subtle} hover:opacity-70`}><X className="w-5 h-5" /></button>

        {/* INPUTS */}
        {step === 'inputs' && (
          <>
            <h2 className="text-2xl font-bold tracking-tight">New research</h2>
            <p className={`mt-1 mb-5 text-sm ${subtle}`}>Describe a topic and goal. GPT drafts the search queries — you approve them before we scrape X.</p>

            <label className="mb-1.5 block text-sm font-medium">What do you want to research?</label>
            <input className={input + ' mb-4'} value={topic} onChange={e => setTopic(e.target.value)} placeholder="e.g. Why people stop celebrating birthdays" />

            <label className="mb-1.5 block text-sm font-medium">What’s the goal of this research?</label>
            <textarea className={input + ' mb-4 resize-none'} rows={2} value={goal} onChange={e => setGoal(e.target.value)} placeholder="e.g. Understand the emotions and unmet needs behind it" />

            <div className="mb-5">
              <div className={`mb-2 text-xs uppercase tracking-wide ${subtle}`}>Or start from an example</div>
              <div className="flex flex-wrap gap-2">
                {SAMPLES.map(s => (
                  <button key={s.label} onClick={() => { setTopic(s.topic); setGoal(s.goal); }}
                    className={`rounded-full px-3 py-1.5 text-sm transition ${isDark ? 'bg-[#0B0F19] border border-[#22314E] hover:border-neon-cyan/50' : 'bg-[#F9FAFB] border border-[#E5E7EB] hover:border-neon-cyan/50'}`}>
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {error && <div className="mb-4 rounded-lg bg-magenta-500/10 px-3 py-2 text-sm text-magenta-400">{error}</div>}
            <button onClick={generate} disabled={busy} className={cta + ' w-full'}>
              {busy ? 'Generating queries…' : 'Generate search queries →'}
            </button>
          </>
        )}

        {/* REVIEW */}
        {step === 'review' && (
          <>
            <h2 className="text-2xl font-bold tracking-tight">Review queries</h2>
            <p className={`mt-1 mb-4 text-sm ${subtle}`}>Edit freely — one per line. These exact phrases are searched on X.</p>
            <textarea className={input + ' mb-4 font-mono'} rows={9} value={queriesText} onChange={e => setQueriesText(e.target.value)} />
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <span className={`text-sm ${subtle}`}>Tweets per query</span>
              <input
                type="number"
                min={1}
                max={1000}
                value={perQuery}
                onChange={e => setPerQuery(Math.max(1, Math.min(1000, Number(e.target.value) || 1)))}
                className={`w-24 rounded-lg px-3 py-1.5 text-sm ${isDark ? 'bg-[#0B0F19] border border-[#22314E] text-white' : 'bg-[#F9FAFB] border border-[#E5E7EB] text-[#111827]'}`}
              />
              <div className="flex gap-1.5">
                {[20, 50, 100, 200].map(n => (
                  <button key={n} type="button" onClick={() => setPerQuery(n)}
                    className={`rounded-md px-2 py-1 text-xs transition ${perQuery === n ? 'bg-gradient-to-r from-neon-cyan to-neon-magenta text-white' : isDark ? 'bg-[#0B0F19] border border-[#22314E] text-[#9CA3AF] hover:text-white' : 'bg-[#F9FAFB] border border-[#E5E7EB] text-[#6B7280] hover:text-[#111827]'}`}>
                    {n}
                  </button>
                ))}
              </div>
              {(() => {
                const q = queriesText.split('\n').filter(x => x.trim()).length;
                return <span className={`text-xs ${subtle}`}>{q} queries · ≈ {perQuery * q} tweets max</span>;
              })()}
            </div>
            {error && <div className="mb-4 rounded-lg bg-magenta-500/10 px-3 py-2 text-sm text-magenta-400">{error}</div>}
            <div className="flex gap-3">
              <button onClick={() => setStep('inputs')} className={`rounded-xl px-5 py-3 text-sm ${isDark ? 'border border-[#22314E]' : 'border border-[#E5E7EB]'}`}>← Back</button>
              <button onClick={generate} disabled={busy} className={`rounded-xl px-5 py-3 text-sm ${isDark ? 'border border-[#22314E]' : 'border border-[#E5E7EB]'}`}>↻ Regenerate</button>
              <button onClick={start} disabled={busy} className={cta + ' flex-1'}>{busy ? 'Starting…' : 'Approve & start →'}</button>
            </div>
          </>
        )}

        {/* RUNNING */}
        {step === 'running' && (
          <>
            <h2 className="text-2xl font-bold tracking-tight">Researching…</h2>
            <p className={`mt-1 mb-6 text-sm ${subtle}`}>{topic}</p>
            <div className="mb-6 flex items-center justify-between">
              {STEPS.map((s, i) => {
                const Icon = s.icon;
                const state = i < activeIdx || progress.phase === 'done' ? 'done' : i === activeIdx ? 'active' : 'todo';
                return (
                  <div key={s.key} className="flex flex-1 flex-col items-center">
                    <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                      state === 'active' ? 'bg-gradient-to-br from-neon-cyan to-neon-magenta'
                      : state === 'done' ? 'bg-neon-lime/20' : isDark ? 'bg-[#0B0F19]' : 'bg-[#F3F4F6]'}`}>
                      {state === 'done' ? <Check className="w-5 h-5 text-neon-lime" /> : <Icon className={`w-5 h-5 ${state === 'active' ? 'text-white' : subtle}`} />}
                    </div>
                    <span className={`mt-2 text-xs ${subtle}`}>{s.label}</span>
                  </div>
                );
              })}
            </div>
            <div className={`rounded-2xl px-4 py-3 ${isDark ? 'bg-[#0B0F19] border border-[#22314E]' : 'bg-[#F9FAFB] border border-[#E5E7EB]'}`}>
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 text-neon-cyan animate-spin" />
                <span className="text-sm">{progress.message}</span>
              </div>
              <div className={`mt-2 flex gap-5 text-xs ${subtle}`}>
                <span>Tweets: {progress.collected}</span>
                <span>Analyzed: {progress.analyzed}</span>
              </div>
            </div>

            {/* Per-query tracker */}
            {progress.queryProgress.length > 0 && (
              <div className="mt-3 max-h-44 overflow-y-auto space-y-1.5 pr-1">
                {progress.queryProgress.map((q, i) => (
                  <div key={i} className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs ${isDark ? 'bg-[#0B0F19] border border-[#22314E]' : 'bg-[#F9FAFB] border border-[#E5E7EB]'}`}>
                    {q.status === 'done' ? <Check className="h-3.5 w-3.5 text-neon-lime shrink-0" />
                      : q.status === 'running' ? <Loader2 className="h-3.5 w-3.5 text-neon-cyan animate-spin shrink-0" />
                      : <span className="h-3.5 w-3.5 rounded-full border border-current opacity-30 shrink-0" />}
                    <span className={`flex-1 truncate ${q.status === 'pending' ? subtle : ''}`}>{q.label}</span>
                    <span className={subtle}>{q.status === 'done' ? `${q.count} tweets` : q.status === 'running' ? 'processing…' : 'queued'}</span>
                  </div>
                ))}
              </div>
            )}
            <p className={`mt-4 text-center text-xs ${subtle}`}>Running in the background — this can take a few minutes.</p>
          </>
        )}

        {/* DONE */}
        {step === 'done' && (
          <div className="text-center py-6">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-neon-lime/20">
              <Check className="w-8 h-8 text-neon-lime" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight">Research complete</h2>
            <p className={`mt-1 mb-2 text-sm ${subtle}`}>
              Scraped <strong className={isDark ? 'text-white' : 'text-[#111827]'}>{progress.collected}</strong> tweets
              {progress.comments > 0 && <> + <strong className={isDark ? 'text-white' : 'text-[#111827]'}>{progress.comments}</strong> replies</>}
              {' '}across {progress.queryProgress.length || ''} queries.
            </p>
            {progress.queryProgress.length > 0 && (
              <div className="mx-auto mb-5 max-w-sm max-h-32 overflow-y-auto space-y-1 text-left">
                {progress.queryProgress.filter(q => q.count > 0).map((q, i) => (
                  <div key={i} className={`flex items-center justify-between rounded px-2 py-1 text-xs ${isDark ? 'bg-[#0B0F19]' : 'bg-[#F9FAFB]'}`}>
                    <span className="truncate">{q.label}</span><span className={subtle}>{q.count}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center justify-center gap-3">
              <ReportButton />
              <button onClick={onClose} className={cta}>View dashboard →</button>
            </div>
          </div>
        )}

        {/* ERROR */}
        {step === 'error' && (
          <div className="py-4">
            <h2 className="text-xl font-bold tracking-tight text-magenta-400">Something went wrong</h2>
            <p className={`mt-2 text-sm ${subtle}`}>{error}</p>
            <button onClick={reset} className={cta + ' mt-6'}>← Try again</button>
          </div>
        )}
      </div>
    </div>
  );
}
