/**
 * Research — merge & deduplicate per-query CSVs into one dataset keyed by id_str.
 */

import * as fs from "fs";
import path from "path";
import Papa from "papaparse";
import { RAW_DIR, DATASET_CSV as OUTPUT_PATH } from "./run-config";

export type MergeResult = {
  outputPath: string;
  uniqueCount: number;
  totalRows: number;
  duplicateCount: number;
};

type TweetRow = Record<string, string>;

function readCsv(filePath: string): TweetRow[] {
  const content = fs.readFileSync(filePath, "utf8");
  const parsed = Papa.parse<TweetRow>(content, { header: true, skipEmptyLines: true });
  return parsed.data.filter((row) => row && row.id_str);
}

function appendUnique(existing: string | undefined, value: string | undefined): string {
  const set = new Set(
    (existing ? existing.split(";") : []).map((v) => v.trim()).filter(Boolean)
  );
  if (value && value.trim()) set.add(value.trim());
  return Array.from(set).join("; ");
}

export function mergeRawTweets(): MergeResult {
  if (!fs.existsSync(RAW_DIR)) {
    throw new Error(`No raw data directory found at ${RAW_DIR}. Run the collector first.`);
  }

  const files = fs.readdirSync(RAW_DIR).filter((f) => f.endsWith(".csv") && !f.endsWith(".old.csv"));
  if (!files.length) {
    throw new Error(`No per-query CSV files found in ${RAW_DIR}. Run the collector first.`);
  }

  const byId = new Map<string, TweetRow>();
  let totalRows = 0;

  for (const file of files) {
    const rows = readCsv(path.join(RAW_DIR, file));
    for (const row of rows) {
      totalRows++;
      const id = row.id_str;
      const existing = byId.get(id);

      if (!existing) {
        byId.set(id, {
          ...row,
          matched_queries: row.source_query || "",
          matched_categories: row.category || "",
          match_count: "1",
        });
      } else {
        existing.matched_queries = appendUnique(existing.matched_queries, row.source_query);
        existing.matched_categories = appendUnique(existing.matched_categories, row.category);
        existing.match_count = String(
          existing.matched_queries.split(";").filter((v) => v.trim()).length
        );
      }
    }
  }

  const merged = Array.from(byId.values());
  merged.sort((a, b) => Number(b.match_count) - Number(a.match_count));

  const csv = Papa.unparse(merged, { quotes: true, skipEmptyLines: true });
  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, csv + "\r\n");

  return {
    outputPath: OUTPUT_PATH,
    uniqueCount: merged.length,
    totalRows,
    duplicateCount: totalRows - merged.length,
  };
}

if (require.main === module) {
  const result = mergeRawTweets();
  console.info(
    `Merged ${result.totalRows} raw rows → ${result.uniqueCount} unique tweets ` +
      `(${result.duplicateCount} duplicates collapsed).\nDataset: ${result.outputPath}`
  );
}
