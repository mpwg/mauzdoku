// SPDX-License-Identifier: AGPL-3.0-or-later

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { test as base, expect, type Page } from "@playwright/test";

function bundle(file: string, definitions: Record<string, unknown>) {
  const values = Object.entries(definitions).map(
    ([name, value]) => "--define=" + name + ":" + JSON.stringify(value),
  );
  return execFileSync(
    "bun",
    ["build", "web/" + file + ".ts", "--target=browser", "--minify", ...values],
    {
      encoding: "utf8",
    },
  );
}

// Release fixtures use the real offline modules. Change the served bytes without
// intercepting browser requests, so installation, waiting and activation are real.
function build(version: string) {
  const definitions = { __BUILD_ID__: version };
  const files: Record<string, string> = {
    "./index.html": `<!doctype html><body data-version="${version}">
      <script type="module">
        import {startOffline} from "./offline.js";
        sessionStorage.loads = Number(sessionStorage.loads || 0) + 1;
        startOffline(
          ready => document.body.dataset.ready = String(ready),
          async () => {
            const again = document.body.dataset.checked;
            document.body.dataset.checked = "yes";
            if (sessionStorage.blockReload && again) return false;
            if (sessionStorage.blocked) return false;
            if (sessionStorage.pending) localStorage.saved = sessionStorage.pending;
            return true;
          }
        );
      </script>`,
    "./offline.js": bundle("offline", definitions),
    ["./" + version + "/board.txt"]: "board " + version,
  };
  const hashes = Object.fromEntries(
    Object.entries(files).map(([path, value]) => [
      path,
      createHash("sha256").update(value).digest("hex"),
    ]),
  );
  files["./sw.js"] = bundle("sw", {
    ...definitions,
    __PRECACHE__: Object.keys(files),
    __PRECACHE_HASHES__: hashes,
  });
  return files;
}

interface Site {
  url: string;
  publish: (failure?: "truncated" | "unavailable") => void;
  attempts: number;
}

const test = base.extend<{ site: Site }>({
  site: async ({}, use) => {
    const sibling = build("A");
    let release = sibling;
    const next = build("B");
    let broken: string | undefined;
    const site: Site = {
      url: "",
      attempts: 0,
      publish(failure) {
        release = next;
        broken = failure;
      },
    };
    const server = createServer((request, response) => {
      const url = new URL(request.url!, "http://localhost");
      response.setHeader("Cache-Control", "no-store");
      if (url.pathname === "/") return response.end("catalog");
      if (url.pathname === "/mauzdoku") {
        response.writeHead(308, { Location: "/mauzdoku/" + url.search });
        return response.end();
      }
      const game = url.pathname.startsWith("/mauzdoku2/") ? sibling : release;
      const filename = "./" + (url.pathname.split(/^\/mauzdoku2?\//)[1] || "index.html");
      if (!/^\/mauzdoku2?\//.test(url.pathname) || !Object.hasOwn(game, filename)) {
        response.writeHead(404);
        return response.end("missing");
      }
      response.setHeader(
        "Content-Type",
        filename.endsWith(".js")
          ? "text/javascript"
          : filename.endsWith(".html")
            ? "text/html"
            : "text/plain",
      );
      if (filename === "./B/board.txt" && game === next) {
        site.attempts++;
        if (broken === "unavailable") response.writeHead(503);
        if (broken === "truncated") return response.end("board ");
      }
      response.end(game[filename]);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing test server address");
    site.url = "http://127.0.0.1:" + address.port + "/mauzdoku/";
    try {
      await use(site);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  },
});

async function ready(page: Page, version: string) {
  await expect(page.locator("body")).toHaveAttribute("data-version", version);
  await expect(page.locator("body")).toHaveAttribute("data-ready", "true");
}

async function start(page: Page, site: Site) {
  await page.goto(site.url);
  await ready(page, "A");
  expect(await page.evaluate(() => sessionStorage.loads)).toBe("1");
}

const board = (page: Page) =>
  page.evaluate(async () =>
    (await fetch("./" + document.body.dataset.version + "/board.txt")).text(),
  );
const reconnect = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event("online")));

test("a complete install serves an offline cold start without intercepting other routes", async ({
  site,
  page,
  context,
}) => {
  await start(page, site);
  await page.close();
  await context.setOffline(true);
  const reopened = await context.newPage();
  await reopened.goto(site.url + "?from=home");
  await ready(reopened, "A");
  expect(await board(reopened)).toBe("board A");
  await context.setOffline(false);
  expect(await reopened.evaluate(async () => (await fetch("./missing")).status)).toBe(404);
  expect(await reopened.evaluate(async () => (await fetch("/")).text())).toBe("catalog");
});

for (const issue of ["truncated", "unavailable"] as const) {
  test(
    "the active build stays playable when an update resource is " + issue,
    async ({ site, page }) => {
      await start(page, site);
      await page.reload();
      await ready(page, "A");
      site.publish(issue);
      await reconnect(page);
      await expect.poll(() => site.attempts).toBeGreaterThan(0);
      await page.waitForFunction(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        return registration && !registration.installing;
      });
      expect(await board(page)).toBe("board A");
      await ready(page, "A");
      site.publish();
      await reconnect(page);
      await ready(page, "B");
      expect(await board(page)).toBe("board B");
    },
  );
}

test("all windows must finish saving before one automatic reload each", async ({
  site,
  page,
  context,
}) => {
  await start(page, site);
  const second = await context.newPage();
  await start(second, site);
  await second.evaluate(() => {
    sessionStorage.pending = "level 13";
    sessionStorage.blocked = "saving failed";
  });
  site.publish();
  await reconnect(page);
  await expect(second.locator("body")).toHaveAttribute("data-checked", "yes");
  await ready(page, "A");
  await ready(second, "A");
  expect(await board(second)).toBe("board A");
  await second.evaluate(() => delete sessionStorage.blocked);
  await Promise.all([ready(page, "B"), ready(second, "B")]);
  for (const tab of [page, second]) {
    expect(await tab.evaluate(() => [sessionStorage.loads, localStorage.saved])).toEqual([
      "2",
      "level 13",
    ]);
  }
});

test("the previous assets stay available until the final window can reload", async ({
  site,
  page,
  context,
}) => {
  await start(page, site);
  const old = await context.newPage();
  await start(old, site);
  await old.evaluate(() => (sessionStorage.blockReload = "yes"));
  site.publish();
  await reconnect(page);
  await ready(page, "B");
  await ready(old, "A");
  expect(await board(old)).toBe("board A");
  await damage(old, "A");
  expect(
    await old.evaluate(async () =>
      fetch("./A/board.txt")
        .then((r) => (r.ok ? r.text() : null))
        .catch(() => null),
    ),
  ).toBeNull();
  await old.evaluate(() => delete sessionStorage.blockReload);
  await ready(old, "B");
  await expect
    .poll(() => page.evaluate(async () => !!(await caches.match("./A/board.txt"))))
    .toBe(false);
});

test("an update never touches a second installed game under a similar path", async ({
  site,
  page,
  context,
}) => {
  await start(page, site);
  const other = await context.newPage();
  const notes = "mauzdoku:" + site.url + "#notes";
  await page.evaluate(
    async (key) => (await caches.open(key)).put("./note", new Response("keep")),
    notes,
  );
  const url = site.url.replace("/mauzdoku/", "/mauzdoku2/");
  await other.goto(url);
  await ready(other, "A");
  await other.evaluate(() => {
    localStorage.setItem("other-game:level", "42");
    sessionStorage.blocked = "not ready";
  });
  site.publish();
  await reconnect(page);
  await ready(page, "B");
  await expect
    .poll(() => page.evaluate(async () => !!(await caches.match("./A/board.txt"))))
    .toBe(false);
  await context.setOffline(true);
  expect(
    await page.evaluate(
      async (key) => (await caches.match("./note", { cacheName: key }))?.text(),
      notes,
    ),
  ).toBe("keep");
  await other.reload();
  await ready(other, "A");
  expect(await board(other)).toBe("board A");
  expect(await other.evaluate(() => localStorage.getItem("other-game:level"))).toBe("42");
});

test("returning online repairs an evicted resource before announcing offline readiness", async ({
  site,
  page,
  context,
}) => {
  await start(page, site);
  await page.evaluate(async () => {
    for (const name of await caches.keys()) await (await caches.open(name)).delete("./A/board.txt");
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("body")).toHaveAttribute("data-ready", "false");
  await context.setOffline(false);
  await reconnect(page);
  await ready(page, "A");
  await context.setOffline(true);
  expect(await board(page)).toBe("board A");
});

async function damage(page: Page, version: string, remove = false) {
  await page.evaluate(
    async ({ version, remove }) => {
      const cache = await caches.open(
        "mauzdoku:" + new URL("./", location.href).href + "#" + version,
      );
      const key = "./" + version + "/board.txt";
      if (!(await cache.match(key))) throw new Error("Missing test fixture " + key);
      if (remove) await cache.delete(key);
      else await cache.put(key, new Response("wrong bytes"));
    },
    { version, remove },
  );
}

function status(page: Page) {
  return page.evaluate(async () => {
    const worker = (await navigator.serviceWorker.ready).active!;
    return new Promise<boolean>((resolve) => {
      function receive(event: MessageEvent) {
        if (event.source !== worker || event.data.type !== "mauzdoku:current") return;
        navigator.serviceWorker.removeEventListener("message", receive);
        resolve(event.data.complete);
      }
      navigator.serviceWorker.addEventListener("message", receive);
      worker.postMessage("mauzdoku:status");
    });
  });
}

test("a corrupted cache hit is replaced with verified bytes before serving", async ({
  site,
  page,
}) => {
  await start(page, site);
  await damage(page, "A");
  expect(await board(page)).toBe("board A");
  expect(await page.evaluate(async () => (await caches.match("./A/board.txt"))?.text())).toBe(
    "board A",
  );
});

test("offline readiness requires a successful repair of corrupted content", async ({
  site,
  page,
  context,
}) => {
  await start(page, site);
  await context.setOffline(true);
  await damage(page, "A");
  expect(await status(page)).toBe(false);
  await expect(page.locator("body")).toHaveAttribute("data-ready", "false");
  await context.setOffline(false);
  expect(await status(page)).toBe(true);
  await ready(page, "A");
  await context.setOffline(true);
  expect(await board(page)).toBe("board A");
});

for (const issue of ["damaged", "missing"]) {
  test(
    "a waiting build with a " + issue + " file stays inactive until verified",
    async ({ site, page }) => {
      await start(page, site);
      await page.evaluate(() => (sessionStorage.blocked = "save pending"));
      site.publish();
      await reconnect(page);
      await expect
        .poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting))
        .toBe(true);
      await damage(page, "B", issue === "missing");
      site.publish("truncated");
      await page.evaluate(() => delete sessionStorage.blocked);
      await expect.poll(() => site.attempts).toBeGreaterThan(1);
      expect(await page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting)).toBe(
        true,
      );
      await ready(page, "A");
      expect(await board(page)).toBe("board A");
      site.publish();
      await ready(page, "B");
      expect(await board(page)).toBe("board B");
      expect(await page.evaluate(() => sessionStorage.loads)).toBe("2");
    },
  );
}
