import { describe, expect, it, vi } from "vitest";
import { checkUsage } from "./claude-run";

const ok = { status: "ok" as const, stdout: "{}" };

describe("checkUsage", () => {
  it.each([
    ["no token at all", {}],
    ["an API key", { CLAUDE_CODE_OAUTH_TOKEN: "sk-ant-api03-not-a-real-key" }],
    ["an unrelated value", { CLAUDE_CODE_OAUTH_TOKEN: "not-a-token" }],
  ])("makes no Claude call with %s", async (_name, env) => {
    const run = vi.fn(async () => ok);
    await expect(checkUsage(env, 1000, run)).resolves.toEqual({ status: "no_setup_token" });
    expect(run).not.toHaveBeenCalled();
  });

  it("calls Claude once for a setup token", async () => {
    const run = vi.fn(async () => ok);
    await expect(checkUsage({ CLAUDE_CODE_OAUTH_TOKEN: "sk-ant-oat01-fake", PATH: "" }, 1000, run)).resolves.toEqual(
      ok,
    );
    expect(run).toHaveBeenCalledTimes(1);
  });
});
