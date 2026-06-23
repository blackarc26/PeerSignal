export interface Tweet {
  id: string;
  username: string;
  full_text: string;
  created_at: string;
  location: string | null;
  in_reply_to_screen_name: string | null;
  image_url: string | null;
  tweet_url: string | null;
  engagement: number;
  semantic_score?: number;
  extra_columns: Record<string, string>;
}

export interface TweetAnalysis {
  reason: string;
  emotion: string;
  sentiment: string;
  intensity: number;
  theme: string;
  insight: string;
  impact: string;
  opportunity: string;
  confidence: number;
  follow_up_question: string;
  key_phrases: string[];
}

export interface FullTweet {
  id: string;
  username: string;
  full_text: string;
  created_at: string;
  location: string | null;
  in_reply_to_screen_name: string | null;
  tweet_url: string | null;
  engagement: number;
  source_query: string;
  reasonCategory: string;
  isComment?: boolean;
  personalExperience?: boolean;
  analysis: TweetAnalysis;
}

export interface ReasonGroup {
  category: string;
  count: number;
  pct: number;
  tweetIds: string[];
  representativeIds: string[];
  sampleQuotes: { text: string; reason: string }[];
}

export interface KeywordGroup {
  label: string;
  phrases: string[];
  count: number;
}

export interface LocationCount {
  location: string;
  count: number;
}

export interface Insights {
  tweets: FullTweet[];
  reasons: ReasonGroup[];
  keywordGroups: KeywordGroup[];
  locations: LocationCount[];
}
