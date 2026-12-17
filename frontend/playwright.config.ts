import { defineConfig } from "@playwright/test";

const MOCK = process.env.E2E_REAL ? "0" : "1";
const BASE = process.env.E2E_BASE_URL;   // point at an already-running server (e.g. the stage build on :3000)
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: BASE ?? "http://localhost:3100", viewport: { width: 1440, height: 900 }, trace: "off" },
  webServer: BASE ? undefined : {
    command: "npx next dev -p 3100",
    url: "http://localhost:3100",
    reuseExistingServer: false,
    timeout: 120_000,
    env: { NEXT_PUBLIC_MOCK: MOCK, NEXT_DIST_DIR: ".next-e2e" },
  },
});
