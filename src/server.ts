// Claude Usage: publishes plan limits for a `claude setup-token` login to the Provider usage card.
import { type BbPluginApi, experimental_PluginRpcRefusal as Refusal } from "@get-bb/plugin-sdk";
import { createCollector, EMPTY_READING, type Reading } from "./collector";
import { GET_RESOURCE, LIST_RESOURCES, usageContract } from "./contract";
import { runClaudeDirect, runClaudeOnHost } from "./server-claude";
import { isClaudeTurn, PROVIDER_ID, RESOURCE_ID, RESOURCE_LABEL, toUsage } from "./usage";

const READING_KEY = "reading";
const NEEDED_CACHE_MS = 60_000;

export default async function plugin(bb: BbPluginApi): Promise<void> {
  // A boolean only. The token value is never read into a log or into storage.
  bb.log.info(`started, setup token visible to the plugin host: ${Boolean(process.env.CLAUDE_CODE_OAUTH_TOKEN)}`);

  /** True when Claude Code's own usage source cannot read plan usage, so this plugin fills the gap. */
  let neededCache: { value: boolean; at: number } | null = null;
  const needed = async (): Promise<boolean> => {
    if (neededCache && Date.now() - neededCache.at < NEEDED_CACHE_MS) return neededCache.value;
    let value = true;
    try {
      const limits = await bb.sdk.system.usageLimits({ providerId: PROVIDER_ID });
      value = limits[PROVIDER_ID]?.status !== "ok";
    } catch (error) {
      bb.log.warn(`could not read built-in Claude usage: ${error instanceof Error ? error.message : "unknown error"}`);
    }
    neededCache = { value, at: Date.now() };
    return value;
  };

  /** The token is not always in this process, so fall back to a bb terminal, which gets the machine environment. */
  const runUsageCall = async (): Promise<string> => {
    if (process.env.CLAUDE_CODE_OAUTH_TOKEN) return runClaudeDirect();
    const { primaryHostId } = await bb.sdk.system.config();
    if (!primaryHostId) throw new Error("No machine to run Claude on.");
    return runClaudeOnHost(bb.sdk.terminals, primaryHostId);
  };

  const collector = createCollector({
    run: runUsageCall,
    load: async () => (await bb.storage.kv.get<Reading>(READING_KEY)) ?? EMPTY_READING,
    save: (reading) => bb.storage.kv.set(READING_KEY, reading),
    needed,
    now: () => Date.now(),
    log: (message) => bb.log.info(message),
  });

  const onThreadEnded = ({ thread }: { thread: { providerId?: string | null } }) => {
    if (!isClaudeTurn(thread)) return;
    // Never hold up the event: the check runs on its own.
    collector
      .onTurnCompleted()
      .catch((error) =>
        bb.log.warn(`usage check crashed: ${error instanceof Error ? error.message : "unknown error"}`),
      );
  };
  bb.events.on("thread.idle", onThreadEnded);
  bb.events.on("thread.failed", onThreadEnded);

  const resourceScope = async () => {
    const config = await bb.sdk.system.config();
    const hostId = config.primaryHostId;
    if (!hostId) return { kind: "shared" as const };
    const host = await bb.sdk.hosts.get({ hostId });
    return { kind: "host" as const, hostId, hostName: host.name };
  };

  bb.rpc.register(
    usageContract,
    {
      [LIST_RESOURCES]: async () => {
        if (!(await needed())) return { resources: [] };
        return {
          resources: [
            {
              accountKey: null,
              id: RESOURCE_ID,
              providerId: PROVIDER_ID,
              label: RESOURCE_LABEL,
              scope: await resourceScope(),
            },
          ],
        };
      },
      [GET_RESOURCE]: async ({ resourceId, refresh }) => {
        if (resourceId !== RESOURCE_ID) throw new Refusal({ code: "not_found", message: "Unknown usage resource." });
        // refresh:false is polled by the card on focus and on a timer, so it must never start Claude.
        const reading = refresh ? await collector.refresh() : await collector.read();
        return { accountKey: null, observedAt: reading.observedAt, usage: toUsage(reading) };
      },
    },
    {
      experimental_discoverable: true,
      experimental_description:
        "Claude plan limits (5-hour and weekly) for a Claude Code login that uses a setup token, which bb cannot read itself.",
    },
  );
}
