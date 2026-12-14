import { describe, expect, it, vi } from "vitest";
import {
  type AutoRefresh,
  createCollector,
  DEFAULT_AUTO_MINUTES,
  EMPTY_READING,
  MANUAL_REFRESH_MS,
  type Reading,
  resolveAutoRefresh,
} from "./collector";

const MINUTE = 60_000;

const REPLY = JSON.stringify({
  type: "rate_limit_event",
  rate_limit_info: { unifiedWindows: { five_hour: { utilization: 0.5, resetsAt: 1_800_000_000 } } },
});

function setup(options: { needed?: boolean; run?: () => Promise<string>; auto?: AutoRefresh } = {}) {
  let now = 1_000_000;
  let stored: Reading | undefined;
  const run = vi.fn(options.run ?? (async () => REPLY));
  const collector = createCollector({
    run,
    load: async () => stored,
    save: async (reading) => {
      stored = reading;
    },
    needed: async () => options.needed ?? true,
    autoRefresh: async () => options.auto ?? { enabled: true, minutes: DEFAULT_AUTO_MINUTES },
    now: () => now,
    log: () => {},
  });
  return { collector, run, advance: (ms: number) => (now += ms), stored: () => stored };
}

describe("turn finished trigger", () => {
  it("checks once, then skips until ten minutes have passed", async () => {
    const { collector, run, advance } = setup();
    await collector.onTurnCompleted();
    advance(10 * MINUTE - 1);
    await collector.onTurnCompleted();
    expect(run).toHaveBeenCalledTimes(1);
    advance(1);
    await collector.onTurnCompleted();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("honours a custom interval", async () => {
    const { collector, run, advance } = setup({ auto: { enabled: true, minutes: 1 } });
    await collector.onTurnCompleted();
    advance(MINUTE - 1);
    await collector.onTurnCompleted();
    expect(run).toHaveBeenCalledTimes(1);
    advance(1);
    await collector.onTurnCompleted();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("makes no call when automatic checks are off, while Refresh still checks", async () => {
    const { collector, run } = setup({ auto: { enabled: false, minutes: 10 } });
    await collector.onTurnCompleted();
    expect(run).not.toHaveBeenCalled();
    await collector.refresh();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("does nothing when Claude Code's own usage already works", async () => {
    const { collector, run } = setup({ needed: false });
    await collector.onTurnCompleted();
    expect(run).not.toHaveBeenCalled();
  });

  it("counts a failed attempt toward the ten minutes", async () => {
    const { collector, run, advance } = setup({ run: async () => Promise.reject(new Error("boom")) });
    await collector.onTurnCompleted();
    advance(60_000);
    await collector.onTurnCompleted();
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe("resolveAutoRefresh", () => {
  it("keeps valid settings", () => {
    expect(resolveAutoRefresh({ autoRefresh: false, autoRefreshMinutes: 30 })).toEqual({ enabled: false, minutes: 30 });
    expect(resolveAutoRefresh({ autoRefresh: true, autoRefreshMinutes: 1440 })).toEqual({
      enabled: true,
      minutes: 1440,
    });
  });

  it.each([undefined, null, "5", Number.NaN, 0, -3, 1441, Number.POSITIVE_INFINITY])(
    "falls back to 10 minutes for %s",
    (minutes) => {
      expect(resolveAutoRefresh({ autoRefreshMinutes: minutes })).toEqual({ enabled: true, minutes: 10 });
    },
  );
});

describe("refresh", () => {
  it("serves the saved reading inside 30 seconds and checks again after", async () => {
    const { collector, run, advance } = setup();
    await collector.refresh();
    advance(MANUAL_REFRESH_MS - 1);
    const served = await collector.refresh();
    expect(run).toHaveBeenCalledTimes(1);
    expect(served.windows).toHaveLength(1);
    advance(1);
    await collector.refresh();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("shares one call between overlapping refreshes", async () => {
    const { collector, run } = setup();
    await Promise.all([collector.refresh(), collector.refresh()]);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("keeps the last good windows and reports the error when a check fails", async () => {
    let fail = false;
    const { collector, advance, stored } = setup({
      run: async () => (fail ? Promise.reject(new Error("timed out")) : REPLY),
    });
    await collector.refresh();
    const good = stored();
    fail = true;
    advance(MANUAL_REFRESH_MS);
    const after = await collector.refresh();
    expect(after.windows).toEqual(good?.windows);
    expect(after.observedAt).toBe(good?.observedAt);
    expect(after.error).toBe("timed out");
  });

  it("reports a reply without limit data as an error", async () => {
    const { collector } = setup({ run: async () => "{}" });
    const reading = await collector.refresh();
    expect(reading).toMatchObject({ windows: [], error: "Claude replied without plan limit data." });
  });
});

describe("read", () => {
  it("never runs Claude", async () => {
    const { collector, run } = setup();
    expect(await collector.read()).toEqual(EMPTY_READING);
    expect(run).not.toHaveBeenCalled();
  });
});
