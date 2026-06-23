import type { Tweet } from './types';

/**
 * Tweets now come from the Twitter_insights scraper + GPT pipeline, served by
 * the dev-server plugin at /api/tweets (was Supabase).
 */
export async function fetchTweets(): Promise<Tweet[]> {
  try {
    const res = await fetch('/api/tweets');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as Tweet[];
    return Array.isArray(data)
      ? data.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      : [];
  } catch (error) {
    console.error('Error fetching tweets:', error);
    return [];
  }
}

export function filterTweets(tweets: Tweet[], searchQuery: string, keywordFilter: string, dateFrom: string, dateTo: string): Tweet[] {
  return tweets.filter(t => {
    const matchesSearch = !searchQuery ||
      t.full_text.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.username.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesKeyword = !keywordFilter ||
      Object.values(t.extra_columns).some(v =>
        v.toLowerCase().includes(keywordFilter.toLowerCase())
      ) ||
      Object.keys(t.extra_columns).some(k =>
        k.toLowerCase().includes(keywordFilter.toLowerCase())
      ) ||
      t.full_text.toLowerCase().includes(keywordFilter.toLowerCase());

    const tweetDate = new Date(t.created_at).toISOString().split('T')[0];
    const matchesDateFrom = !dateFrom || tweetDate >= dateFrom;
    const matchesDateTo = !dateTo || tweetDate <= dateTo;

    return matchesSearch && matchesKeyword && matchesDateFrom && matchesDateTo;
  });
}
