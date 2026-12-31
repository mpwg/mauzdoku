// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test, type Page } from "@playwright/test";
import type { State } from "../web/core";

async function start(page: Page) {
  await page.goto("./");
  await page.locator(".cell").first().waitFor();
}
test("a keyboard round pauses in help, restores focus and scores one star after a hint and a mistake", async ({
  page,
}) => {
  await page.clock.install();
  await start(page);
  await page.locator("#help").focus();
  await page.keyboard.press("Enter");
  await page.clock.fastForward(120000);
  await page.keyboard.press("Escape");
  await expect(page.locator("#help")).toBeFocused();
  await page.locator("#hint").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#apply")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".cell.cat")).toHaveCount(1);
  const first = page.locator(".cell").first();
  await first.focus();
  await page.keyboard.press("Enter");
  await expect(first).toHaveClass(/wrong/);
  for (const index of [7, 8, 14]) await page.locator(".cell").nth(index).press("Enter");
  await expect(page.locator(".star.filled")).toHaveCount(1);
  await expect(page.locator("dd").first()).toHaveText(/^0:/);
  await expect(page.locator("#next")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#level")).toHaveText("Level 2");
  await expect(first).toBeFocused();
});
test("a cancelled stroke, lost focus, a second finger and different targets never place a cat", async ({
  page,
}) => {
  await start(page);
  const cells = page.locator(".cell");
  await cells.nth(1).tap();
  await cells.nth(2).tap();
  await expect(page.locator(".cell.mark")).toHaveCount(2);
  const startPoint = (await cells.nth(4).boundingBox())!;
  const y = startPoint.y + 12,
    x = startPoint.x + 8;
  for (const interruption of ["pointercancel", "blur", "touch"]) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + startPoint.width * 2, y);
    await expect(page.locator(".cell.drawing")).toHaveCount(3);
    if (interruption === "touch") await page.touchscreen.tap(x + 14, y + 60);
    else if (interruption === "blur")
      await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    else await page.locator("#board").dispatchEvent("pointercancel", { pointerId: 1 });
    await page.mouse.up();
    await expect(page.locator(".cell.drawing,.cell.pressed,.cell.erasing")).toHaveCount(0);
  }
  await expect(page.locator(".cell.mark")).toHaveCount(2);
  await expect(page.locator(".cell.cat,.cell.wrong")).toHaveCount(0);
  await expect(page.locator("#hearts .full")).toHaveCount(3);
});
test("a stale hint is cleared after manual play, a restart needs confirmation and swipe can erase", async ({
  page,
}) => {
  await start(page);
  const cells = page.locator(".cell");
  await cells.nth(1).click();
  await page.locator("#hint").click();
  await expect(page.locator("#tip")).toContainText("Kreuz");
  await cells.nth(4).click();
  await expect(page.locator("#apply")).toHaveCount(0);
  await page.locator("#restart").click();
  await page.locator("#cancel").click();
  await expect(page.locator(".cell.mark")).toHaveCount(2);
  const box = (await cells.nth(4).boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 3.1, box.y + 10);
  await page.mouse.up();
  await expect(page.locator(".cell.mark")).toHaveCount(1);
  await page.locator("#restart").click();
  await page.locator("#confirm").click();
  await expect(page.locator(".cell.mark")).toHaveCount(0);
  await page.reload();
  await expect(page.locator("#level")).toHaveText("Level 1");
  await expect(page.locator(".cell.free")).toHaveCount(16);
});
async function loadLargeBoard(page: Page) {
  await start(page);
  await page.locator(".cell").first().click();
  await expect(page.locator(".cell.mark")).toHaveCount(1);
  const solution = await page.evaluate(async () => {
    const script = document.querySelector<HTMLScriptElement>("script[src]")!;
    const worker = new Worker(new URL("./generate.js", script.src));
    const puzzle = await new Promise<State["puzzle"]>((resolve, reject) => {
      worker.onmessage = ({ data }) => resolve(data.puzzle);
      worker.onerror = () => reject(Error("Generation failed"));
      worker.postMessage({ seed: 42, size: 12 });
    });
    worker.terminate();
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open("mauzdoku");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("saves", "readwrite");
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      const store = tx.objectStore("saves");
      const req = store.get("active");
      req.onsuccess = () => {
        const row = req.result;
        row.value = {
          ...row.value,
          level: 42,
          nextSize: 12,
          cells: new Array(144).fill(0),
          puzzle,
        };
        row.revision++;
        store.put(row, "active");
      };
    });
    db.close();
    return puzzle.solution;
  });
  await page.reload();
  await expect(page.locator(".cell")).toHaveCount(144);
  return solution;
}
test("the generator, preview and full 12 by 12 round work after rotation", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const cats = await loadLargeBoard(page);
  for (const [width, height] of [
    [320, 568],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    for (const index of [0, 11, 132, 143]) {
      const box = (await page.locator(".cell").nth(index).boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      const preview = page.locator("#preview");
      await expect(preview).toBeVisible();
      const rect = (await preview.boundingBox())!;
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(width);
      expect(rect.y + rect.height).toBeLessThanOrEqual(height);
      await page.mouse.up();
      await expect(preview).not.toBeVisible();
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const index of cats) await page.locator(".cell").nth(index).dblclick();
  await expect(page.locator("dialog")).toContainText("Level 42 geschafft");
  await expect(page.locator(".star.filled")).toHaveCount(3);
});
test("a solitary double tap does not flash a cross or save it as a separate move", async ({
  page,
}) => {
  await start(page);
  const seen = page.locator(".cell").nth(1);
  await seen.evaluate((el) => {
    new MutationObserver(() => {
      if (el.classList.contains("mark")) el.setAttribute("data-flashed", "yes");
    }).observe(el, { attributes: true, attributeFilter: ["class"] });
  });
  await seen.dblclick({ delay: 80 });
  await expect(seen).toHaveClass(/cat/);
  await expect(seen).not.toHaveAttribute("data-flashed", "yes", { timeout: 300 });
});
