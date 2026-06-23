/**
 * Research — insight builder (reason-first, keyword-driven, no embeddings).
 *
 * Reads analyzed.json and produces insights.json:
 *   - reasons: ranked ANSWERS to the research question (reason_category counts,
 *     %, representative quotes), with synonym labels merged via one GPT pass.
 *   - keywordGroups: similar key-phrases grouped by shared tokens.
 *   - locations: tweet counts by author location.
 *
 * Run:  npx tsx src/research/cluster.ts
 */

import * as fs from "fs";
import OpenAI from "openai";
import { OPENAI_API_KEY, OPENAI_MODEL } from "../env";
import { ANALYZED_JSON, INSIGHTS_JSON, readMeta } from "./run-config";

type Analyzed = {
  id_str: string;
  full_text?: string;
  username?: string;
  location?: string;
  tweet_url?: string;
  analysis?: {
    relevant?: boolean;
    reason?: string;
    reason_category?: string;
    confidence?: number;
    emotion?: string;
    key_phrases?: string[];
  };
};

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
const norm = (s: string) => s.trim().toLowerCase();
const STOP = new Set(["the", "and", "for", "with", "that", "this", "have", "from", "your", "about", "just", "they", "their", "them", "not", "but", "are", "was", "you", "out", "too", "get", "got"]);

function emptyInsights() {
  return { generatedAt: new Date().toISOString(), question: "", reasons: [], keywordGroups: [], locations: [] };
}

/** Group similar key-phrases by a shared significant token (no embeddings). */
function groupKeywords(rows: Analyzed[]) {
  const freq = new Map<string, number>();
  for (const r of rows) for (const p of r.analysis?.key_phrases || []) {
    const k = norm(p);
    if (k.length >= 3) freq.set(k, (freq.get(k) || 0) + 1);
  }
  const phrases = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([p]) => p);
  const tokensOf = (p: string) => p.split(/\s+/).filter((w) => w.length >= 4 && !STOP.has(w));

  const groups: { label: string; phrases: string[]; tokens: Set<string>; count: number }[] = [];
  for (const p of phrases) {
    const toks = tokensOf(p);
    let g = groups.find((gr) => toks.some((t) => gr.tokens.has(t)) || gr.phrases.some((q) => q.includes(p) || p.includes(q)));
    if (g) {
      g.phrases.push(p);
      toks.forEach((t) => g!.tokens.add(t));
      g.count += freq.get(p) || 0;
    } else {
      groups.push({ label: p, phrases: [p], tokens: new Set(toks), count: freq.get(p) || 0 });
    }
  }
  return groups
    .map((g) => ({ label: g.label, phrases: g.phrases, count: g.count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);
}

/** Merge synonymous reason labels into clean canonical categories via one GPT call. */
async function canonicalize(client: OpenAI, labels: string[]): Promise<Record<string, string>> {
  if (labels.length <= 1) return Object.fromEntries(labels.map((l) => [l, cap(l)]));
  const schema = {
    type: "object", additionalProperties: false,
    properties: { mapping: { type: "array", items: {
      type: "object", additionalProperties: false,
      properties: { from: { type: "string" }, to: { type: "string" } }, required: ["from", "to"],
    } } },
    required: ["mapping"],
  } as const;
  try {
    const resp = await client.chat.completions.create({
      model: OPENAI_MODEL,
      temperature: 0,
      messages: [
        { role: "system", content: "You merge a list of short answer-labels into a small set of clean canonical categories (human-readable, Title Case). Map EVERY input label to its canonical category; keep meaningfully different answers separate. JSON only." },
        { role: "user", content: "Labels:\n" + labels.join("\n") },
      ],
      response_format: { type: "json_schema", json_schema: { name: "canon", strict: true, schema: schema as unknown as Record<string, unknown> } },
    });
    const parsed = JSON.parse(resp.choices[0]?.message?.content || "{}") as { mapping: { from: string; to: string }[] };
    const map: Record<string, string> = {};
    for (const m of parsed.mapping || []) map[norm(m.from)] = m.to;
    return map;
  } catch {
    return Object.fromEntries(labels.map((l) => [l, cap(l)]));
  }
}

async function main() {
  if (!fs.existsSync(ANALYZED_JSON)) {
    fs.writeFileSync(INSIGHTS_JSON, JSON.stringify(emptyInsights()));
    return;
  }
  let rows: Analyzed[] = [];
  try {
    rows = JSON.parse(fs.readFileSync(ANALYZED_JSON, "utf8"));
  } catch {
    fs.writeFileSync(INSIGHTS_JSON, JSON.stringify(emptyInsights()));
    return;
  }

  const meta = readMeta();
  const question = meta?.goal || meta?.topic || "";
  const relevant = rows.filter((r) => r.analysis?.relevant);

  const client = OPENAI_API_KEY ? new OpenAI({ apiKey: OPENAI_API_KEY }) : null;
  const keywordGroups = groupKeywords(relevant);

  // Locations
  const locMap = new Map<string, number>();
  for (const r of relevant) {
    const loc = (r.location || "").trim();
    if (loc) locMap.set(loc, (locMap.get(loc) || 0) + 1);
  }
  const locations = [...locMap.entries()].map(([location, count]) => ({ location, count })).sort((a, b) => b.count - a.count).slice(0, 12);

  // --- Reasons (the headline) ----------------------------------------------
  const withReason = relevant.filter((r) => {
    const c = norm(r.analysis?.reason_category || "");
    return c && c !== "n/a" && c !== "none";
  });

  let reasons: any[] = [];
  if (withReason.length) {
    const distinct = [...new Set(withReason.map((r) => norm(r.analysis!.reason_category!)))];
    const canon = client ? await canonicalize(client, distinct) : Object.fromEntries(distinct.map((l) => [l, cap(l)]));
    const canonOf = (label: string) => canon[norm(label)] || cap(label);

    const buckets = new Map<string, Analyzed[]>();
    for (const r of withReason) {
      const cat = canonOf(r.analysis!.reason_category!);
      if (!buckets.has(cat)) buckets.set(cat, []);
      buckets.get(cat)!.push(r);
    }
    const total = withReason.length;
    reasons = [...buckets.entries()]
      .map(([category, items]) => {
        const ranked = items.slice().sort((a, b) => (b.analysis?.confidence || 0) - (a.analysis?.confidence || 0));
        return {
          category,
          count: items.length,
          pct: Math.round((items.length / total) * 100),
          tweetIds: items.map((r) => r.id_str),
          representativeIds: ranked.slice(0, 3).map((r) => r.id_str),
          sampleQuotes: ranked.slice(0, 3).map((r) => ({ text: (r.full_text || "").slice(0, 180), reason: r.analysis?.reason || "" })),
        };
      })
      .sort((a, b) => b.count - a.count);
  }

  fs.writeFileSync(
    INSIGHTS_JSON,
    JSON.stringify({ generatedAt: new Date().toISOString(), question, reasons, keywordGroups, locations }, null, 2)
  );
  console.info(`Insights: ${reasons.length} reason categories, ${keywordGroups.length} keyword groups, ${locations.length} locations from ${relevant.length} relevant tweets.`);
}

main().catch((err) => {
  console.error("Insight build failed:", err?.message || err);
  try {
    if (!fs.existsSync(INSIGHTS_JSON)) fs.writeFileSync(INSIGHTS_JSON, JSON.stringify(emptyInsights()));
  } catch { /* ignore */ }
  process.exit(0);
});
