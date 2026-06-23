import { Page } from "@playwright/test";
import chalk from "chalk";

export async function scrollDown(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
}

export async function scrollUp(page: Page) {
  await page.evaluate(() => window.scrollTo(0, 0));
}

export function logError(error: unknown) {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : String(error);
  console.error(chalk.red(message));
}
