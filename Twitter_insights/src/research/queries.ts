/**
 * Built-in birthday research catalog — used as a fallback when no run config
 * (user-supplied topic + queries) is present.
 */

export type ResearchCategory = "A" | "B" | "C" | "D" | "E";

export type ResearchQuery = {
  phrase: string;
  category: ResearchCategory;
};

export const CATEGORY_LABELS: Record<ResearchCategory, string> = {
  A: "Explicit Non-Celebration Signals",
  B: "Loneliness Signals",
  C: "Negative Emotion Signals",
  D: "Work & Responsibility Signals",
  E: "Aging Signals",
};

export const CATEGORY_PRIORITY: Record<ResearchCategory, number> = {
  A: 1,
  B: 2,
  C: 3,
  D: 4,
  E: 5,
};

export const RESEARCH_QUERIES: ResearchQuery[] = [
  { phrase: "didn't celebrate my birthday", category: "A" },
  { phrase: "did not celebrate my birthday", category: "A" },
  { phrase: "stopped celebrating my birthday", category: "A" },
  { phrase: "missed my birthday", category: "A" },
  { phrase: "forgot it was my birthday", category: "A" },
  { phrase: "didn't do anything for my birthday", category: "A" },
  { phrase: "don't celebrate birthdays anymore", category: "A" },
  { phrase: "spent my birthday alone", category: "B" },
  { phrase: "birthday lonely", category: "B" },
  { phrase: "birthday loneliness", category: "B" },
  { phrase: "nobody remembered my birthday", category: "B" },
  { phrase: "alone on my birthday", category: "B" },
  { phrase: "birthday sadness", category: "B" },
  { phrase: "birthday depression", category: "C" },
  { phrase: "birthday anxiety", category: "C" },
  { phrase: "birthday sucks", category: "C" },
  { phrase: "hate my birthday", category: "C" },
  { phrase: "sad on my birthday", category: "C" },
  { phrase: "birthday feels different", category: "C" },
  { phrase: "worked on my birthday", category: "D" },
  { phrase: "spent my birthday working", category: "D" },
  { phrase: "too busy for my birthday", category: "D" },
  { phrase: "birthday at work", category: "D" },
  { phrase: "turned 30 today", category: "E" },
  { phrase: "turned 40 today", category: "E" },
  { phrase: "turned 50 today", category: "E" },
  { phrase: "another birthday", category: "E" },
  { phrase: "another year older", category: "E" },
  { phrase: "just another birthday", category: "E" },
];

export const PRIORITIZED_QUERIES: ResearchQuery[] = [...RESEARCH_QUERIES].sort(
  (a, b) => CATEGORY_PRIORITY[a.category] - CATEGORY_PRIORITY[b.category]
);

/** Filesystem-safe slug for a phrase, used as the per-query CSV filename. */
export function querySlug(phrase: string): string {
  return phrase
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}
