// SPDX-License-Identifier: AGPL-3.0-or-later
/// <reference lib="webworker" />

export {};

declare const __BUILD_ID__: string;
declare const __PRECACHE__: string[];
declare const __PRECACHE_HASHES__: Record<string, string>;

const worker = globalThis as unknown as ServiceWorkerGlobalScope;
const scope = worker.registration.scope;
const prefix = "mauzdoku:" + scope + "#";
const name = prefix + __BUILD_ID__;
const index = new URL("./index.html", scope).href;
const urls = new Map(
  __PRECACHE__.map((path) => [new URL(path, scope).href, __PRECACHE_HASHES__[path]]),
);

async function download(url: string, hash: string) {
  const response = await fetch(url, { cache: "no-store" });
  if (response.status !== 200 || !response.url.startsWith(scope)) throw new Error("Missing file");
  const digest = await crypto.subtle.digest("SHA-256", await response.clone().arrayBuffer());
  const actual = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (actual !== hash) throw new Error("Unexpected content");
  return response;
}

async function populate(cache: Cache, files: [string, string][]) {
  const results = await Promise.allSettled(
    files.map(async ([url, hash]) => {
      await cache.put(url, await download(url, hash));
    }),
  );
  return results.every((result) => result.status === "fulfilled");
}

async function install() {
  if (!urls.has(index) || [...urls.keys()].some((url) => !url.startsWith(scope))) {
    throw new Error("Invalid precache paths");
  }
  const existed = await caches.has(name);
  if (!(await populate(await caches.open(name), [...urls]))) {
    if (!existed) await caches.delete(name);
    throw new Error("Incomplete install");
  }
}
worker.addEventListener("install", (event) => event.waitUntil(install()));

async function status(client: Client) {
  const cache = await caches.open(name);
  const current = new Set((await cache.keys()).map((key) => key.url));
  const missing = [...urls].filter(([url]) => !current.has(url));
  const complete = !missing.length || (await populate(cache, missing));
  client.postMessage({ type: "mauzdoku:current", version: __BUILD_ID__, complete });
  return complete;
}

async function windows() {
  const clients = await worker.clients.matchAll({ includeUncontrolled: true, type: "window" });
  return clients.filter((client) => {
    const path = client.url.split(/[?#]/)[0];
    return path === scope || path === index;
  });
}

// Keep an unresponsive or suspended window on the current build.
function ask(client: Client, request: string, expected: unknown) {
  return new Promise<boolean>((resolve) => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => finish(false), 2500);
    function finish(ok: boolean) {
      clearTimeout(timeout);
      channel.port1.close();
      resolve(ok);
    }
    channel.port1.onmessage = (event) => finish(event.data === expected);
    client.postMessage(request, [channel.port2]);
  });
}

async function clean(complete: boolean) {
  const registration = worker.registration;
  const active = registration.active;
  if (!complete || !active || registration.installing || registration.waiting) return;
  const others = (await caches.keys()).filter((key) => key.startsWith(prefix) && key !== name);
  if (!others.length) return;
  const pages = await windows();
  const current = await Promise.all(
    pages.map((client) => ask(client, "mauzdoku:version", __BUILD_ID__)),
  );
  if (
    !current.every(Boolean) ||
    registration.active !== active ||
    registration.installing ||
    registration.waiting
  )
    return;
  await Promise.all(others.map((key) => caches.delete(key)));
}

let switching: Promise<void> | undefined;
async function switchBuild() {
  const pages = await windows();
  const saved = await Promise.all(pages.map((client) => ask(client, "mauzdoku:prepare", true)));
  if (!saved.every(Boolean)) return;
  const acknowledged = new Set(pages.map((client) => client.id));
  if ((await windows()).every((client) => acknowledged.has(client.id))) await worker.skipWaiting();
}

async function activate() {
  const pages = await windows();
  const current = await Promise.all(
    pages.map((client) => ask(client, "mauzdoku:version", __BUILD_ID__)),
  );
  if (current.every(Boolean)) await worker.clients.claim();
  await Promise.all(pages.map(status));
}

worker.addEventListener("activate", (event) => event.waitUntil(activate()));

worker.addEventListener("message", (event) => {
  const client = event.source as Client;
  if (!client?.url?.startsWith(scope)) return;
  if (event.data === "mauzdoku:switch") {
    switching ??= switchBuild().finally(() => {
      switching = undefined;
    });
    event.waitUntil(switching);
  }
  if (event.data === "mauzdoku:status") {
    event.waitUntil(status(client).then(clean));
  }
});

worker.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(scope)) return;
  const path = request.url.split("?")[0];
  const url = path === scope ? index : path;
  const hash = urls.get(url);
  if (!hash) {
    // Older windows may still need files from their own version directory.
    const build = path.slice(scope.length).split("/")[0];
    if (path.startsWith(scope + build + "/") && request.mode !== "navigate") {
      event.respondWith(
        caches.match(url, { cacheName: prefix + build }).then((hit) => hit ?? fetch(request)),
      );
    }
    return;
  }
  event.respondWith(
    (async () => {
      const cache = await caches.open(name);
      const hit = await cache.match(url);
      if (hit) return hit;
      const response = await download(url, hash);
      await cache.put(url, response.clone());
      return response;
    })(),
  );
});
