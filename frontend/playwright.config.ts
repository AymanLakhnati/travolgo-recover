import { defineConfig } from "@playwright/test";

const MOCK = process.env.E2E_REAL ? "0" : "1";
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45_000,
  expect: { timeout: 10_000 },
  retries: 0,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3100", viewport: { width: 1440, height: 900 }, trace: "off" },
  webServer: {
    command: "npx next dev -p 3100",
    url: "http://localhost:3100",
    reuseExistingServer: false,
    timeout: 120_000,
    env: { NEXT_PUBLIC_MOCK: MOCK, NEXT_DIST_DIR: ".next-e2e" },
  },
});
