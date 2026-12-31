// SPDX-License-Identifier: AGPL-3.0-or-later

import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

test.use({ locale: "de-AT", viewport: { width: 390, height: 844 }, hasTouch: true });

test("the built game restores an English round and its result on offline cold starts", async ({
  page,
  context,
}) => {
  await page.goto("./");
  await page.locator("#settings").click();
  await expect(page.locator("#offline")).toContainText("Offline spielbar");
  await context.setOffline(true);
  await page.locator("#language").selectOption("en");
  await page.locator("#close").click();
  await page.locator(".cell").nth(1).dblclick();
  await expect(page.locator(".cell.cat")).toHaveCount(1);
  await page.close();

  const round = await context.newPage();
  await round.goto("./");
  await expect(round.locator("#hint")).toContainText("Hint");
  await expect(round.locator("#mode")).toContainText("Classic");
  await expect(round.locator(".cell").nth(1)).toHaveClass(/cat/);
  for (const index of [7, 8, 14]) await round.locator(".cell").nth(index).dblclick();
  await expect(round.locator("dialog")).toContainText("Level 1 complete!");
  await round.close();

  const result = await context.newPage();
  await result.goto("./");
  await expect(result.locator("dialog")).toContainText("Level 1 complete!");
  await expect(result.locator(".star.filled")).toHaveCount(3);
  await result.getByText("Next level").click();
  await expect(result.locator("#level")).toHaveText("Level 2");
});

for (const windows of [1, 2]) {
  test(
    "a real update keeps moves and sound preferences with " +
      (windows === 1 ? "1 open window" : "2 open windows"),
    async ({ page, context }) => {
      const files = execFileSync("bun", ["run", "e2e/offline-build.ts"], {
        encoding: "utf8",
        maxBuffer: 8 * 1024 * 1024,
      });
      const [first, second]: Record<string, { type: string; data: string }>[] = JSON.parse(files);
      let current = first;
      const server = createServer((request, response) => {
        const path = new URL(request.url!, "http://localhost").pathname;
        const asset =
          current[path === "/mauzdoku/" ? "./index.html" : path.replace(/^\/mauzdoku\//, "./")];
        if (!asset) {
          response.writeHead(404);
          return response.end();
        }
        response.writeHead(200, { "Content-Type": asset.type, "Cache-Control": "no-store" });
        response.end(Buffer.from(asset.data, "base64"));
      });
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      try {
        const address = server.address();
        if (!address || typeof address === "string") throw new Error("Missing test server address");
        const url = "http://127.0.0.1:" + address.port + "/mauzdoku/";
        let loads = 0;
        page.on("load", () => loads++);
        await page.goto(url);
        await page.locator("#settings").click();
        await expect(page.locator("#offline")).toContainText("Offline spielbar");
        await expect(page.locator("dialog")).toContainText("0.1.0-a");
        await page.locator("#sound").uncheck();
        await page.locator("#close").click();
        await context.setOffline(true);
        await page.locator(".cell").nth(1).dblclick();
        await expect(page.locator(".cell.cat")).toHaveCount(1);

        let otherLoads = 0;
        const other = windows === 2 ? await context.newPage() : undefined;
        if (other) {
          other.on("load", () => otherLoads++);
          await other.goto(url);
          await expect(other.locator(".cell").nth(1)).toHaveClass(/cat/);
        }

        current = second;
        await context.setOffline(false);
        await expect.poll(() => loads, { timeout: 10000 }).toBe(2);
        await expect(page.locator(".cell").nth(1)).toHaveClass(/cat/);
        await page.locator("#settings").click();
        await expect(page.locator("#offline")).toContainText("Offline spielbar");
        await expect(page.locator("dialog")).toContainText("0.1.0-b");
        await expect(page.locator('a[href*="/commit/' + "b".repeat(40) + '"]')).toBeVisible();
        await expect(page.locator("#sound")).not.toBeChecked();
        if (other) {
          await expect(other.locator("footer")).toContainText("0.1.0-b");
          await expect(other.locator(".cell").nth(1)).toHaveClass(/cat/);
          await expect(other.locator("dialog")).not.toBeVisible();
          expect(otherLoads).toBe(2);
        }
        expect(loads).toBe(2);
      } finally {
        server.closeAllConnections();
        server.close();
      }
    },
  );
}
