import { defineConfig, devices } from "@playwright/test";

// Runs against a production build: client hydration is broken under `next dev`
// on this machine, so the smoke suite must exercise the real server.
export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  // One worker: every spec writes to the same seeded database. Parallel files collided for real —
  // operations.spec freezes the facility while merge.spec and write-path.spec are mid-write, and the
  // symptom was `facility_frozen` in a spec that has nothing to do with freezes. A shared database is
  // not a parallel fixture.
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3100",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], storageState: "tests/.auth/state.json" },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: "npm run start -- -p 3100",
    url: "http://127.0.0.1:3100/login",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
