import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { Tweet, FullTweet, Insights } from '../lib/types';

const EMPTY: Insights = { tweets: [], reasons: [], keywordGroups: [], locations: [] };

/** Derive the generic Tweet shape (used by the Metrics tab) from a FullTweet. */
function toGeneric(t: FullTweet): Tweet {
  return {
    id: t.id,
    username: t.username,
    full_text: t.full_text,
    created_at: t.created_at,
    location: t.location,
    in_reply_to_screen_name: t.in_reply_to_screen_name,
    image_url: null,
    tweet_url: t.tweet_url,
    engagement: t.engagement,
    extra_columns: {
      topic: t.source_query,
      source_query: t.source_query,
      reason: t.reasonCategory,
      emotion: t.analysis.emotion,
      sentiment: t.analysis.sentiment,
      theme: t.analysis.theme,
    },
  };
}

interface DataContextType {
  tweets: Tweet[];
  insights: Insights;
  loading: boolean;
  refetch: () => Promise<void>;
}

const DataContext = createContext<DataContextType>({
  tweets: [], insights: EMPTY, loading: true, refetch: async () => {},
});

export function DataProvider({ children }: { children: ReactNode }) {
  const [insights, setInsights] = useState<Insights>(EMPTY);
  const [tweets, setTweets] = useState<Tweet[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    try {
      const res = await fetch('/api/insights');
      const data = (await res.json()) as Insights;
      const full = Array.isArray(data.tweets) ? data.tweets : [];
      setInsights({
        tweets: full,
        reasons: data.reasons || [],
        keywordGroups: data.keywordGroups || [],
        locations: data.locations || [],
      });
      setTweets(full.map(toGeneric));
    } catch (e) {
      console.error('Failed to load insights:', e);
      setInsights(EMPTY);
      setTweets([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refetch(); }, [refetch]);

  return (
    <DataContext.Provider value={{ tweets, insights, loading, refetch }}>
      {children}
    </DataContext.Provider>
  );
}

export const useData = () => useContext(DataContext);
