/**
 * Research — report data builder. Synthesizes a concise, insight-only report
 * body from analyzed.json + insights.json via one GPT call, and prints the
 * structured JSON the dashboard turns into a .docx.
 *
 * Quotes/usernames/dates are taken from REAL data (not invented).
 * Env: REPORT_PAGES ("brief" | "concise" | "deep").
 */

import * as fs from "fs";
import OpenAI from "openai";
import { OPENAI_API_KEY, OPENAI_MODEL } from "../env";
import { ANALYZED_JSON, INSIGHTS_JSON, readMeta } from "./run-config";

// Report type: facts | brief | full | exec
const TYPE = (process.env.REPORT_TYPE || "full").toLowerCase();

function readJson<T>(p: string, fallback: T): T {
  try {
    return fs.existsSync(p) ? (JSON.parse(fs.readFileSync(p, "utf8")) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function main() {
  const meta = readMeta() || ({} as any);
  const insights = readJson<any>(INSIGHTS_JSON, { reasons: [], keywordGroups: [], locations: [] });
  const rows = readJson<any[]>(ANALYZED_JSON, []);
  const relevant = rows.filter((r) => r.analysis?.relevant);

  const dates = relevant.map((r) => (r.created_at || "").slice(0, 10)).filter(Boolean).sort();
  const dateRange = dates.length ? `${dates[0]} to ${dates[dates.length - 1]}` : "n/a";

  // Real representative quotes (with author + date) for grounding.
  const quotes = (insights.reasons || []).flatMap((rg: any) =>
    (rg.representativeIds || []).slice(0, 2).map((id: string) => {
      const t = relevant.find((r) => r.id_str === id);
      return t ? { username: t.username, date: (t.created_at || "").slice(0, 10), text: (t.full_text || "").slice(0, 240), reason: rg.category } : null;
    })
  ).filter(Boolean).slice(0, 12);

  const emotions: Record<string, number> = {};
  const sentiments: Record<string, number> = {};
  const accounts: Record<string, number> = {};
  for (const r of relevant) {
    const e = r.analysis?.emotion || "unknown"; emotions[e] = (emotions[e] || 0) + 1;
    const s = r.analysis?.sentiment || "neutral"; sentiments[s] = (sentiments[s] || 0) + 1;
    const eng = (Number(r.favorite_count) || 0) + (Number(r.reply_count) || 0) + (Number(r.retweet_count) || 0);
    if (r.username) accounts[r.username] = (accounts[r.username] || 0) + eng;
  }
  const total = relevant.length || 1;
  const pctMap = (o: Record<string, number>) =>
    Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, count: v, pct: Math.round((v / total) * 100) }));

  const stat = {
    topic: meta.topic || "",
    goal: meta.goal || "",
    location: meta.location || "",
    dateRange,
    totalRelevant: relevant.length,
    totalComments: relevant.filter((r) => r.is_comment === "1").length,
    reasons: (insights.reasons || []).map((r: any) => ({ category: r.category, pct: r.pct, count: r.count })),
    emotions: pctMap(emotions).slice(0, 8),
    sentiments: pctMap(sentiments),
    locations: (insights.locations || []).slice(0, 8),
    keywordGroups: (insights.keywordGroups || []).slice(0, 12).map((g: any) => ({ label: g.label, count: g.count })),
    topAccounts: Object.entries(accounts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([username, eng]) => ({ username, eng })),
    quotes,
  };

  const SCHEMA = {
    type: "object", additionalProperties: false,
    properties: {
      summary: { type: "string" },
      findings: { type: "array", items: { type: "object", additionalProperties: false, properties: { title: { type: "string" }, detail: { type: "string" } }, required: ["title", "detail"] } },
      facts: { type: "array", items: { type: "string" } },
      recommendations: { type: "array", items: { type: "string" } },
    },
    required: ["summary", "findings", "facts", "recommendations"],
  } as const;

  const depthHint =
    TYPE === "brief" ? "QUICK BRIEF (~1 page): a 2-sentence summary, top 3 findings, 3 hard facts, 2 recommendations."
    : TYPE === "facts" ? "FACTS & FIGURES report (longer, data-dense): a short summary, ONE finding per reason with the exact %/counts, 8-12 specific data-backed facts (cite numbers, %s, date range, named accounts), 3 recommendations. Be blunt and numeric, minimal prose."
    : TYPE === "exec" ? "EXECUTIVE SUMMARY (~2 pages): a crisp decision-oriented summary, top 4-5 findings, 4 facts, 3-4 strategic recommendations. Polished, no jargon."
    : "FULL REPORT (~3 pages): clear summary, findings for the main reasons, 6 facts, 3 recommendations, balanced narrative + evidence.";

  let body = {
    summary: "", findings: [] as any[], facts: [] as string[], recommendations: [] as string[],
  };

  if (OPENAI_API_KEY) {
    try {
      const client = new OpenAI({ apiKey: OPENAI_API_KEY });
      const resp = await client.chat.completions.create({
        model: OPENAI_MODEL,
        temperature: 0.3,
        messages: [
          { role: "system", content: `You are a research analyst writing a concise, insight-ONLY report. No filler, no generic advice. Ground every claim in the provided data (counts, %s, quotes, dates, usernames). ${depthHint} Findings should elaborate the ranked reasons. Facts must be specific and data-backed (cite %s, the date range, notable accounts). JSON only.` },
          { role: "user", content: JSON.stringify(stat) },
        ],
        response_format: { type: "json_schema", json_schema: { name: "report", strict: true, schema: SCHEMA as unknown as Record<string, unknown> } },
      });
      body = JSON.parse(resp.choices[0]?.message?.content || "{}");
    } catch (e) {
      process.stderr.write(`Report synthesis failed, using fallback: ${e instanceof Error ? e.message : e}\n`);
    }
  }

  if (!body.summary) {
    body.summary = `Analysis of ${stat.totalRelevant} relevant posts about "${stat.topic}". Top reason: ${stat.reasons[0]?.category || "n/a"} (${stat.reasons[0]?.pct || 0}%).`;
    body.findings = stat.reasons.slice(0, 6).map((r: any) => ({ title: `${r.category} — ${r.pct}%`, detail: `${r.count} of ${stat.totalRelevant} posts pointed to ${r.category.toLowerCase()}.` }));
    body.facts = [`${stat.totalRelevant} relevant posts (${stat.totalComments} from replies), ${dateRange}.`];
    body.recommendations = [];
  }

  process.stdout.write(JSON.stringify({ meta: stat, body }));
}

main().catch((err) => {
  process.stderr.write(`Report failed: ${err?.message || err}\n`);
  process.exit(1);
});
