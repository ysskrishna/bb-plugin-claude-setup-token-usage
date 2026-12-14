// Pure parser for Claude Code's stream-json output. Every reply carries a
// `rate_limit_event` whose `rate_limit_info.unifiedWindows` holds the plan windows.

export type WindowKind = "five-hour" | "weekly" | "custom";

export interface UsageWindow {
  kind: WindowKind;
  /** Stable id, the key Claude uses (`five_hour`, `seven_day`, ...). */
  id: string;
  label: string;
  /** Percent of the window consumed, 0 and up. */
  usedPercent: number;
  /** ISO timestamp, or null when Claude gave no reset time. */
  resetsAt: string | null;
  /** Model family for per-model weekly windows, otherwise null. */
  model: string | null;
}

const KNOWN: Record<string, { kind: WindowKind; label: string }> = {
  five_hour: { kind: "five-hour", label: "Five-hour limit" },
  seven_day: { kind: "weekly", label: "Weekly limit" },
};

function describeWindow(key: string): { kind: WindowKind; label: string; model: string | null } {
  const known = KNOWN[key];
  if (known) return { ...known, model: null };
  const perModel = /^seven_day_(.+)$/.exec(key);
  if (perModel?.[1]) {
    const model = perModel[1].replaceAll("_", " ");
    return { kind: "weekly", label: `Weekly limit (${model})`, model };
  }
  return { kind: "custom", label: key.replaceAll("_", " "), model: null };
}

function toIso(resetsAt: unknown): string | null {
  if (typeof resetsAt !== "number" || !Number.isFinite(resetsAt) || resetsAt <= 0) return null;
  const date = new Date(resetsAt * 1000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function windowsOf(event: unknown): UsageWindow[] {
  const info = (event as { rate_limit_info?: { unifiedWindows?: unknown } } | null)?.rate_limit_info;
  const windows = info?.unifiedWindows;
  if (typeof windows !== "object" || windows === null) return [];
  const result: UsageWindow[] = [];
  for (const [key, value] of Object.entries(windows)) {
    const utilization = (value as { utilization?: unknown } | null)?.utilization;
    if (typeof utilization !== "number" || !Number.isFinite(utilization) || utilization < 0) continue;
    result.push({
      ...describeWindow(key),
      id: key,
      usedPercent: Math.round(utilization * 1000) / 10,
      resetsAt: toIso((value as { resetsAt?: unknown }).resetsAt),
    });
  }
  return result;
}

/**
 * Reads the plan windows from `claude --output-format stream-json` stdout.
 * The last event that carries usable windows wins. Returns an empty list when
 * none does; lines that are not JSON are ignored.
 */
export function parseRateLimitWindows(stdout: string): UsageWindow[] {
  let latest: UsageWindow[] = [];
  for (const line of stdout.split("\n")) {
    if (!line.includes('"rate_limit_event"')) continue;
    let event: unknown;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if ((event as { type?: unknown } | null)?.type !== "rate_limit_event") continue;
    const windows = windowsOf(event);
    if (windows.length > 0) latest = windows;
  }
  return latest;
}
