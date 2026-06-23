export const CACHE_KEYS = {
  GOT_TWEETS: "GOT_TWEETS",
} as const;

const store = new Map<string, unknown>();

export const cache = {
  get<T = unknown>(key: string): T | undefined {
    return store.get(key) as T | undefined;
  },
  set(key: string, value: unknown) {
    store.set(key, value);
  },
};
