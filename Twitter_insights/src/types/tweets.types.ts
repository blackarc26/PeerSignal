// The Twitter/X GraphQL response entries are deeply nested and loosely typed.
// crawl.ts navigates them defensively, so a permissive type is used here.
export type Entry = any;
