// Pure helpers that turn a saved reading into what the Provider usage card shows.
import type { Reading } from "./collector";

export const PROVIDER_ID = "claude-code";
export const RESOURCE_ID = "claude-code-setup-token";
export const RESOURCE_LABEL = "Claude Code (setup token)";
export const NO_READING_MESSAGE = "No reading yet. Finish a Claude Code turn or press Refresh.";

/** Only a finished Claude Code turn can change the plan limits. */
export function isClaudeTurn(thread: { providerId?: string | null }): boolean {
  return thread.providerId === PROVIDER_ID;
}

export function toUsage(reading: Reading) {
  if (reading.windows.length === 0) {
    return {
      status: "error" as const,
      plan: null,
      accountEmail: null,
      planLabel: null,
      message: reading.error ?? NO_READING_MESSAGE,
    };
  }
  return {
    status: "ok" as const,
    plan: null,
    accountEmail: null,
    // The windows are the last good value, so a failed refresh is shown beside them.
    planLabel: reading.error ? `Last check failed: ${reading.error}` : null,
    windows: reading.windows.map((window) => ({ ...window, cost: null })),
  };
}
