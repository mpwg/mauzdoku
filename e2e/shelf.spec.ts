// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "@playwright/test";
import { translate } from "../web/catalog";

const shelf = "https://games.gehri.xyz/";

test.describe("before startup", () => {
  test.use({ javaScriptEnabled: false });
  test("the shelf is reachable even when the game cannot load", async ({ page }) => {
    await page.goto("./");
    const link = page.getByRole("link", { name: "All games" });
    await expect(link).toHaveAttribute("href", shelf);
    await expect(link).toBeInViewport({ ratio: 1 });
  });
});

test("the shelf fits beside source links without shrinking the puzzle in either language", async ({
  page,
}) => {
  await page.goto("./");
  await expect(page.locator(".cell")).toHaveCount(16);
  await page.evaluate(() => document.fonts.ready);
  for (const name of ["Alle Spiele", "All games"]) {
    if (name === "All games") {
      await page.locator("#settings").click();
      await page.locator("#language").selectOption("en");
      await page.locator("#close").click();
    }
    const link = page.getByRole("link", { name });
    await expect(link).toHaveAttribute("href", shelf);
    for (const [width, height, minBoard] of [
      [320, 568, 275],
      [568, 320, 221],
      [375, 667, 325],
      [390, 844, 337],
      [844, 390, 291],
      [1440, 900, 454],
    ]) {
      await page.setViewportSize({ width, height });
      const label = `${name} at ${width} × ${height}`;
      const rect = (await link.boundingBox())!;
      expect(rect.height, label).toBeGreaterThanOrEqual(44);
      expect((await page.locator("#board").boundingBox())!.width, label).toBeGreaterThanOrEqual(
        minBoard,
      );
      expect(rect.x + rect.width, label).toBeLessThanOrEqual(
        (await page.locator("footer").boundingBox())!.x,
      );
      const controls = (await page.locator("#controls").boundingBox())!;
      expect(rect.y, label).toBeGreaterThanOrEqual(controls.y + controls.height);
      await expect(link, label).toBeInViewport({ ratio: 1 });
      await expect(page.locator("footer"), label).toBeInViewport({ ratio: 1 });
      await link.click({ trial: true });
    }
  }
});

test("the shelf fits while explaining a line deduction", async ({ page }) => {
  await page.goto("./");
  await page.locator("#hint").click();
  await expect(page.locator("#apply")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const language of ["de", "en"] as const) {
    const hint = translate(language, "locked", { position: "B12" });
    await page.locator("#tip div").evaluate((el, text) => {
      el.textContent = text;
    }, hint);
    for (const [width, height] of [
      [320, 568],
      [375, 667],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height });
      const rect = (await page.locator("#all-games").boundingBox())!;
      expect.soft(rect.y + rect.height, language + " " + width).toBeLessThanOrEqual(height);
    }
  }
});

test("the storage warning never obscures the navigation links", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined }));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./");
  await expect(page.getByRole("alert")).toBeVisible();
  for (const link of await page.getByRole("link").all()) {
    await expect(link).toBeInViewport({ ratio: 1 });
    await link.click({ trial: true, timeout: 1500 });
  }
});

test("keyboard navigation to the shelf and back preserves the current puzzle", async ({
  page,
  browserName,
}) => {
  await page.route(shelf, (route) => route.fulfill({ contentType: "text/html", body: "Shelf" }));
  await page.goto("./");
  await page.locator(".cell").first().click();
  await expect(page.locator(".cell.mark")).toHaveCount(1);
  const link = page.getByRole("link", { name: "Alle Spiele" });
  await page.evaluate(() => document.documentElement.requestFullscreen());
  await expect(link).toBeInViewport({ ratio: 1 });
  await page.locator("#mode").focus();
  // macOS WebKit reserves Option + Tab for moving to links.
  await page.keyboard.press(
    browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab",
  );
  await expect(link).toBeFocused();
  await expect(link).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(shelf);
  await page.goBack();
  await expect(page.locator(".cell.mark")).toHaveCount(1);
  await expect(link).toBeVisible();
});
