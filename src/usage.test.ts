import { describe, expect, it } from "vitest";
import { EMPTY_READING } from "./collector";
import { isClaudeTurn, NO_READING_MESSAGE, toUsage } from "./usage";

describe("isClaudeTurn", () => {
  it("accepts only Claude Code threads", () => {
    expect(isClaudeTurn({ providerId: "claude-code" })).toBe(true);
    expect(isClaudeTurn({ providerId: "codex" })).toBe(false);
    expect(isClaudeTurn({})).toBe(false);
  });
});

describe("toUsage", () => {
  const window = {
    kind: "five-hour" as const,
    id: "five_hour",
    label: "Five-hour limit",
    usedPercent: 79,
    resetsAt: null,
    model: null,
  };

  it("asks for a first reading when nothing was saved", () => {
    expect(toUsage(EMPTY_READING)).toMatchObject({ status: "error", message: NO_READING_MESSAGE });
  });

  it("shows the last good windows and the failure together", () => {
    const usage = toUsage({ ...EMPTY_READING, windows: [window], observedAt: 1, error: "timed out" });
    expect(usage).toMatchObject({ status: "ok", planLabel: "Last check failed: timed out" });
    expect(usage.status === "ok" && usage.windows).toHaveLength(1);
  });
});
