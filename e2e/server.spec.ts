// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "@playwright/test";
test("serve only the game and canonicalize its address", async ({ request }) => {
  const response = await request.get("/mauzdoku?test", { maxRedirects: 0 });
  expect(response.headers().location).toBe("/mauzdoku/?test");
  expect((await request.get("/Cargo.toml")).status()).toBe(404);
  expect((await request.get("./")).headers()["cache-control"]).toContain("no-cache");
});

test("source links identify the actual revision, including local builds without a remote", async ({
  page,
  request,
}) => {
  await page.goto("./");
  const commit = page.locator("footer a").first();
  await expect(commit).toHaveText(/^[0-9a-f]{12}$/);
  const short = await commit.innerText();
  const commitHref = await commit.getAttribute("href");
  expect(commitHref).toContain(short);
  await page.locator("#settings").click();
  const source = await page.locator("dialog a").getAttribute("href");
  if (source?.startsWith("https://")) {
    const repo = await page.locator("footer a").last().getAttribute("href");
    expect(repo).toMatch(/^https:\/\/github\.com\/[^/]+\/[^/]+$/);
    expect(commitHref).toContain(repo + "/commit/" + short);
    expect(source).toContain(repo + "/tree/" + short);
    if (process.env.GITHUB_REPOSITORY)
      expect(source).toContain(
        "https://github.com/" + process.env.GITHUB_REPOSITORY + "/tree/" + short,
      );
  } else {
    expect(process.env.GITHUB_REPOSITORY).toBeFalsy();
    expect(source).toMatch(/^\.\/mauzdoku-[a-f0-9]{40}\.zip$/);
    expect(source).toContain(short);
    expect(await (await request.get(commitHref!)).text()).toContain(short);
    const bytes = await (await request.get(source!)).body();
    expect(bytes.subarray(0, 2).toString()).toBe("PK");
    expect(bytes.includes("mauzdoku/src/lib.rs")).toBe(true);
    expect(bytes.includes("inspiration/")).toBe(false);
  }
});
