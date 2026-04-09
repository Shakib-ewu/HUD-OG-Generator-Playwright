import { defineConfig } from "@playwright/test";

process.env.NODE_ENV = "test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 60000,
  retries: 0,
  workers: 1,
  fullyParallel: false,
  use: {
    baseURL: "http://localhost:3001",
  },
  projects: [
    {
      name: "api-tests",
      testMatch: "**/*.spec.ts",
    },
  ],
});
