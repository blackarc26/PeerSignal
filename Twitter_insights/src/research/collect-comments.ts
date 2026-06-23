/**
 * Research — reply/comment collector.
 *
 * For the top-N most-engaged tweets in the dataset, scrapes their replies
 * (crawl DETAIL mode), tags them is_comment, and merges them back into
 * dataset.csv so the analysis layer treats them like any other voice.
 *
 * Env: COMMENT_TOP (default 15), COMMENT_PER (replies per tweet, default 15),
 *      DELAY_BETWEEN_QUERIES_SECONDS.
 *
 * Run:  npx tsx src/research/collect-comments.ts
 */

import * as fs from "fs";
import path from "path";
import chalk from "chalk";
import Papa from "papaparse";
import { crawl } from "../crawl";
import { ACCESS_TOKEN } from "../env";
import { DATASET_CSV, RESEARCH_DIR, readRunConfig, writeMeta, readMeta } from "./run-config";

const TOP = Number(process.env.COMMENT_TOP || 15);
const PER = Number(process.env.COMMENT_PER || 15);
const COMMENTS_DIR = path.join(RESEARCH_DIR, "raw-comments");

type Row = Record<string, string>;

function readCsv(p: string): Row[] {
  if (!fs.existsSync(p)) return [];
  const parsed = Papa.parse<Row>(fs.readFileSync(p, "utf8"), { header: true, skipEmptyLines: true });
  return parsed.data.filter((r) => r && r.id_str);
}

const engagement = (r: Row) =>
  (Number(r.favorite_count) || 0) + (Number(r.reply_count) || 0) + (Number(r.retweet_count) || 0) + (Number(r.quote_count) || 0);

async function main() {
  if (!ACCESS_TOKEN) {
    console.error(chalk.red("Missing DEV_ACCESS_TOKEN."));
    process.exit(1);
  }
  const tweets = readCsv(DATASET_CSV);
  if (!tweets.length) {
    console.info("No dataset to read comments from.");
    return;
  }

  const run = readRunConfig();
  const targets = tweets
    .filter((t) => t.tweet_url && t.id_str)
    .sort((a, b) => engagement(b) - engagement(a))
    .slice(0, TOP);

  fs.rmSync(COMMENTS_DIR, { recursive: true, force: true });
  fs.mkdirSync(COMMENTS_DIR, { recursive: true });

  const delayBetween = Number(process.env.DELAY_BETWEEN_QUERIES_SECONDS ?? 12);
  const sleep = (s: number) => new Promise((r) => setTimeout(r, s * 1000));

  console.info(chalk.bold.cyan(`\nReply Collector — top ${targets.length} tweets · up to ${PER} replies each\n`));

  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    console.info(chalk.bold.blue(`\n[reply ${i + 1}/${targets.length}] @${t.username} (${engagement(t)} eng)`));
    try {
      await crawl({
        ACCESS_TOKEN,
        TWEET_THREAD_URL: t.tweet_url,
        TARGET_TWEET_COUNT: PER,
        OUTPUT_FILENAME: path.join("research", "raw-comments", `${t.id_str}.csv`),
        DELAY_EACH_TWEET_SECONDS: 0,
        DELAY_EVERY_100_TWEETS_SECONDS: 5,
        CSV_INSERT_MODE: "REPLACE",
        EXTRA_COLUMNS: { source_query: "comments", category: "comment", is_comment: "1", parent_id: t.id_str },
      });
    } catch (e) {
      console.error(chalk.red(`  reply scrape failed: ${e instanceof Error ? e.message : e}`));
    }
    if (i < targets.length - 1 && delayBetween > 0) await sleep(delayBetween + Math.floor(Math.random() * 5));
  }

  // Merge all reply CSVs, dedupe, and append unseen ones to the dataset.
  const existingIds = new Set(tweets.map((t) => t.id_str));
  const commentRows: Row[] = [];
  const seen = new Set<string>();
  for (const f of fs.existsSync(COMMENTS_DIR) ? fs.readdirSync(COMMENTS_DIR) : []) {
    if (!f.endsWith(".csv")) continue;
    for (const r of readCsv(path.join(COMMENTS_DIR, f))) {
      if (existingIds.has(r.id_str) || seen.has(r.id_str)) continue;
      seen.add(r.id_str);
      commentRows.push(r);
    }
  }

  if (!commentRows.length) {
    console.info(chalk.yellow("No replies collected."));
    return;
  }

  // Unify columns across tweets + comments and rewrite the dataset.
  const all = [...tweets.map((t) => ({ is_comment: "", parent_id: "", ...t })), ...commentRows];
  const fields = Array.from(new Set(all.flatMap((r) => Object.keys(r))));
  const csv = Papa.unparse({ fields, data: all.map((r) => fields.map((f) => r[f] ?? "")) }, { quotes: true });
  fs.writeFileSync(DATASET_CSV, csv + "\r\n");

  const meta = readMeta();
  writeMeta({ totalComments: commentRows.length, totalCollected: (meta?.totalCollected || tweets.length) + commentRows.length });
  console.info(chalk.bold.green(`\nReplies merged: +${commentRows.length} comments across ${targets.length} threads.\n`));
}

main();
