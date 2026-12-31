// SPDX-License-Identifier: AGPL-3.0-or-later

import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";

const url = "https://games.test/mauzdoku/";
type Round = { level: number };
declare global {
  interface Window {
    progress: { value: Round | null; save(round: Round): Promise<void> };
    failure?: { code: string; recover?: () => Promise<void> };
  }
}

test.beforeEach(async ({ context }) => {
  const script = execFileSync("bun", ["build", "web/storage.ts", "--target=browser"]);
  await context.route(url + "**", async (route) => {
    if (route.request().url().endsWith(".js")) {
      await route.fulfill({ contentType: "text/javascript", body: script });
    } else {
      await route.fulfill({ contentType: "text/html", body: "<!doctype html>" });
    }
  });
});

async function load(page: Page) {
  await page.goto(url);
  return page.evaluate(async () => {
    const source = "./storage.js";
    const { openSave } = await import(source);
    try {
      window.progress = await openSave((data: Round) => (data?.level > 0 ? data : null));
      return window.progress.value;
    } catch (error) {
      window.failure = error as typeof window.failure;
      return window.failure?.code;
    }
  });
}

test("a burst of saves restores only the last committed snapshot", async ({ page }) => {
  expect(await load(page)).toBeNull();
  await page.evaluate(async () => {
    const state = { level: 2 };
    const first = window.progress.save(state);
    state.level = 3;
    const second = window.progress.save(state);
    state.level = 4;
    await Promise.all([first, second]);
  });
  expect(await load(page)).toEqual({ level: 3 });
});

test("only one writer can advance even the initial revision", async ({ page, context }) => {
  const second = await context.newPage();
  await Promise.all([load(page), load(second)]);
  const store = (tab: Page, level: number) =>
    tab.evaluate(async (level) => {
      try {
        await window.progress.save({ level });
        return level;
      } catch (error) {
        return (error as { code: string }).code;
      }
    }, level);
  const results = await Promise.all([store(page, 5), store(second, 9)]);
  expect(results.filter((result) => result === "conflict")).toHaveLength(1);
  const winner = results[0] === 5 ? page : second;
  const loser = winner === page ? second : page;
  expect(await store(winner, 12)).toBe(12);
  expect(await store(loser, 1)).toBe("conflict");
  expect(await load(loser)).toEqual({ level: 12 });
});

// Inject a damaged on-disk save, outside the game's validation boundary.
async function records(page: Page, replacement?: unknown) {
  return page.evaluate(async (replacement) => {
    const database = indexedDB.open("mauzdoku");
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      database.onsuccess = () => resolve(database.result);
      database.onerror = () => reject(database.error);
    });
    try {
      const tx = db.transaction("saves", "readwrite");
      const store = tx.objectStore("saves");
      if (replacement !== undefined) store.put(replacement, "active");
      const read = store.getAll();
      return await new Promise<unknown[]>((resolve, reject) => {
        tx.oncomplete = () => resolve(read.result);
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }, replacement);
}

test("recovery keeps an unknown save and never clears a newer game", async ({ page, context }) => {
  await load(page);
  const future = { schema: 99, value: { level: 11 } };
  await records(page, future);
  expect(await load(page)).toBe("corrupt");
  expect(await records(page)).toEqual([future]);
  const other = await context.newPage();
  expect(await load(other)).toBe("corrupt");
  await page.evaluate(() => window.failure!.recover!());
  expect(await load(page)).toBeNull();
  await page.evaluate(() => window.progress.save({ level: 1 }));
  expect(await other.evaluate(() => window.failure!.recover!().catch((error) => error.code))).toBe(
    "conflict",
  );
  expect(await load(page)).toEqual({ level: 1 });
  expect(await records(page)).toContainEqual(future);
});

test("an invalid game payload cannot replace the last valid round", async ({ page }) => {
  await load(page);
  await page.evaluate(() => window.progress.save({ level: 3 }));
  expect(
    await page.evaluate(() => window.progress.save({ level: -1 }).catch((error) => error.code)),
  ).toBe("corrupt");
  expect(await load(page)).toEqual({ level: 3 });
  const [entry] = await records(page);
  await records(page, { ...(entry as object), value: { level: -1 } });
  expect(await load(page)).toBe("corrupt");
});

test("denied browser storage is distinct from an empty game", async ({ page }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException("Storage denied", "SecurityError");
    };
  });
  expect(await load(page)).toBe("storage");
});

test("a second recovery cannot create a spurious backup without a current record", async ({
  page,
}) => {
  await load(page);
  await records(page, null);
  expect(await load(page)).toBe("corrupt");
  await page.evaluate(() => window.failure!.recover!());
  expect(await page.evaluate(() => window.failure!.recover!().catch((error) => error.code))).toBe(
    "conflict",
  );
  expect(await records(page)).toEqual([null]);
});

test("aborting a transaction leaves the revision available for a retry", async ({ page }) => {
  await load(page);
  const failure = await page.evaluate(async () => {
    await window.progress.save({ level: 2 });
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const result = put.apply(this, args);
      this.transaction.abort();
      return result;
    };
    try {
      return await window.progress.save({ level: 3 }).catch((error) => error.code);
    } finally {
      IDBObjectStore.prototype.put = put;
    }
  });
  expect(failure).toBe("storage");
  expect(await records(page)).toMatchObject([{ value: { level: 2 } }]);
  await page.evaluate(() => window.progress.save({ level: 4 }));
  expect(await load(page)).toEqual({ level: 4 });
});

test("recovery requires consent for the exact unsupported save the user saw", async ({ page }) => {
  await load(page);
  await records(page, { schema: 99, revision: 1 });
  expect(await load(page)).toBe("corrupt");
  await records(page, { schema: 99, revision: 2 });
  expect(await page.evaluate(() => window.failure!.recover!().catch((error) => error.code))).toBe(
    "conflict",
  );
  expect(await load(page)).toBe("corrupt");
  expect(await records(page)).toEqual([{ schema: 99, revision: 2 }]);
});
