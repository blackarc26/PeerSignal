import type { FullTweet } from './types';

export const EMOTION_COLORS: Record<string, string> = {
  loneliness: '#818cf8', sadness: '#60a5fa', disappointment: '#a78bfa',
  anxiety: '#fbbf24', anger: '#fb7185', fear: '#f472b6', depression: '#f87171',
  indifference: '#94a3b8', acceptance: '#34d399', hope: '#2dd4bf',
  joy: '#4ade80', gratitude: '#22d3ee', excitement: '#fb923c',
  mixed: '#c084fc', unknown: '#52525b',
};

export const SENTIMENT_COLORS: Record<string, string> = {
  positive: '#34d399', negative: '#fb7185', neutral: '#94a3b8', mixed: '#c084fc',
};

const NEGATIVE = new Set(['loneliness', 'sadness', 'disappointment', 'anxiety', 'anger', 'fear', 'depression']);

export const emColor = (e: string) => EMOTION_COLORS[e] || '#818cf8';
export const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

export interface Filters {
  search: string;
  emotion: string;
  sentiment: string;
  reason: string;       // '' = all; otherwise a reason category
  minConfidence: number;
  firstPerson: boolean;
}

export const EMPTY_FILTERS: Filters = {
  search: '', emotion: '', sentiment: '', reason: '', minConfidence: 0, firstPerson: false,
};

export function applyFilters(tweets: FullTweet[], f: Filters): FullTweet[] {
  return tweets.filter((t) => {
    if (f.emotion && t.analysis.emotion !== f.emotion) return false;
    if (f.sentiment && t.analysis.sentiment !== f.sentiment) return false;
    if (f.reason && t.reasonCategory !== f.reason) return false;
    if (t.analysis.confidence < f.minConfidence) return false;
    if (f.firstPerson && !t.personalExperience) return false;
    if (f.search) {
      const q = f.search.toLowerCase();
      if (!t.full_text.toLowerCase().includes(q) && !t.username.toLowerCase().includes(q) &&
          !t.analysis.reason.toLowerCase().includes(q) && !t.analysis.insight.toLowerCase().includes(q))
        return false;
    }
    return true;
  });
}

export type Datum = { key: string; label: string; count: number; pct: number };

function dist(values: string[]): Datum[] {
  const total = values.length || 1;
  const m = new Map<string, number>();
  for (const v of values) if (v) m.set(v, (m.get(v) || 0) + 1);
  return [...m.entries()]
    .map(([key, count]) => ({ key, label: cap(key), count, pct: Math.round((count / total) * 100) }))
    .sort((a, b) => b.count - a.count);
}

export const emotionDist = (t: FullTweet[]) => dist(t.map((x) => x.analysis.emotion));
export const sentimentDist = (t: FullTweet[]) => dist(t.map((x) => x.analysis.sentiment));

export function kpis(t: FullTweet[], reasonCount: number, topReason: string) {
  const n = t.length || 1;
  const neg = t.filter((x) => NEGATIVE.has(x.analysis.emotion)).length;
  const conf = t.reduce((s, x) => s + x.analysis.confidence, 0) / n;
  const opps = t.filter((x) => x.analysis.opportunity?.trim()).length;
  const firstP = t.filter((x) => x.personalExperience).length;
  return {
    relevant: t.length,
    reasons: reasonCount,
    topReason: topReason || '—',
    negativePct: Math.round((neg / n) * 100),
    avgConfidence: Math.round(conf * 100),
    firstPerson: firstP,
    opportunities: opps,
  };
}

export type OppGroup = { theme: string; count: number; items: FullTweet[] };
export function opportunitiesByTheme(t: FullTweet[]): OppGroup[] {
  const withOpp = t.filter((x) => x.analysis.opportunity?.trim());
  const m = new Map<string, FullTweet[]>();
  for (const x of withOpp) {
    const k = x.analysis.theme.trim().toLowerCase() || 'other';
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(x);
  }
  return [...m.entries()]
    .map(([theme, items]) => ({ theme: cap(theme), count: items.length, items: items.sort((a, b) => b.analysis.confidence - a.analysis.confidence) }))
    .sort((a, b) => b.count - a.count);
}
