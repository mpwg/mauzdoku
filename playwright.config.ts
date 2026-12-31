// SPDX-License-Identifier: AGPL-3.0-or-later
import { defineConfig } from "@playwright/test";
const baseURL = "http://127.0.0.1:4173/mauzdoku/";
export default defineConfig({
  testDir: "e2e",
  workers: 3,
  timeout: 25000,
  use: { baseURL, locale: "de-AT", viewport: { width: 390, height: 844 }, hasTouch: true },
  webServer: { command: "bun run serve", url: baseURL, reuseExistingServer: true },
  projects: [
    { name: "chromium", use: { browserName: "chromium" } },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
});
