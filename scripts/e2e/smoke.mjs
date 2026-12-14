// Installs the plugin on an isolated scratch BB and checks it end to end through
// the host entry: with no setup token on the machine it publishes nothing and
// makes no Claude call. No browser and no credentials.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { startScratchServer } from "./server.mjs";

const server = await startScratchServer();
try {
  const call = async (method, input) => {
    const file = join(server.scratch, "input.json");
    writeFileSync(file, JSON.stringify(input));
    const { stdout } = await server.cli([
      "plugin",
      "rpc",
      "call",
      "claude-setup-token-usage",
      method,
      "--input-file",
      file,
      "--json",
    ]);
    return JSON.parse(stdout);
  };

  const listed = await call("provider-usage.v1.listResources", {});
  assert.deepEqual(listed.resources ?? listed.result?.resources, [], "no setup token, so no resource is published");

  await server.checkIsolation("complete");
  console.log("PASS: host entry ran, no setup token, nothing published");
} catch (error) {
  await server.diagnostics();
  throw error;
} finally {
  await server.cleanup();
}
