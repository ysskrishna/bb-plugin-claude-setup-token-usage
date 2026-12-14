// Decides when to ask Claude for fresh usage and keeps the last good reading.
// Pure of bb and Node: the server injects the runner, the store and the clock.
import type { UsageWindow } from "./parse";
import { parseRateLimitWindows } from "./parse";

/** Default minutes between automatic checks, also the fallback for an unusable setting. */
export const DEFAULT_AUTO_MINUTES = 10;
const MIN_AUTO_MINUTES = 1;
const MAX_AUTO_MINUTES = 1440;
/** The card's Refresh button refreshes at most this often. */
export const MANUAL_REFRESH_MS = 30_000;

export interface Reading {
  version: 1;
  /** Start of the latest attempt, successful or not. Drives the throttles. */
  lastAttemptAt: number | null;
  /** Time of the last successful reading. */
  observedAt: number | null;
  windows: UsageWindow[];
  /** Message from the latest attempt when it failed; null after a success. */
  error: string | null;
}

export const EMPTY_READING: Reading = { version: 1, lastAttemptAt: null, observedAt: null, windows: [], error: null };

export interface AutoRefresh {
  enabled: boolean;
  minutes: number;
}

/** Turns the raw plugin settings into a safe policy: anything unusable falls back to the default. */
export function resolveAutoRefresh(raw: { autoRefresh?: unknown; autoRefreshMinutes?: unknown }): AutoRefresh {
  const minutes = raw.autoRefreshMinutes;
  const valid =
    typeof minutes === "number" &&
    Number.isFinite(minutes) &&
    minutes >= MIN_AUTO_MINUTES &&
    minutes <= MAX_AUTO_MINUTES;
  return { enabled: raw.autoRefresh !== false, minutes: valid ? minutes : DEFAULT_AUTO_MINUTES };
}

interface CollectorDeps {
  /** Runs the Claude call on the primary machine and returns its stream-json stdout. Rejects with a message safe to show. */
  run(): Promise<string>;
  load(): Promise<Reading | undefined>;
  save(reading: Reading): Promise<void>;
  /** Whether the primary machine uses a setup token that bb cannot read usage for, so this plugin has work to do. */
  needed(): Promise<boolean>;
  /** The automatic-check settings, read fresh on every finished turn. */
  autoRefresh(): Promise<AutoRefresh>;
  now(): number;
  log(message: string): void;
}

function isOlderThan(lastAttemptAt: number | null, now: number, ms: number): boolean {
  return lastAttemptAt === null || now - lastAttemptAt >= ms;
}

export function createCollector(deps: CollectorDeps) {
  let inflight: Promise<Reading> | null = null;

  async function read(): Promise<Reading> {
    return (await deps.load()) ?? EMPTY_READING;
  }

  function collect(reason: string): Promise<Reading> {
    if (inflight) return inflight;
    inflight = (async () => {
      const previous = await read();
      const startedAt = deps.now();
      deps.log(`usage check started (${reason})`);
      try {
        const windows = parseRateLimitWindows(await deps.run());
        if (windows.length === 0) throw new Error("Claude replied without plan limit data.");
        const next: Reading = { version: 1, lastAttemptAt: startedAt, observedAt: deps.now(), windows, error: null };
        await deps.save(next);
        deps.log(`usage check finished: ${windows.map((w) => `${w.id} ${w.usedPercent}%`).join(", ")}`);
        return next;
      } catch (error) {
        const message = error instanceof Error ? error.message : "Usage check failed.";
        const failed: Reading = { ...previous, lastAttemptAt: startedAt, error: message };
        await deps.save(failed);
        deps.log(`usage check failed: ${message}`);
        return failed;
      }
    })().finally(() => {
      inflight = null;
    });
    return inflight;
  }

  return {
    read,

    /** A Claude Code turn finished on the primary machine. Checks only when automatic checks are on and the last check is older than the chosen interval. */
    async onTurnCompleted(): Promise<void> {
      const auto = await deps.autoRefresh();
      if (!auto.enabled) {
        deps.log("turn finished: automatic checks are off, skipped");
        return;
      }
      const reading = await read();
      const now = deps.now();
      if (!isOlderThan(reading.lastAttemptAt, now, auto.minutes * 60_000)) {
        deps.log(`turn finished: last usage check is under ${auto.minutes} minutes old, skipped`);
        return;
      }
      if (!(await deps.needed())) {
        deps.log("turn finished: no setup token to check on the primary machine, skipped");
        return;
      }
      await collect("turn finished");
    },

    /** The card's Refresh button. Checks at most once every 30 seconds. */
    async refresh(): Promise<Reading> {
      const reading = await read();
      if (!isOlderThan(reading.lastAttemptAt, deps.now(), MANUAL_REFRESH_MS)) {
        deps.log("refresh requested: last usage check is under 30 seconds old, served the saved reading");
        return reading;
      }
      return collect("refresh requested");
    },
  };
}
