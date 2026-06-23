/**
 * Vite dev-server plugin that re-connects this dashboard to the
 * Twitter_insights scraper + GPT pipeline (replacing Supabase).
 *
 * Exposes, during `npm run dev`:
 *   GET  /api/tweets                 -> analyzed tweets mapped to the dashboard's Tweet shape
 *   POST /api/research/generate      -> GPT-generated candidate queries from {topic, goal}
 *   POST /api/research/start         -> spawn collect + analyze for {topic, goal, queries}
 *   GET  /api/research/status?id=    -> live job progress
 *
 * The scraper/analysis run as child processes in ../Twitter_insights, exactly
 * like the original pipeline.
 */

import type { Plugin } from "vite";
import type { IncomingMessage, ServerResponse } from "node:http";
import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, Table, TableRow, TableCell, WidthType, BorderStyle } from "docx";

const ROOT = process.cwd();
const HARVEST = path.resolve(ROOT, "Twitter_insights");
const RESEARCH_DIR = path.join(HARVEST, "tweets-data", "research");
const ANALYZED_JSON = path.join(RESEARCH_DIR, "analyzed.json");
const META_JSON = path.join(RESEARCH_DIR, "meta.json");
const INSIGHTS_JSON = path.join(RESEARCH_DIR, "insights.json");
const RUN_CONFIG_PATH = path.join(RESEARCH_DIR, "_run.json");
const SESSIONS_DIR = path.join(HARVEST, "tweets-data", "sessions");
const SESSION_FILES = ["meta.json", "analyzed.json", "insights.json"];

/** Snapshot the current run as a session and keep the last 10. */
function snapshotSession() {
  try {
    if (!fs.existsSync(ANALYZED_JSON)) return;
    const meta = fs.existsSync(META_JSON) ? JSON.parse(fs.readFileSync(META_JSON, "utf8")) : {};
    const ana = JSON.parse(fs.readFileSync(ANALYZED_JSON, "utf8"));
    if (!Array.isArray(ana) || !ana.length) return;
    const totalRelevant = ana.filter((r) => r.analysis?.relevant).length;
    const totalComments = ana.filter((r) => r.is_comment === "1").length;
    const id = Date.now().toString(36);
    const dir = path.join(SESSIONS_DIR, id);
    fs.mkdirSync(dir, { recursive: true });
    for (const f of SESSION_FILES) {
      const src = path.join(RESEARCH_DIR, f);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dir, f));
    }
    const indexP = path.join(SESSIONS_DIR, "index.json");
    let index: any[] = [];
    try { if (fs.existsSync(indexP)) index = JSON.parse(fs.readFileSync(indexP, "utf8")); } catch { index = []; }
    index.unshift({ id, topic: meta.topic || "Research", goal: meta.goal || "", date: new Date().toISOString(), totalRelevant, totalComments });
    for (const old of index.slice(10)) { try { fs.rmSync(path.join(SESSIONS_DIR, old.id), { recursive: true, force: true }); } catch { /* ignore */ } }
    fs.writeFileSync(indexP, JSON.stringify(index.slice(0, 10), null, 2));
  } catch { /* best-effort */ }
}

function loadSession(id: string): boolean {
  const dir = path.join(SESSIONS_DIR, id.replace(/[^a-z0-9]/gi, ""));
  if (!fs.existsSync(dir)) return false;
  for (const f of SESSION_FILES) {
    const src = path.join(dir, f);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(RESEARCH_DIR, f));
  }
  return true;
}

type Phase = "queued" | "collecting" | "comments" | "analyzing" | "done" | "error";
type QueryProgress = { label: string; status: "pending" | "running" | "done"; count: number };
type Job = {
  id: string;
  topic: string;
  goal: string;
  phase: Phase;
  message: string;
  collected: number;
  comments: number;
  analyzed: number;
  total: number;
  queryProgress: QueryProgress[];
  error?: string;
};
const jobs = new Map<string, Job>();

/** Human-readable label from an operator query string (for the tracker). */
function queryLabel(q: string): string {
  const cleaned = q
    .replace(/-filter:\S+/g, "")
    .replace(/\blang:\S+/g, "")
    .replace(/\bnear:"[^"]*"/g, "")
    .replace(/\bwithin:\S+/g, "")
    .replace(/-\S+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.length > 60 ? cleaned.slice(0, 60) + "…" : cleaned;
}

// --- helpers ---------------------------------------------------------------
function sendJson(res: ServerResponse, code: number, body: unknown) {
  const json = JSON.stringify(body);
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json");
  res.end(json);
}

function readBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
  });
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Map the pipeline's analyzed.json into the dashboard's Tweet[] shape. */
function loadTweets(): any[] {
  if (!fs.existsSync(ANALYZED_JSON)) return [];
  let rows: any[];
  try {
    rows = JSON.parse(fs.readFileSync(ANALYZED_JSON, "utf8"));
  } catch {
    return [];
  }
  if (!Array.isArray(rows)) return [];

  return rows
    // Surface on-topic tweets (commentary included); first-person is an optional filter.
    .filter((r) => r.analysis?.relevant)
    .map((r) => {
      const a = r.analysis || {};
      const engagement =
        num(r.favorite_count) + num(r.reply_count) + num(r.retweet_count) + num(r.quote_count);
      return {
        id: r.id_str || r.id || "",
        username: r.username || "",
        full_text: r.full_text || "",
        created_at: r.created_at || "",
        location: r.location || null,
        in_reply_to_screen_name: r.in_reply_to_screen_name || null,
        image_url: r.image_url || null,
        tweet_url: r.tweet_url || null,
        engagement,
        semantic_score: typeof r.semantic_score === "number" ? r.semantic_score : 0,
        extra_columns: {
          // `topic` drives KeywordBreakdown — use the per-tweet source query.
          topic: r.source_query || "",
          source_query: r.source_query || "",
          category: r.category || "",
          emotion: a.emotion || "",
          sentiment: a.sentiment || "",
          theme: a.theme || "",
          semantic_score: typeof r.semantic_score === "number" ? r.semantic_score.toFixed(3) : "",
        } as Record<string, string>,
      };
    })
    // Most semantically on-topic first.
    .sort((x, y) => y.semantic_score - x.semantic_score);
}

/** Full analyzed tweets + ranked reasons + keyword groups + locations. */
function loadInsights() {
  let rows: any[] = [];
  try {
    if (fs.existsSync(ANALYZED_JSON)) rows = JSON.parse(fs.readFileSync(ANALYZED_JSON, "utf8"));
  } catch {
    rows = [];
  }
  let insights: { reasons: any[]; keywordGroups: any[]; locations: any[] } = {
    reasons: [],
    keywordGroups: [],
    locations: [],
  };
  try {
    if (fs.existsSync(INSIGHTS_JSON)) insights = { ...insights, ...JSON.parse(fs.readFileSync(INSIGHTS_JSON, "utf8")) };
  } catch {
    /* ignore */
  }

  // map each tweet to its canonical reason category
  const reasonOf: Record<string, string> = {};
  for (const r of insights.reasons || []) for (const id of r.tweetIds || []) reasonOf[id] = r.category;

  const tweets = (Array.isArray(rows) ? rows : [])
    .filter((r) => r.analysis?.relevant)
    .map((r) => {
      const a = r.analysis || {};
      return {
        id: r.id_str || "",
        username: r.username || "",
        full_text: r.full_text || "",
        created_at: r.created_at || "",
        location: r.location || null,
        in_reply_to_screen_name: r.in_reply_to_screen_name || null,
        tweet_url: r.tweet_url || null,
        engagement: num(r.favorite_count) + num(r.reply_count) + num(r.retweet_count) + num(r.quote_count),
        source_query: r.source_query || "",
        reasonCategory: reasonOf[r.id_str] || "",
        isComment: r.is_comment === "1",
        personalExperience: !!a.personal_experience,
        analysis: {
          reason: a.reason || "",
          emotion: a.emotion || "unknown",
          sentiment: a.sentiment || "neutral",
          intensity: typeof a.intensity === "number" ? a.intensity : 0,
          theme: a.theme || "",
          insight: a.insight || "",
          impact: a.impact || "",
          opportunity: a.opportunity || "",
          confidence: typeof a.confidence === "number" ? a.confidence : 0,
          follow_up_question: a.follow_up_question || "",
          key_phrases: Array.isArray(a.key_phrases) ? a.key_phrases : [],
        },
      };
    });

  return {
    tweets,
    reasons: insights.reasons || [],
    keywordGroups: insights.keywordGroups || [],
    locations: insights.locations || [],
  };
}

function spawnScript(args: string[], env: NodeJS.ProcessEnv, onLine: (l: string) => void): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn("npx", args, { cwd: HARVEST, env });
    const handle = (buf: Buffer) =>
      buf
        .toString()
        .split(/\r?\n/)
        .forEach((l) => l.trim() && onLine(l));
    child.stdout.on("data", handle);
    child.stderr.on("data", handle);
    child.on("close", (code) => resolve(code ?? 0));
    child.on("error", () => resolve(1));
  });
}

function generateQueries(topic: string, goal: string): Promise<{ anchor: string[]; queries: string[] }> {
  return new Promise((resolve, reject) => {
    const child = spawn("npx", ["tsx", "src/research/generate-queries.ts"], {
      cwd: HARVEST,
      env: { ...process.env, GEN_TOPIC: topic, GEN_GOAL: goal },
    });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d.toString()));
    child.stderr.on("data", (d) => (err += d.toString()));
    child.on("close", (code) => {
      if (code !== 0) return reject(new Error(err.trim() || `exited ${code}`));
      try {
        const parsed = JSON.parse(out.trim());
        const queries = Array.isArray(parsed) ? parsed : parsed.queries;
        const anchor = Array.isArray(parsed?.anchor) ? parsed.anchor : [];
        if (Array.isArray(queries)) resolve({ anchor, queries });
        else reject(new Error("Unexpected query output"));
      } catch {
        reject(new Error(`Could not parse queries: ${out.slice(0, 200)}`));
      }
    });
    child.on("error", reject);
  });
}

/** Spawn a script and resolve its raw STDOUT. */
function runCapture(args: string[], env: NodeJS.ProcessEnv): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("npx", args, { cwd: HARVEST, env });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d.toString()));
    child.stderr.on("data", (d) => (err += d.toString()));
    child.on("close", (code) => (code === 0 ? resolve(out) : reject(new Error(err.trim() || `exited ${code}`))));
    child.on("error", reject);
  });
}

const CYAN = "0E7490";
const MUTED = "6B7280";
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

function P(text: string, opts: { bold?: boolean; size?: number; color?: string; italics?: boolean; spacing?: number } = {}) {
  return new Paragraph({
    spacing: { after: opts.spacing ?? 120 },
    children: [new TextRun({ text, bold: opts.bold, size: opts.size ?? 22, color: opts.color, italics: opts.italics })],
  });
}
function H(text: string) {
  return new Paragraph({ heading: HeadingLevel.HEADING_2, spacing: { before: 160, after: 60 }, children: [new TextRun({ text, bold: true })] });
}
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const NO_BORDERS = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER, insideHorizontal: NO_BORDER, insideVertical: NO_BORDER };

/** A horizontal bar chart rendered as shaded table cells (renders in Word). */
function barChart(items: { label: string; pct: number; count: number }[], color: string): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  for (const it of items) {
    const pct = Math.max(1, Math.min(100, Math.round(it.pct || 0)));
    out.push(new Paragraph({ spacing: { before: 90, after: 20 }, children: [
      new TextRun({ text: `${it.label}  `, bold: true, size: 20 }),
      new TextRun({ text: `${it.pct}% (${it.count})`, color: MUTED, size: 18 }),
    ] }));
    const cells = [new TableCell({ width: { size: pct, type: WidthType.PERCENTAGE }, shading: { fill: color }, children: [new Paragraph({ children: [new TextRun({ text: "", size: 16 })] })] })];
    if (pct < 100) cells.push(new TableCell({ width: { size: 100 - pct, type: WidthType.PERCENTAGE }, children: [new Paragraph("")] }));
    out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, borders: NO_BORDERS, rows: [new TableRow({ children: cells })] }));
  }
  return out;
}

/** Build the .docx report from the synthesized data, varying by report type. */
async function buildReport(data: any, type: string): Promise<Buffer> {
  const m = data.meta || {};
  const b = data.body || {};
  const kids: (Paragraph | Table)[] = [];

  const TITLES: Record<string, string> = { facts: "Facts & Figures", brief: "Quick Brief", exec: "Executive Summary", full: "Research Report" };
  const isFacts = type === "facts", isBrief = type === "brief", isExec = type === "exec";

  kids.push(new Paragraph({ heading: HeadingLevel.TITLE, spacing: { after: 60 }, children: [new TextRun({ text: m.topic || "Research Report", bold: true })] }));
  kids.push(new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: `PeerSignal · ${TITLES[type] || "Report"} · ${new Date().toISOString().slice(0, 10)}`, color: MUTED, size: 18 })] }));

  if (m.goal) { kids.push(H("Research question")); kids.push(P(m.goal)); }

  kids.push(H("Overview"));
  kids.push(P(`${m.totalRelevant || 0} relevant posts analyzed${m.totalComments ? ` (incl. ${m.totalComments} replies)` : ""}${m.location ? ` · location: ${m.location}` : ""} · ${m.dateRange || "n/a"}.`));
  if (b.summary) kids.push(P(b.summary));

  // Top reasons chart
  kids.push(H("Top reasons (the answers)"));
  const reasonItems = (m.reasons || []).map((r: any) => ({ label: r.category, pct: r.pct, count: r.count }));
  kids.push(...barChart(isBrief ? reasonItems.slice(0, 5) : reasonItems, CYAN));

  // Findings
  if ((b.findings || []).length) {
    kids.push(H("Key findings"));
    for (const f of b.findings) { kids.push(P(f.title, { bold: true, spacing: 30 })); kids.push(P(f.detail)); }
  }

  // Facts (emphasized in facts/full)
  if ((b.facts || []).length && !isExec) {
    kids.push(H(isFacts ? "Facts & figures" : "Notable facts"));
    for (const f of b.facts) kids.push(new Paragraph({ bullet: { level: 0 }, spacing: { after: 50 }, children: [new TextRun({ text: f, size: 22 })] }));
  }

  // Emotional tone chart (facts/full)
  if ((isFacts || type === "full") && (m.emotions || []).length) {
    kids.push(H("Emotional tone"));
    kids.push(...barChart(m.emotions.map((e: any) => ({ label: cap(e.key), pct: e.pct, count: e.count })), "A855F7"));
  }

  // Facts-only extras: sentiment, locations, top accounts, keywords
  if (isFacts) {
    if ((m.sentiments || []).length) {
      kids.push(H("Sentiment"));
      kids.push(P((m.sentiments).map((s: any) => `${cap(s.key)} ${s.pct}%`).join("  ·  ")));
    }
    if ((m.locations || []).length) {
      kids.push(H("By location"));
      kids.push(P((m.locations).map((l: any) => `${l.location} (${l.count})`).join("  ·  ")));
    }
    if ((m.topAccounts || []).length) {
      kids.push(H("Most-engaged accounts"));
      kids.push(P((m.topAccounts).map((a: any) => `@${a.username} (${a.eng})`).join("  ·  ")));
    }
    if ((m.keywordGroups || []).length) {
      kids.push(H("Recurring language"));
      kids.push(P((m.keywordGroups).map((g: any) => `${g.label} (${g.count})`).join("  ·  ")));
    }
  }

  // Voices
  if ((m.quotes || []).length && !isBrief) {
    kids.push(H("Representative voices"));
    const qs = isExec ? m.quotes.slice(0, 4) : m.quotes;
    for (const q of qs) kids.push(new Paragraph({ spacing: { after: 90 }, children: [
      new TextRun({ text: `“${q.text}”`, italics: true, size: 22 }),
      new TextRun({ text: `  — @${q.username}${q.date ? `, ${q.date}` : ""}${q.reason ? ` (${q.reason})` : ""}`, color: MUTED, size: 18 }),
    ] }));
  } else if (isBrief && (m.quotes || []).length) {
    kids.push(H("Voices"));
    for (const q of m.quotes.slice(0, 3)) kids.push(P(`“${q.text}” — @${q.username}`, { italics: true, size: 20 }));
  }

  // Recommendations
  if ((b.recommendations || []).length) {
    kids.push(H("Recommendations"));
    for (const r of b.recommendations) kids.push(new Paragraph({ bullet: { level: 0 }, spacing: { after: 50 }, children: [new TextRun({ text: r, size: 22 })] }));
  }

  kids.push(new Paragraph({ spacing: { before: 240 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: "Generated by PeerSignal — discover what people really think", color: MUTED, size: 16 })] }));

  const doc = new Document({ sections: [{ children: kids }] });
  return Packer.toBuffer(doc);
}

/** Spawn a script whose STDOUT is a JSON array of query strings. */
function runQueryScript(args: string[], env: NodeJS.ProcessEnv): Promise<string[]> {
  return new Promise((resolve) => {
    const child = spawn("npx", args, { cwd: HARVEST, env });
    let out = "";
    child.stdout.on("data", (d) => (out += d.toString()));
    child.on("close", () => {
      try {
        const p = JSON.parse(out.trim() || "[]");
        resolve(Array.isArray(p) ? p : []);
      } catch {
        resolve([]);
      }
    });
    child.on("error", () => resolve([]));
  });
}

type RunOpts = {
  lang: string;
  searchTab: "LATEST" | "TOP";
  delayBetween: number;
  expand: boolean;
  anchor: string[];
  location: string;
  within: number;
  comments: boolean;
  commentTop: number;
};

function startRun(topic: string, goal: string, queries: string[], perQuery: number, opts: RunOpts): Job {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const job: Job = {
    id,
    topic,
    goal,
    phase: "queued",
    message: "Starting…",
    collected: 0,
    comments: 0,
    analyzed: 0,
    total: queries.length,
    queryProgress: queries.map((q) => ({ label: queryLabel(q), status: "pending" as const, count: 0 })),
  };
  jobs.set(id, job);

  fs.mkdirSync(RESEARCH_DIR, { recursive: true });
  fs.writeFileSync(
    RUN_CONFIG_PATH,
    JSON.stringify(
      {
        topic,
        goal,
        queries: queries.map((phrase) => ({ phrase })),
        lang: opts.lang,
        perQuery,
        searchTab: opts.searchTab,
        anchor: opts.anchor,
        location: opts.location,
        within: opts.within,
      },
      null,
      2
    )
  );
  if (fs.existsSync(ANALYZED_JSON)) fs.rmSync(ANALYZED_JSON, { force: true });

  // Run the browser hidden (no Chrome popup) and pass pacing through.
  const collectEnv = { ...process.env, DELAY_BETWEEN_QUERIES_SECONDS: String(opts.delayBetween), HEADLESS_MODE: "true" };

  const analyze = (msg: string) =>
    spawnScript(["tsx", "src/research/analyze.ts"], { ...process.env }, (l) => {
      const m = l.match(/\.\.\.(\d+)\/(\d+) analyzed/);
      if (m) {
        job.analyzed = Number(m[1]);
        job.message = `${msg} ${m[1]}/${m[2]}…`;
      }
      if (/Missing OPENAI_API_KEY/.test(l)) job.error = "Missing OPENAI_API_KEY in Twitter_insights/.env";
    });

  void (async () => {
    try {
      job.phase = "collecting";
      job.message = "Scraping tweets from X…";
      let rateLimited = false;
      const code1 = await spawnScript(["tsx", "src/research/collect.ts"], collectEnv, (l) => {
        const m = l.match(/\[(\d+)\/(\d+)\]\s+(.+)/);
        if (m && job.phase === "collecting") {
          job.message = `Scraping query ${m[1]}/${m[2]}…`;
          const idx = Number(m[1]) - 1;
          if (job.queryProgress[idx]) job.queryProgress[idx].status = "running";
        }
        const got = l.match(/→\s*(\d+) tweets/);
        if (got) {
          const running = job.queryProgress.find((q) => q.status === "running");
          if (running) { running.status = "done"; running.count = Number(got[1]); }
        }
        const u = l.match(/(\d+) unique tweets/);
        if (u) job.collected = Number(u[1]);
        if (/RATE_LIMITED|rate limit/i.test(l)) rateLimited = true;
      });
      job.queryProgress.forEach((q) => { if (q.status === "running") q.status = "done"; });
      if (code1 !== 0)
        throw new Error(
          rateLimited || job.collected === 0
            ? "X rate-limited the search and returned no tweets. Wait a few minutes, then retry (fewer queries helps)."
            : "Scraping failed. Check the auth token in Twitter_insights/.env."
        );

      job.phase = "analyzing";
      job.message = "Analyzing with GPT…";
      const code2 = await analyze("Analyzing");
      if (code2 !== 0) throw new Error(job.error || "GPT analysis failed.");

      let extra = false;

      // Snowball expansion: derive new queries from what round 1 surfaced.
      if (opts.expand) {
        try {
          job.phase = "collecting";
          job.message = "Finding related tweets…";
          const expQueries = await runQueryScript(["tsx", "src/research/expand.ts"], { ...process.env });
          if (expQueries.length) {
            const base = JSON.parse(fs.readFileSync(RUN_CONFIG_PATH, "utf8"));
            const expandPath = path.join(RESEARCH_DIR, "_expand.json");
            fs.writeFileSync(expandPath, JSON.stringify({ ...base, queries: expQueries.map((p) => ({ phrase: p })) }, null, 2));
            job.message = `Expanding search (${expQueries.length} related queries)…`;
            await spawnScript(["tsx", "src/research/collect.ts"], { ...collectEnv, RUN_CONFIG: expandPath, APPEND_RUN: "1" }, (l) => {
              const u = l.match(/(\d+) unique tweets/);
              if (u) job.collected = Number(u[1]);
            });
            extra = true;
          }
        } catch { /* best-effort */ }
      }

      // Replies / comments for the most-engaged tweets.
      if (opts.comments) {
        try {
          job.phase = "comments";
          job.message = "Reading replies on top tweets…";
          await spawnScript(["tsx", "src/research/collect-comments.ts"], { ...collectEnv, COMMENT_TOP: String(opts.commentTop) }, (l) => {
            const m = l.match(/\[reply (\d+)\/(\d+)\]/);
            if (m) job.message = `Reading replies ${m[1]}/${m[2]}…`;
            const c = l.match(/\+(\d+) comments/);
            if (c) job.comments = Number(c[1]);
          });
          extra = true;
        } catch { /* best-effort */ }
      }

      // Analyze anything new (expansion tweets + replies).
      if (extra) {
        job.phase = "analyzing";
        job.message = "Analyzing replies & related…";
        await analyze("Analyzing");
      }

      // Build the insight layer (ranked reasons / keyword groups).
      job.message = "Building insights…";
      await spawnScript(["tsx", "src/research/cluster.ts"], { ...process.env }, () => {});

      // Save this run as a revisitable session (keep last 10).
      snapshotSession();

      job.phase = "done";
      job.message = "Research complete";
    } catch (e) {
      job.phase = "error";
      job.error = e instanceof Error ? e.message : String(e);
      job.message = job.error;
    }
  })();

  return job;
}

// --- plugin ----------------------------------------------------------------
export function researchApi(): Plugin {
  return {
    name: "research-api",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = req.url || "";
        if (!url.startsWith("/api/")) return next();

        try {
          if (url.startsWith("/api/tweets")) {
            return sendJson(res, 200, loadTweets());
          }

          if (url.startsWith("/api/insights")) {
            return sendJson(res, 200, loadInsights());
          }

          if (url.startsWith("/api/research/report")) {
            const t = (new URL(url, "http://x").searchParams.get("type") || "full").toLowerCase();
            const type = ["facts", "brief", "exec", "full"].includes(t) ? t : "full";
            const out = await runCapture(["tsx", "src/research/report.ts"], { ...process.env, REPORT_TYPE: type });
            const buf = await buildReport(JSON.parse(out), type);
            res.statusCode = 200;
            res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
            res.setHeader("Content-Disposition", `attachment; filename="PeerSignal-${type}-report.docx"`);
            res.end(buf);
            return;
          }

          if (url.startsWith("/api/sessions/load") && req.method === "POST") {
            const { id } = await readBody(req);
            if (!id || !loadSession(String(id))) return sendJson(res, 404, { error: "Session not found" });
            return sendJson(res, 200, { ok: true });
          }

          if (url.startsWith("/api/sessions")) {
            const indexP = path.join(SESSIONS_DIR, "index.json");
            try {
              return sendJson(res, 200, fs.existsSync(indexP) ? JSON.parse(fs.readFileSync(indexP, "utf8")) : []);
            } catch {
              return sendJson(res, 200, []);
            }
          }

          if (url.startsWith("/api/meta")) {
            try {
              const meta = fs.existsSync(META_JSON) ? JSON.parse(fs.readFileSync(META_JSON, "utf8")) : null;
              return sendJson(res, 200, meta || {});
            } catch {
              return sendJson(res, 200, {});
            }
          }

          if (url.startsWith("/api/research/generate") && req.method === "POST") {
            const { topic, goal } = await readBody(req);
            if (!topic || !String(topic).trim())
              return sendJson(res, 400, { error: "Please describe what you want to research." });
            const { anchor, queries } = await generateQueries(String(topic).trim(), String(goal || "").trim());
            return sendJson(res, 200, { queries, anchor });
          }

          if (url.startsWith("/api/research/start") && req.method === "POST") {
            const body = await readBody(req);
            const topic = String(body.topic || "").trim();
            const goal = String(body.goal || "").trim();
            const queries: string[] = Array.isArray(body.queries)
              ? body.queries.map((q: unknown) => String(q).trim()).filter(Boolean)
              : [];
            if (!topic) return sendJson(res, 400, { error: "Missing topic" });
            if (!queries.length) return sendJson(res, 400, { error: "No queries to run" });
            const job = startRun(topic, goal, queries, Number(body.perQuery) || 30, {
              lang: typeof body.lang === "string" ? body.lang : "en",
              searchTab: body.searchTab === "TOP" ? "TOP" : "LATEST",
              delayBetween: Number(body.delayBetween) || 20,
              expand: body.expand !== false,
              anchor: Array.isArray(body.anchor) ? body.anchor.map((a: unknown) => String(a)) : [],
              location: typeof body.location === "string" ? body.location.trim() : "",
              within: Number(body.within) || 30,
              comments: body.comments !== false,
              commentTop: Number(body.commentTop) || 15,
            });
            return sendJson(res, 200, { jobId: job.id });
          }

          if (url.startsWith("/api/research/status")) {
            const id = new URL(url, "http://x").searchParams.get("id") || "";
            const job = jobs.get(id);
            if (!job) return sendJson(res, 404, { error: "Unknown job" });
            return sendJson(res, 200, job);
          }

          return sendJson(res, 404, { error: "Not found" });
        } catch (e) {
          return sendJson(res, 500, { error: e instanceof Error ? e.message : "Server error" });
        }
      });
    },
  };
}
