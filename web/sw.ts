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
const buildId = new RegExp("^[a-f0-9]{" + __BUILD_ID__.length + "}$", "i");
const index = new URL("./index.html", scope).href;
const urls = new Map(
  __PRECACHE__.map((path) => [new URL(path, scope).href, __PRECACHE_HASHES__[path]]),
);

// Keep the hashes in their own version cache so a newer worker can still
// validate requests from a tab that has not finished saving and reloading.
const inventory = new URL("./.mauzdoku-cache-hashes", scope).href;
const hashes = JSON.stringify(Object.fromEntries(urls));

async function valid(response: Response, hash: string) {
  if (response.status !== 200 || response.redirected) return false;
  const digest = await crypto.subtle.digest("SHA-256", await response.clone().arrayBuffer());
  const actual = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return actual === hash;
}

async function verifiedFile(cache: Cache, url: string, hash: string) {
  const hit = await cache.match(url);
  if (hit && (await valid(hit, hash))) return hit;
  // Request the directory directly. Static hosts can redirect index.html.
  const response = await fetch(url === index ? scope : url, {
    cache: "no-store",
    redirect: "error",
  });
  if (!(await valid(response, hash))) throw new Error("Unverified file: " + url);
  await cache.put(url, response.clone());
  return response;
}

async function verifyBuild() {
  const cache = await caches.open(name);
  const checks = await Promise.allSettled(
    [...urls].map(([url, hash]) => verifiedFile(cache, url, hash)),
  );
  if (checks.some((check) => check.status === "rejected")) return false;
  const savedHashes = await cache.match(inventory);
  if ((await savedHashes?.text()) !== hashes) {
    await cache.put(inventory, new Response(hashes));
  }
  return true;
}

async function install() {
  if (!urls.has(index) || [...urls.keys()].some((url) => !url.startsWith(scope))) {
    throw new Error("Invalid precache paths");
  }
  const existed = await caches.has(name);
  try {
    if (!(await verifyBuild())) throw new Error("Incomplete install");
  } catch (error) {
    if (!existed) await caches.delete(name);
    throw error;
  }
}
worker.addEventListener("install", (event) => event.waitUntil(install()));

async function status(client: Client) {
  const complete = await verifyBuild().catch(() => false);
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
  const others = (await caches.keys()).filter(
    (key) => key.startsWith(prefix) && key !== name && buildId.test(key.slice(prefix.length)),
  );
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
  if (!saved.every(Boolean) || !(await verifyBuild())) return;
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

async function previousFile(request: Request, url: string, build: string) {
  const key = prefix + build;
  if (!(await caches.has(key))) return fetch(request);
  const cache = await caches.open(key);
  const record = await cache.match(inventory);
  if (record) {
    const hash = (await record.json())[url];
    return hash ? verifiedFile(cache, url, hash) : fetch(request);
  }
  // Release 1.0.0 only recorded digests in the old worker. Its original
  // responses remain usable by already open windows during migration.
  const legacy = await cache.match(url);
  if (legacy?.status === 200 && !legacy.redirected && legacy.url === url) return legacy;
  return fetch(request);
}

worker.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || !request.url.startsWith(scope)) return;
  const path = request.url.split("?")[0];
  const url = path === scope ? index : path;
  const hash = urls.get(url);
  if (hash) {
    event.respondWith(caches.open(name).then((cache) => verifiedFile(cache, url, hash)));
    return;
  }
  const build = path.slice(scope.length).split("/")[0];
  if (buildId.test(build) && path.startsWith(scope + build + "/") && request.mode !== "navigate") {
    event.respondWith(previousFile(request, url, build));
  }
});
