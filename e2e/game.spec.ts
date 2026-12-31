// SPDX-License-Identifier: AGPL-3.0-or-later
import { test, expect, type Page } from "@playwright/test";
async function open(page: Page) {
  await page.goto("./");
  await expect(page.locator(".cell")).toHaveCount(16, { timeout: 3000 });
}
async function place(page: Page, index: number) {
  await page.locator(".cell").nth(index).dblclick();
}
test("a first round awards three stars, persists the result and advances once", async ({
  page,
}) => {
  await open(page);
  for (const index of [1, 7, 8, 14]) await place(page, index);
  await expect(page.locator("dialog")).toContainText("geschafft");
  await expect(page.locator(".star.filled")).toHaveCount(3);
  await page.reload();
  await page.getByText("Nächstes Level").click();
  await expect(page.locator("#level")).toHaveText("Level 2");
  await page.reload();
  await expect(page.locator("#level")).toHaveText("Level 2");
});
test("mark, swipe and switch modes without losing the board or refilling on reload", async ({
  page,
}) => {
  await open(page);
  const cells = page.locator(".cell");
  await cells.nth(1).tap();
  await cells.nth(1).tap();
  await expect(cells.nth(1)).toHaveClass(/cat/);
  const first = (await cells.nth(4).boundingBox())!;
  const y = first.y + first.height / 2;
  await page.mouse.move(first.x + 10, y);
  await page.mouse.down();
  await page.mouse.move(first.x + first.width * 2.7, y);
  await page.mouse.up();
  await expect(page.locator(".cell.mark")).toHaveCount(3);
  await place(page, 0);
  await expect(page.locator("#hearts .full")).toHaveCount(2);
  await page.reload();
  await expect(page.locator("#hearts .full")).toHaveCount(2);
  await page.locator("#mode").click();
  await expect(page.locator("#mode")).toContainText("Entspannt");
  await place(page, 2);
  await expect(cells.nth(2)).toHaveClass(/wrong/);
  await page.locator("#mode").click();
  await expect(page.locator("#hearts .full")).toHaveCount(3);
  await expect(page.locator(".cell.mark")).toHaveCount(3);
  await expect(page.locator(".cell.cat")).toHaveCount(1);
  for (const i of [3, 9, 10]) await place(page, i);
  await expect(page.locator(".cell.wrong,.cell.cat,.cell.mark")).toHaveCount(0);
  await expect(page.locator("#hearts .full")).toHaveCount(3);
});
test("a displayed hint costs a star and is applied only on request", async ({ page }) => {
  await open(page);
  await page.locator("#hint").click();
  await expect(page.locator(".cell.cat")).toHaveCount(0);
  await page.locator("#dismiss").click();
  await expect(page.locator(".cell.cat")).toHaveCount(0);
  await page.locator("#hint").click();
  await page.locator("#apply").click();
  await expect(page.locator(".cell.cat")).toHaveCount(1);
  for (const i of [7, 8, 14]) await place(page, i);
  await expect(page.locator(".star.filled")).toHaveCount(2);
  await expect(page.locator("#used")).toHaveText("2");
});
test("keyboard and explicit language persist independently", async ({ page }) => {
  await open(page);
  await page.locator(".cell").first().focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(page.locator(".cell.cat")).toHaveCount(1);
  await page.locator("#settings").click();
  await page.locator("#language").selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.reload();
  await expect(page.locator("#hint")).toContainText("Hint");
  await expect(page.locator(".cell.mark")).toHaveCount(1);
  await page.locator("#help").click();
  await expect(page.locator("dialog")).toContainText("row");
});
test("controls and board fit narrow phones, short landscape and desktop", async ({ page }) => {
  await open(page);
  for (const [width, height] of [
    [320, 568],
    [667, 375],
    [844, 390],
    [360, 720],
    [1366, 768],
    [1600, 1100],
  ]) {
    await page.setViewportSize({ width, height });
    for (const id of ["#settings", "#help", "#board", "#tip", "#mode", "#hint", "#restart"]) {
      const rect = (await page.locator(id).boundingBox())!;
      expect(rect.x).toBeGreaterThanOrEqual(-1);
      expect(rect.y).toBeGreaterThanOrEqual(-1);
      expect(rect.x + rect.width).toBeLessThanOrEqual(width + 1);
      expect(rect.y + rect.height).toBeLessThanOrEqual(height + 1);
    }
  }
});

test("the board stays put while the tutorial changes and the footer fits", async ({ page }) => {
  await open(page);
  for (const [width, height] of [
    [1440, 900],
    [1280, 800],
    [1280, 720],
    [430, 680],
    [1024, 768],
    [320, 568],
    [375, 667],
    [390, 844],
    [428, 926],
    [768, 1024],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    const position = (await page.locator("#board").boundingBox())!;
    await place(page, 1);
    await expect(page.locator(".cell.cat")).toHaveCount(1);
    await place(page, 7);
    await expect(page.locator(".cell.cat")).toHaveCount(2);
    const after = (await page.locator("#board").boundingBox())!;
    expect.soft(Math.abs(position.y - after.y), width + " stability").toBeLessThan(1);
    expect
      .soft(await page.evaluate(() => document.documentElement.scrollHeight), width + " height")
      .toBeLessThanOrEqual(height + 1);
    await page.locator("#restart").click();
    await page.locator("#confirm").click();
    await expect(page.locator(".cell.cat")).toHaveCount(0);
  }
});
