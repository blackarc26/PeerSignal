/**
 * Research — multi-query collector. Driven by a run config (topic + queries).
 *
 * Queries are treated as raw Twitter search strings (operators like OR, #tags,
 * -filter:retweets are honored). Low-yield queries are auto-broadened and
 * retried. Per-query yields are recorded to meta.json.
 *
 * Env: RUN_CONFIG, APPEND_RUN=1 (snowball pass), DELAY_BETWEEN_QUERIES_SECONDS,
 *      MIN_YIELD, TARGET_PER_QUERY, LANG_FILTER.
 */

import * as fs from "fs";
import path from "path";
import chalk from "chalk";
import Papa from "papaparse";
import { crawl } from "../crawl";
import { ACCESS_TOKEN } from "../env";
import { PRIORITIZED_QUERIES, querySlug } from "./queries";
import { mergeRawTweets } from "./merge";
import { RAW_DIR, readMeta, readRunConfig, writeMeta, type RunConfig, type RunQuery } from "./run-config";

const APPEND = process.env.APPEND_RUN === "1";
const MIN_YIELD = Number(process.env.MIN_YIELD ?? 5);

function resolveRun(): RunConfig {
  const fromConfig = readRunConfig();
  if (fromConfig) return fromConfig;

  return {
    topic: "Why people stop celebrating birthdays",
    goal: "Understand the emotions and root causes behind people no longer celebrating their birthdays",
    queries: PRIORITIZED_QUERIES.map((q) => ({ phrase: q.phrase, category: q.category })),
    lang: process.env.LANG_FILTER ?? "en",
    perQuery: Number(process.env.TARGET_PER_QUERY) || 30,
    searchTab: "LATEST",
  };
}

/** Append quality / language / location operators to a raw query (idempotent). */
function buildSearchKeywords(phrase: string, run: RunConfig): string {
  let q = phrase.trim();
  if (!/-filter:retweets/.test(q)) q += " -filter:retweets";
  if (run.lang && !/\blang:/.test(q)) q += ` lang:${run.lang}`;
  if (run.location && run.location.trim() && !/\bnear:/.test(q)) {
    q += ` near:"${run.location.trim()}" within:${run.within || 30}mi`;
  }
  return q;
}

function countRows(absPath: string): number {
  if (!fs.existsSync(absPath)) return 0;
  try {
    const parsed = Papa.parse<Record<string, string>>(fs.readFileSync(absPath, "utf8"), {
      header: true,
      skipEmptyLines: true,
    });
    return parsed.data.filter((r) => r && r.id_str).length;
  } catch {
    return 0;
  }
}

async function main() {
  if (!ACCESS_TOKEN) {
    console.error(chalk.red("Missing DEV_ACCESS_TOKEN. Add your Twitter/X auth_token to .env."));
    process.exit(1);
  }

  const run = resolveRun();

  if (!APPEND) {
    fs.rmSync(RAW_DIR, { recursive: true, force: true });
    fs.mkdirSync(RAW_DIR, { recursive: true });
    writeMeta({
      topic: run.topic,
      goal: run.goal,
      queries: run.queries,
      lang: run.lang,
      perQuery: run.perQuery,
      anchor: run.anchor || [],
      location: run.location || "",
      within: run.within || 30,
    });
  } else {
    fs.mkdirSync(RAW_DIR, { recursive: true });
  }

  const delayBetween = Number(process.env.DELAY_BETWEEN_QUERIES_SECONDS ?? 20);
  const delayEachTweet = Number(process.env.DELAY_EACH_TWEET_SECONDS ?? 1.5);
  const delayPer100 = Number(process.env.DELAY_EVERY_100_TWEETS_SECONDS ?? 12);
  const sleep = (s: number) => new Promise((r) => setTimeout(r, s * 1000));

  console.info(
    chalk.bold.cyan(
      `\nResearch Collector${APPEND ? " (expansion pass)" : ""}\ntopic: ${run.topic}\n${run.queries.length} queries · target ${run.perQuery}/query · lang:${run.lang || "any"}\n`
    )
  );

  const yields: Record<string, number> = {};

  async function runQuery(query: RunQuery, slug: string, keywords: string) {
    await crawl({
      ACCESS_TOKEN,
      SEARCH_KEYWORDS: keywords,
      TARGET_TWEET_COUNT: run.perQuery,
      OUTPUT_FILENAME: path.join("research", "raw", `${slug}.csv`),
      SEARCH_TAB: run.searchTab,
      DELAY_EACH_TWEET_SECONDS: delayEachTweet,
      DELAY_EVERY_100_TWEETS_SECONDS: delayPer100,
      CSV_INSERT_MODE: "REPLACE",
      EXTRA_COLUMNS: { source_query: query.phrase, category: query.category || "" },
    });
  }

  for (let i = 0; i < run.queries.length; i++) {
    const query = run.queries[i];
    const slug = querySlug(query.phrase) || `query_${i + 1}`;
    const rawFile = path.join(RAW_DIR, `${slug}.csv`);

    console.info(chalk.bold.blue(`\n[${i + 1}/${run.queries.length}]  ${query.phrase}`));

    try {
      await runQuery(query, slug, buildSearchKeywords(query.phrase, run));
      let got = countRows(rawFile);

      // Yield-aware fallback: too few tweets -> broaden (drop -filter:retweets & lang) and retry once.
      if (got < MIN_YIELD) {
        console.info(chalk.yellow(`  Only ${got} tweets — broadening and retrying...`));
        await runQuery(query, slug, query.phrase.trim());
        got = countRows(rawFile);
      }

      yields[query.phrase] = got;
      console.info(chalk.gray(`  → ${got} tweets`));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(chalk.red(`  Query failed: ${message}`));
      yields[query.phrase] = 0;
    }

    if (i < run.queries.length - 1 && delayBetween > 0) {
      const wait = delayBetween + Math.floor(Math.random() * 8);
      console.info(chalk.gray(`  ...pausing ${wait}s before next query`));
      await sleep(wait);
    }
  }

  console.info(chalk.bold.cyan("\nMerging per-query results...\n"));

  let merged;
  try {
    merged = mergeRawTweets();
  } catch {
    writeMeta({ collectedAt: new Date().toISOString(), totalCollected: 0, queryYields: yields });
    console.error(
      chalk.red(
        "RATE_LIMITED: No tweets collected — X likely rate-limited/blocked the search. " +
          "Wait a few minutes, run fewer queries, or increase DELAY_BETWEEN_QUERIES_SECONDS, then retry."
      )
    );
    process.exit(3);
  }

  const mergedYields = APPEND ? { ...(readMeta()?.queryYields || {}), ...yields } : yields;
  writeMeta({ collectedAt: new Date().toISOString(), totalCollected: merged.uniqueCount, queryYields: mergedYields });

  const found = Object.values(yields).filter((n) => n > 0).length;
  console.info(
    chalk.bold.green(
      `\nDone. ${found}/${run.queries.length} queries returned tweets.\n` +
        `Dataset: ${merged.outputPath}\n  ${merged.uniqueCount} unique tweets (from ${merged.totalRows} rows, ${merged.duplicateCount} dupes collapsed).\n`
    )
  );
}

main();
