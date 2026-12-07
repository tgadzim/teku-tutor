import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4318";

export default defineConfig({
  testDir: "./tests/browser",
  forbidOnly: Boolean(process.env.CI),
  timeout: 60_000,
  use: { baseURL, browserName: "chromium", trace: "retain-on-failure", actionTimeout: 10_000 },
  webServer: {
    command: "npm run demo:dev -- --port 4318",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 90_000,
  },
});
