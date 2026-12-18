import { defineConfig } from "@playwright/test";

// End-to-end tests: the built extension in a real browser, with a fake server (see docs/build-and-test.md).
export default defineConfig({
  testDir: "e2e",
  outputDir: "test-results",
  // One at a time: the manifest allows one exact host and port, so all tests share one address.
  workers: 1,
  forbidOnly: !!process.env.CI,
  timeout: 45_000,
  // Longer than the 8 seconds that the service worker waits for the server.
  expect: { timeout: 10_000 },
  reporter: "list",
  projects: [
    { name: "server", testMatch: "fakeServer.test.ts" },
    { name: "build", testMatch: "build.setup.ts" },
    {
      name: "extension",
      testMatch: "*.test.ts",
      testIgnore: "fakeServer.test.ts",
      dependencies: ["build"],
    },
  ],
});
