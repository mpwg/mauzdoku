// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "@playwright/test";

test("the installed app belongs to the game path on the shared origin", async ({
  page,
  context,
  browserName,
}) => {
  await page.goto("./");
  const game = new URL("./", page.url()).href;
  const url = await page
    .locator('link[rel="manifest"]')
    .evaluate((link: HTMLLinkElement) => link.href);
  const data = await (await page.request.get(url)).json();
  expect(new URL(data.start_url, url).href).toBe(game);
  expect(new URL(data.scope, url).href).toBe(game);
  expect(new URL(data.id, new URL(game).origin).href).toBe(game);
  if (browserName !== "chromium") return;

  const session = await context.newCDPSession(page);
  const { manifest, errors } = await session.send("Page.getAppManifest");
  expect(errors.filter((error) => error.critical)).toEqual([]);
  expect(manifest?.startUrl).toBe(game);
  expect(manifest?.scope).toBe(game);
  expect(manifest?.id).toBe(game);
});
