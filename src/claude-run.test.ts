import { describe, expect, it, vi } from "vitest";
import { checkUsage } from "./claude-run";

const ok = { status: "ok" as const, stdout: "{}" };
const TOKEN = { CLAUDE_CODE_OAUTH_TOKEN: "sk-ant-oat01-fake" };
// Claude Code uses these ahead of the setup token, so the call would be billed to them.
const OVERRIDES = [
  "CLAUDE_CODE_USE_BEDROCK",
  "CLAUDE_CODE_USE_VERTEX",
  "CLAUDE_CODE_USE_FOUNDRY",
  "ANTHROPIC_AUTH_TOKEN",
  "ANTHROPIC_API_KEY",
];

const gated: Array<[string, NodeJS.ProcessEnv]> = [
  ["no token at all", {}],
  ["an API key", { CLAUDE_CODE_OAUTH_TOKEN: "sk-ant-api03-not-a-real-key" }],
  ["an unrelated value", { CLAUDE_CODE_OAUTH_TOKEN: "not-a-token" }],
  ...OVERRIDES.map((name): [string, NodeJS.ProcessEnv] => [
    `${name} set beside a setup token`,
    { ...TOKEN, [name]: "1" },
  ]),
];

describe("checkUsage", () => {
  it.each(gated)("makes no Claude call with %s", async (_name, env) => {
    const run = vi.fn(async () => ok);
    await expect(checkUsage(env, 1000, run)).resolves.toEqual({ status: "no_setup_token" });
    expect(run).not.toHaveBeenCalled();
  });

  it("calls Claude once for a setup token, and an empty override does not count", async () => {
    const run = vi.fn(async () => ok);
    await expect(checkUsage({ ...TOKEN, PATH: "", ANTHROPIC_API_KEY: "" }, 1000, run)).resolves.toEqual(ok);
    expect(run).toHaveBeenCalledTimes(1);
  });
});
