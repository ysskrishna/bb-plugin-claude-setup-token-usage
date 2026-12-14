import { describe, expect, it } from "vitest";
import { EMPTY_READING } from "./collector";
import { isClaudeTurn, NO_READING_MESSAGE, PLAN_BADGE, RESET_MESSAGE, refreshFailure, toUsage } from "./usage";

describe("isClaudeTurn", () => {
  it("accepts only Claude Code threads", () => {
    expect(isClaudeTurn({ providerId: "claude-code" })).toBe(true);
    expect(isClaudeTurn({ providerId: "codex" })).toBe(false);
    expect(isClaudeTurn({})).toBe(false);
  });
});

describe("toUsage", () => {
  const NOW = 1_000_000;
  const window = {
    kind: "five-hour" as const,
    id: "five_hour",
    label: "Five-hour limit",
    usedPercent: 79,
    resetsAt: new Date(NOW + 60_000).toISOString(),
    model: null,
  };

  it("asks for a first reading when nothing was saved", () => {
    expect(toUsage(EMPTY_READING, NOW)).toMatchObject({ status: "error", message: NO_READING_MESSAGE });
  });

  it("marks the row as a setup token row so it differs from bb's own Claude Code row", () => {
    const usage = toUsage({ ...EMPTY_READING, windows: [window], observedAt: 1 }, NOW);
    expect(usage).toMatchObject({ status: "ok", planLabel: PLAN_BADGE });
  });

  it("drops a window whose reset time has passed instead of showing its old percent", () => {
    const stale = { ...window, resetsAt: new Date(NOW - 1).toISOString() };
    const reading = { ...EMPTY_READING, windows: [stale, { ...window, id: "seven_day" }], observedAt: 1 };
    const usage = toUsage(reading, NOW);
    expect(usage.status === "ok" && usage.windows.map((w) => w.id)).toEqual(["seven_day"]);
    expect(toUsage({ ...reading, windows: [stale] }, NOW)).toMatchObject({ status: "error", message: RESET_MESSAGE });
  });

  it("reports a failed refresh as an error result with the reason, never in the plan badge", () => {
    const reading = { ...EMPTY_READING, windows: [window], observedAt: 1, error: "timed out" };
    expect(refreshFailure(reading, NOW)).toMatchObject({ status: "error", message: "Last check failed: timed out" });
    expect(toUsage(reading, NOW)).toMatchObject({ planLabel: PLAN_BADGE });
    expect(refreshFailure({ ...reading, windows: [] }, NOW)).toBeNull();
    expect(toUsage({ ...reading, windows: [] }, NOW)).toMatchObject({ status: "error", message: "timed out" });
  });
});
