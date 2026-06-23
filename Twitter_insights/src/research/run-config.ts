/**
 * Shared run configuration + output paths for the research pipeline.
 */

import * as fs from "fs";
import path from "path";
import { FOLDER_DESTINATION } from "../constants";

export const RESEARCH_DIR = path.join(FOLDER_DESTINATION, "research");
export const RAW_DIR = path.join(RESEARCH_DIR, "raw");
export const RUN_CONFIG_PATH = path.join(RESEARCH_DIR, "_run.json");
export const DATASET_CSV = path.join(RESEARCH_DIR, "dataset.csv");
export const ANALYZED_JSON = path.join(RESEARCH_DIR, "analyzed.json");
export const ANALYZED_CSV = path.join(RESEARCH_DIR, "analyzed.csv");
export const META_JSON = path.join(RESEARCH_DIR, "meta.json");
export const EMBEDDINGS_JSON = path.join(RESEARCH_DIR, "embeddings.json");
export const INSIGHTS_JSON = path.join(RESEARCH_DIR, "insights.json");

export type RunQuery = { phrase: string; category?: string };

export type RunConfig = {
  topic: string;
  goal: string;
  queries: RunQuery[];
  lang: string;
  perQuery: number;
  searchTab: "LATEST" | "TOP";
  /** Core keyword(s) every query is anchored to (for expansion anchoring). */
  anchor?: string[];
  /** Search-time location filter, e.g. "London". Uses near:"..." within:. */
  location?: string;
  /** Radius in miles for the location filter (default 30). */
  within?: number;
};

export const DEFAULT_RUN: Omit<RunConfig, "queries" | "topic" | "goal"> = {
  lang: "en",
  perQuery: 30,
  searchTab: "LATEST",
};

export function readRunConfig(): RunConfig | null {
  const candidate = process.env.RUN_CONFIG || RUN_CONFIG_PATH;
  try {
    if (fs.existsSync(candidate)) {
      const parsed = JSON.parse(fs.readFileSync(candidate, "utf8"));
      if (parsed && Array.isArray(parsed.queries) && parsed.queries.length) {
        return {
          topic: parsed.topic || parsed.queries.map((q: RunQuery) => q.phrase).join(", "),
          goal: parsed.goal || "",
          queries: parsed.queries,
          lang: parsed.lang ?? DEFAULT_RUN.lang,
          perQuery: Number(parsed.perQuery) || DEFAULT_RUN.perQuery,
          searchTab: parsed.searchTab === "TOP" ? "TOP" : "LATEST",
          anchor: Array.isArray(parsed.anchor) ? parsed.anchor : [],
          location: typeof parsed.location === "string" ? parsed.location : "",
          within: Number(parsed.within) || 30,
        };
      }
    }
  } catch (err) {
    console.error("Failed to read run config:", err);
  }
  return null;
}

export function writeRunConfig(config: RunConfig) {
  fs.mkdirSync(RESEARCH_DIR, { recursive: true });
  fs.writeFileSync(RUN_CONFIG_PATH, JSON.stringify(config, null, 2));
}

export type RunMeta = {
  topic: string;
  goal: string;
  queries: RunQuery[];
  lang: string;
  perQuery: number;
  anchor?: string[];
  location?: string;
  within?: number;
  collectedAt?: string;
  analyzedAt?: string;
  totalCollected?: number;
  totalAnalyzed?: number;
  totalComments?: number;
  /** Tweets collected per query phrase (after any broadening retry). */
  queryYields?: Record<string, number>;
};

export function readMeta(): RunMeta | null {
  try {
    if (fs.existsSync(META_JSON)) return JSON.parse(fs.readFileSync(META_JSON, "utf8"));
  } catch {
    /* ignore */
  }
  return null;
}

export function writeMeta(patch: Partial<RunMeta>) {
  const existing = readMeta() || ({} as RunMeta);
  const merged = { ...existing, ...patch };
  fs.mkdirSync(RESEARCH_DIR, { recursive: true });
  fs.writeFileSync(META_JSON, JSON.stringify(merged, null, 2));
  return merged;
}
