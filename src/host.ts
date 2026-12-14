// Host entry: runs on the machine where Claude Code runs, which is the only place the setup token exists.
import { experimental_defineHostEntry } from "@get-bb/plugin-sdk/host";
import { checkUsage, hasSetupToken } from "./claude-run";
import { CHECK, hostContract, INSPECT } from "./host-contract";

export default experimental_defineHostEntry({
  contract: hostContract,
  handlers: {
    // Booleans only: the token value never leaves this process.
    [INSPECT]: async () => ({ setupToken: hasSetupToken(process.env) }),
    [CHECK]: async ({ timeoutMs }) => checkUsage(process.env, timeoutMs),
  },
});
