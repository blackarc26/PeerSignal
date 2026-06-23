/**
 * Research — snowball expansion. Reads round-1 analyzed.json, and from the
 * tweets that were actually relevant, derives NEW broad queries out of the most
 * common key phrases and hashtags people used. Prints a JSON array of query
 * strings on STDOUT (same contract as generate-queries).
 *
 * Env: EXPAND_COUNT (max queries, default 5)
 */

import * as fs from "fs";
import { ANALYZED_JSON, readMeta } from "./run-config";

const MAX = Math.min(Math.max(Number(process.env.EXPAND_COUNT) || 5, 1), 10);

type Analyzed = {
  full_text?: string;
  analysis?: { relevant?: boolean; personal_experience?: boolean; key_phrases?: string[]; theme?: string };
};

function topN(counts: Map<string, number>, n: number): string[] {
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}

function quoteIfMultiword(t: string): string {
  const s = t.trim().replace(/^["']|["']$/g, "");
  return /\s/.test(s) ? `"${s}"` : s;
}

function main() {
  if (!fs.existsSync(ANALYZED_JSON)) {
    process.stdout.write("[]");
    return;
  }

  let rows: Analyzed[] = [];
  try {
    rows = JSON.parse(fs.readFileSync(ANALYZED_JSON, "utf8"));
  } catch {
    process.stdout.write("[]");
    return;
  }

  const relevant = rows.filter((r) => r.analysis?.relevant);
  if (relevant.length < 3) {
    // Not enough signal to expand from.
    process.stdout.write("[]");
    return;
  }

  const meta = readMeta();
  const existingQueries = new Set((meta?.queries || []).map((q) => q.phrase.toLowerCase()));
  // Anchor every expansion query to the topic so it cannot drift off-topic.
  const anchor = (meta?.anchor || [])
    .map((a) => (/\s/.test(a.trim()) ? `"${a.trim()}"` : a.trim()))
    .filter(Boolean)
    .join(" ");
  const withAnchor = (orGroup: string) => (anchor ? `${anchor} ${orGroup}` : orGroup);

  const phraseCounts = new Map<string, number>();
  const hashtagCounts = new Map<string, number>();

  for (const r of relevant) {
    for (const p of r.analysis?.key_phrases || []) {
      const key = p.trim().toLowerCase();
      if (key.length >= 3 && key.split(/\s+/).length <= 4) phraseCounts.set(key, (phraseCounts.get(key) || 0) + 1);
    }
    const tags = (r.full_text || "").match(/#[\p{L}\w]+/gu) || [];
    for (const t of tags) {
      const key = t.toLowerCase();
      hashtagCounts.set(key, (hashtagCounts.get(key) || 0) + 1);
    }
  }

  const queries: string[] = [];

  // 1) A hashtag OR-group (if we found a few), anchored to the topic.
  const topTags = topN(hashtagCounts, 6);
  if (topTags.length >= 2) queries.push(withAnchor(`(${topTags.join(" OR ")})`));

  // 2) OR-groups of the most common phrases (chunked), anchored to the topic.
  const topPhrases = topN(phraseCounts, 12)
    .filter((p) => !existingQueries.has(p))
    .map(quoteIfMultiword);
  for (let i = 0; i < topPhrases.length && queries.length < MAX; i += 4) {
    const chunk = topPhrases.slice(i, i + 4);
    if (chunk.length >= 2) queries.push(withAnchor(`(${chunk.join(" OR ")})`));
  }

  process.stdout.write(JSON.stringify(queries.slice(0, MAX)));
}

main();
