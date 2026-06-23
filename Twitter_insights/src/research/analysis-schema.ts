/**
 * Research analysis contract (topic-agnostic). Separates RAW emotional signal
 * (emotion, sentiment, intensity) from GPT INSIGHT (theme, insight, opportunity).
 */

export const EMOTIONS = [
  "loneliness",
  "sadness",
  "disappointment",
  "anxiety",
  "anger",
  "fear",
  "depression",
  "indifference",
  "acceptance",
  "hope",
  "joy",
  "gratitude",
  "excitement",
  "mixed",
  "unknown",
] as const;
export type Emotion = (typeof EMOTIONS)[number];

export const SENTIMENTS = ["positive", "negative", "neutral", "mixed"] as const;
export type Sentiment = (typeof SENTIMENTS)[number];

export type TweetAnalysis = {
  relevant: boolean;
  personal_experience: boolean;
  /** The concise ANSWER this tweet gives to the research question. */
  reason: string;
  /** Short canonical label for that answer, for aggregation (e.g. "too busy"). */
  reason_category: string;
  emotion: Emotion;
  sentiment: Sentiment;
  intensity: number;
  theme: string;
  surface_summary: string;
  insight: string;
  impact: string;
  opportunity: string;
  confidence: number;
  likely_open_to_conversation: boolean;
  follow_up_question: string;
  key_phrases: string[];
};

export const ANALYSIS_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    relevant: { type: "boolean" },
    personal_experience: { type: "boolean" },
    reason: { type: "string" },
    reason_category: { type: "string" },
    emotion: { type: "string", enum: EMOTIONS as unknown as string[] },
    sentiment: { type: "string", enum: SENTIMENTS as unknown as string[] },
    intensity: { type: "number" },
    theme: { type: "string" },
    surface_summary: { type: "string" },
    insight: { type: "string" },
    impact: { type: "string" },
    opportunity: { type: "string" },
    confidence: { type: "number" },
    likely_open_to_conversation: { type: "boolean" },
    follow_up_question: { type: "string" },
    key_phrases: { type: "array", items: { type: "string" } },
  },
  required: [
    "relevant",
    "personal_experience",
    "reason",
    "reason_category",
    "emotion",
    "sentiment",
    "intensity",
    "theme",
    "surface_summary",
    "insight",
    "impact",
    "opportunity",
    "confidence",
    "likely_open_to_conversation",
    "follow_up_question",
    "key_phrases",
  ],
} as const;

export function buildSystemPrompt(topic: string): string {
  return `You are an empathetic behavioral researcher analyzing tweets to uncover human emotional insights.

The user is researching: "${topic}".

For each tweet, return a strict JSON object matching the provided schema. Separate the RAW emotional signal from your deeper INSIGHT:

RELEVANCE
- relevant: false if the tweet only coincidentally matches and isn't really about the topic (ads, lyrics, spam, unrelated context).
- personal_experience: true only for first-person lived experience (not news, jokes, or commentary about others).

ANSWER THE RESEARCH QUESTION (most important)
- reason: in one short phrase, what ANSWER does this tweet give to the research question? E.g. for "why do people forget birthdays": "too busy with work", "lost touch with the person", "didn't want to bother them", "no reminder". If the tweet doesn't answer it, use "".
- reason_category: a SHORT canonical label (1-3 lowercase words) bucketing that answer so it can be counted across tweets. Reuse the SAME label for the same idea (e.g. always "too busy", not sometimes "busy" / "no time"). Use "n/a" if there is no answer.

RAW EMOTIONAL SIGNAL (what they feel — stay close to the text)
- emotion: the single dominant emotion from the allowed set. "mixed" only when two are clearly co-present; "unknown" when not inferable.
- sentiment: overall polarity (positive / negative / neutral / mixed).
- intensity: 0..1 strength of the emotion expressed.

GPT INSIGHT (what it means — go deeper)
- theme: a short lowercase label for the sub-theme, reusable across tweets (e.g. "burnout", "grief", "social isolation", "financial stress"). Prefer existing common labels over inventing new ones.
- surface_summary: a plain one-line restatement of what the tweet literally says.
- insight: the deeper root cause or pattern beneath the surface. Example: surface "worked all day" -> insight "adult responsibilities have crowded out personal rituals".
- impact: the lived consequence (e.g. "reinforced social withdrawal").
- opportunity: an unmet emotional need or opportunity this reveals, or "" if none is evident.

META
- confidence: 0..1, your certainty given how explicit the tweet is.
- likely_open_to_conversation: would this person plausibly welcome a gentle follow-up?
- follow_up_question: ONE specific, empathetic, non-generic research question grounded in THIS tweet. Avoid "How are you?".
- key_phrases: 1-4 short verbatim phrases from the tweet that carry the signal.

Be honest and calibrated. Never invent details not supported by the tweet.`;
}

export const FALLBACK_ANALYSIS: TweetAnalysis = {
  relevant: false,
  personal_experience: false,
  reason: "",
  reason_category: "n/a",
  emotion: "unknown",
  sentiment: "neutral",
  intensity: 0,
  theme: "",
  surface_summary: "",
  insight: "",
  impact: "",
  opportunity: "",
  confidence: 0,
  likely_open_to_conversation: false,
  follow_up_question: "",
  key_phrases: [],
};
