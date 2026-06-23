import { Page } from "@playwright/test";

/**
 * Hook for parity with the original pipeline. The actual SearchTimeline /
 * TweetDetail responses are consumed inline in crawl() via page.waitForResponse,
 * which also manages the GOT_TWEETS cache flag, so this stays a light listener.
 */
export function listenNetworkRequests(page: Page) {
  page.on("response", () => {
    // intentionally no-op: response handling happens in crawl()
  });
}
