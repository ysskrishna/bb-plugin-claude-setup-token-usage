import type { KnipConfig } from "knip";

// The SDK loads these peer dependencies even without direct source imports.
const sdkPeerDependencies = ["hono", "better-sqlite3"];

const config: KnipConfig = {
  entry: ["src/server.ts", "src/host.ts", "scripts/**/*.mjs"],
  project: ["src/**/*.ts", "scripts/**/*.mjs"],
  ignoreDependencies: sdkPeerDependencies,
};

export default config;
