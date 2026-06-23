/**
 * Research — anchored query generation (keyword-first, advanced-search aware).
 *
 * The #1 rule: every query is ANCHORED to the topic. GPT returns:
 *   - anchor:   1-2 core keywords that MUST appear (e.g. ["birthday"]) — AND'd in.
 *   - concepts: angles, each with OR variants (phrasings/reasons) + hashtags.
 *   - exclude:  noise words to drop with the - operator.
 *
 * Each concept becomes:  anchor (v1 OR v2 OR "exact" OR #tag) -noise
 * so results stay on-topic (anchor present) while broad on phrasing (OR group).
 *
 * Output: {"anchor": string[], "queries": string[]} on STDOUT.
 * Inputs via env: GEN_TOPIC, GEN_GOAL.
 */

import OpenAI from "openai";
import { OPENAI_API_KEY, OPENAI_MODEL } from "../env";

const TOPIC = (process.env.GEN_TOPIC || "").trim();
const GOAL = (process.env.GEN_GOAL || "").trim();

type Concept = { label: string; any: string[]; hashtags: string[] };

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    anchor: { type: "array", items: { type: "string" } },
    exclude: { type: "array", items: { type: "string" } },
    concepts: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          label: { type: "string" },
          any: { type: "array", items: { type: "string" } },
          hashtags: { type: "array", items: { type: "string" } },
        },
        required: ["label", "any", "hashtags"],
      },
    },
  },
  required: ["anchor", "exclude", "concepts"],
} as const;

const SYSTEM_PROMPT = `You design ANCHORED Twitter/X advanced-search queries for qualitative research.

The most important rule: every search must stay ON-TOPIC. So:
- anchor: the 1-2 core keywords that MUST appear in any on-topic tweet (e.g. for birthdays -> ["birthday"]; for remote-work burnout -> ["remote work"] or ["working from home"]). Keep it minimal and concrete. These are AND-ed into every query.
- concepts: distinct angles / candidate ANSWERS to the research question. For EACH concept give:
    - any: 6-12 short alternative phrasings, reasons, synonyms, slang people actually tweet for this angle (mix single words and short 2-4 word phrases, e.g. "too busy", "lost touch", "forgot", "don't want to bother", "work got in the way"). This is where recall comes from.
    - hashtags: 0-3 relevant hashtags WITHOUT the # (e.g. "birthdayblues").
- exclude: a few words that signal NOISE / off-topic for this subject (e.g. "giveaway", "nft", "horoscope") to filter out with the - operator. Keep short.

Rules:
- The "any" variants must NOT need to repeat the anchor (the anchor is added separately).
- Cover a range of likely answers/reasons, one concept each.
- No long full sentences. No quotes in your strings (the system adds them).
- Avoid generic words that match everything.
Return ONLY the JSON.`;

function quoteIfMultiword(t: string): string {
  const s = t.trim().replace(/^["']|["']$/g, "");
  return /\s/.test(s) ? `"${s}"` : s;
}

function buildQuery(anchor: string[], concept: Concept, exclude: string[]): string {
  const anchorPart = anchor.map(quoteIfMultiword).join(" ");
  const orTerms = [
    ...(concept.any || []).map(quoteIfMultiword),
    ...(concept.hashtags || []).map((h) => `#${String(h).replace(/^#/, "").trim()}`).filter((h) => h.length > 1),
  ].filter(Boolean);
  const orPart = orTerms.length ? `(${orTerms.join(" OR ")})` : "";
  const exPart = (exclude || [])
    .map((e) => e.trim().replace(/^-/, ""))
    .filter(Boolean)
    .map((e) => `-${quoteIfMultiword(e)}`)
    .join(" ");
  return [anchorPart, orPart, exPart].filter(Boolean).join(" ").trim();
}

async function main() {
  if (!OPENAI_API_KEY) {
    process.stderr.write("Missing OPENAI_API_KEY in Twitter_insights/.env\n");
    process.exit(2);
  }
  if (!TOPIC) {
    process.stderr.write("Missing GEN_TOPIC\n");
    process.exit(2);
  }

  const client = new OpenAI({ apiKey: OPENAI_API_KEY });
  const user = `TOPIC: ${TOPIC}\nGOAL / RESEARCH QUESTION: ${GOAL || "(not specified)"}`;

  const response = await client.chat.completions.create({
    model: OPENAI_MODEL,
    temperature: 0.4,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: user },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "anchored", strict: true, schema: SCHEMA as unknown as Record<string, unknown> },
    },
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    process.stderr.write("Empty response from model\n");
    process.exit(1);
  }

  const parsed = JSON.parse(content) as { anchor: string[]; exclude: string[]; concepts: Concept[] };
  const anchor = (parsed.anchor || []).map((a) => a.trim()).filter(Boolean);
  const queries = Array.from(
    new Set((parsed.concepts || []).map((c) => buildQuery(anchor, c, parsed.exclude || [])).filter((q) => q.length >= 3))
  );

  process.stdout.write(JSON.stringify({ anchor, queries }));
}

main().catch((err) => {
  process.stderr.write(`Query generation failed: ${err?.message || err}\n`);
  process.exit(1);
});
