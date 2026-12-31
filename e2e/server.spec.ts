// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "@playwright/test";
test("serve only the game and canonicalize its address", async ({ request }) => {
  const response = await request.get("/mauzdoku?test", { maxRedirects: 0 });
  expect(response.headers().location).toBe("/mauzdoku/?test");
  expect((await request.get("/Cargo.toml")).status()).toBe(404);
  expect((await request.get("./")).headers()["cache-control"]).toContain("no-cache");
});
