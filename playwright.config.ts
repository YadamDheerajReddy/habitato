import { defineConfig, devices } from "@playwright/test";

const port = 3100;
const ci = !!process.env.CI;

/** Runs against a finished build: `npm run build`, then `npm run test:e2e`. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: ci,
  reporter: ci ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    // On your own computer, use the Chrome you already have.
    channel: ci ? undefined : "chrome",
  },
  projects: [
    { name: "phone", use: { ...devices["Pixel 7"], viewport: { width: 360, height: 740 } } },
    { name: "tablet", use: { viewport: { width: 820, height: 1100 } } },
    { name: "laptop", use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `npm run start -- -p ${port}`,
    url: `http://localhost:${port}/styleguide`,
    reuseExistingServer: false,
  },
});
