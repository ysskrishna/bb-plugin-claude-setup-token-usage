// Pure helpers that turn a saved reading into what the Provider usage card shows.
import type { Reading } from "./collector";

export const PROVIDER_ID = "claude-code";
export const RESOURCE_ID = "claude-code-setup-token";
export const RESOURCE_LABEL = "Claude Code (setup token)";
/** The card draws this as a badge beside the row title, which tells this row from bb's own "Claude Code" row. */
export const PLAN_BADGE = "Setup token";
export const NO_READING_MESSAGE = "No reading yet. Finish a Claude Code turn or press Refresh.";
export const RESET_MESSAGE = "These limits have reset since the last check. Press Refresh to read the new ones.";

/** Only a finished Claude Code turn can change the plan limits. */
export function isClaudeTurn(thread: { providerId?: string | null }): boolean {
  return thread.providerId === PROVIDER_ID;
}

/**
 * The windows that can still be true. A window whose reset time has passed was
 * reset by Anthropic, and its old percent would read as current, so it is dropped.
 */
function currentWindows(reading: Reading, now: number): Reading["windows"] {
  return reading.windows.filter((window) => window.resetsAt === null || Date.parse(window.resetsAt) > now);
}

export function toUsage(reading: Reading, now: number) {
  const windows = currentWindows(reading, now);
  if (windows.length === 0) {
    return {
      status: "error" as const,
      plan: null,
      accountEmail: null,
      planLabel: null,
      message: reading.error ?? (reading.windows.length > 0 ? RESET_MESSAGE : NO_READING_MESSAGE),
    };
  }
  return {
    status: "ok" as const,
    plan: null,
    accountEmail: null,
    planLabel: PLAN_BADGE,
    windows: windows.map((window) => ({ ...window, cost: null })),
  };
}

/**
 * A failed refresh with windows still worth showing. The `ok` shape has no
 * message field, and a thrown error is replaced by a generic message, so the
 * failure is returned as an `error` result: the card keeps the windows it
 * already holds and shows this message beside them.
 */
export function refreshFailure(reading: Reading, now: number) {
  if (!reading.error || currentWindows(reading, now).length === 0) return null;
  return {
    status: "error" as const,
    plan: null,
    accountEmail: null,
    planLabel: null,
    message: `Last check failed: ${reading.error}`,
  };
}
