import { describe, expect, it } from "vitest";
import { parseRateLimitWindows } from "./parse";

const event = (windows: unknown) =>
  JSON.stringify({ type: "rate_limit_event", rate_limit_info: { unifiedWindows: windows } });

describe("parseRateLimitWindows", () => {
  it("reads the five-hour and weekly windows from a stream-json reply", () => {
    const stdout = [
      JSON.stringify({ type: "system", subtype: "init" }),
      "not json at all",
      event({
        five_hour: { utilization: 0.79, resetsAt: 1_800_000_000, status: "allowed" },
        seven_day: { utilization: 0.415, resetsAt: 1_800_500_000, status: "allowed" },
      }),
      JSON.stringify({ type: "result", result: "OK" }),
    ].join("\n");

    expect(parseRateLimitWindows(stdout)).toEqual([
      {
        kind: "five-hour",
        id: "five_hour",
        label: "Five-hour limit",
        usedPercent: 79,
        resetsAt: new Date(1_800_000_000_000).toISOString(),
        model: null,
      },
      {
        kind: "weekly",
        id: "seven_day",
        label: "Weekly limit",
        usedPercent: 41.5,
        resetsAt: new Date(1_800_500_000_000).toISOString(),
        model: null,
      },
    ]);
  });

  it("skips windows without a usable utilization and tolerates a missing reset time", () => {
    const windows = parseRateLimitWindows(
      event({ five_hour: { utilization: 0.2 }, seven_day: { resetsAt: 1_800_000_000 }, bogus: "x" }),
    );
    expect(windows).toHaveLength(1);
    expect(windows[0]).toMatchObject({ id: "five_hour", usedPercent: 20, resetsAt: null });
  });

  it("returns nothing when no event carries windows", () => {
    expect(parseRateLimitWindows(event(undefined))).toEqual([]);
    expect(parseRateLimitWindows("")).toEqual([]);
  });

  it("labels a per-model weekly window", () => {
    const [window] = parseRateLimitWindows(event({ seven_day_opus: { utilization: 0.1, resetsAt: 1_800_000_000 } }));
    expect(window).toMatchObject({ kind: "weekly", label: "Weekly limit (opus)", model: "opus" });
  });
});
