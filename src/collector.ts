// Decides when to ask Claude for fresh usage and keeps the last good reading.
// Pure of bb and Node: the server injects the runner, the store and the clock.
import type { UsageWindow } from "./parse";
import { parseRateLimitWindows } from "./parse";

/** A finished Claude turn refreshes at most this often. */
export const AUTO_REFRESH_MS = 10 * 60_000;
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

interface CollectorDeps {
  /** Runs the Claude call on a machine (null: the primary one) and returns its stream-json stdout. Rejects with a message safe to show. */
  run(hostId: string | null): Promise<string>;
  load(): Promise<Reading | undefined>;
  save(reading: Reading): Promise<void>;
  /** Whether this machine uses a setup token that bb cannot read usage for, so this plugin has work to do. */
  needed(hostId: string | null): Promise<boolean>;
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

  function collect(reason: string, hostId: string | null): Promise<Reading> {
    if (inflight) return inflight;
    inflight = (async () => {
      const previous = await read();
      const startedAt = deps.now();
      deps.log(`usage check started (${reason})`);
      try {
        const windows = parseRateLimitWindows(await deps.run(hostId));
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

    /** A Claude Code turn finished on this machine. Checks only when the last check is older than ten minutes. */
    async onTurnCompleted(hostId: string | null): Promise<void> {
      const reading = await read();
      const now = deps.now();
      if (!isOlderThan(reading.lastAttemptAt, now, AUTO_REFRESH_MS)) {
        deps.log("turn finished: last usage check is under 10 minutes old, skipped");
        return;
      }
      if (!(await deps.needed(hostId))) {
        deps.log("turn finished: no setup token to check on this machine, skipped");
        return;
      }
      await collect("turn finished", hostId);
    },

    /** The card's Refresh button. Checks at most once every 30 seconds. */
    async refresh(): Promise<Reading> {
      const reading = await read();
      if (!isOlderThan(reading.lastAttemptAt, deps.now(), MANUAL_REFRESH_MS)) {
        deps.log("refresh requested: last usage check is under 30 seconds old, served the saved reading");
        return reading;
      }
      return collect("refresh requested", null);
    },
  };
}
