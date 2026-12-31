// SPDX-License-Identifier: AGPL-3.0-or-later

import { onTestFinished, test } from "bun:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cloudflare } from "./cloudflare";

const publicUrl = "https://games.gehri.xyz/mauzdoku/";
const previousPath = "aaaabbbbccccddddeeee/game.wasm";
const wasmPath = "99999999999999999999/game.wasm";
const wasm = Buffer.from([0, 97, 115, 109, 0, 254, 255]);
const headers =
  "# SPDX-License-Identifier: AGPL-3.0-or-later\n/mauzdoku/\n  Cache-Control: no-cache, no-transform\n";
const sha = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
function worker(index: string, path: string, bytes: string | Buffer) {
  const hashes = {
    "./manifest.webmanifest": sha("{}"),
    "./index.html": sha(index),
    ["./" + path]: sha(bytes),
  };
  return "(()=>{let a=" + JSON.stringify(hashes) + "[x]})();";
}
const previous = worker("old entry", previousPath, "old");
const current = worker("new entry", wasmPath, wasm);
const files: Record<string, Buffer<ArrayBuffer> | string> = {
  "manifest.webmanifest": "{}",
  "index.html": "new entry",
  "sw.js": current,
  [wasmPath]: wasm,
};

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "mauzdoku-release-"));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "cloudflare"));
  await writeFile(join(root, "cloudflare/_headers"), headers);
  for (const [path, bytes] of Object.entries(files)) {
    await Bun.write(join(root, "dist/mauzdoku", path), bytes);
  }
  return root;
}

async function prepare(root: string, body = "old", sw = previous) {
  await cloudflare(["--retain-live-assets"], root, {}, async (url, options) => {
    assert.equal(new Headers(options.headers).has("authorization"), false);
    assert.equal(options.redirect, "error");
    if (url === publicUrl + "sw.js") return new Response(sw);
    assert.equal(url, publicUrl + previousPath);
    return new Response(body);
  });
}

test("keep only checked versioned resources from the previous release, leaving dist unchanged", async () => {
  const root = await fixture();
  await prepare(root);
  const output = join(root, "target/cloudflare");
  assert.equal(await readFile(join(output, "_headers"), "utf8"), headers);
  for (const [path, bytes] of Object.entries({ ...files, [previousPath]: "old" })) {
    assert.deepEqual(await readFile(join(output, "mauzdoku", path)), Buffer.from(bytes));
  }
  assert.deepEqual((await readdir(join(root, "dist/mauzdoku"))).sort(), [
    "99999999999999999999",
    "index.html",
    "manifest.webmanifest",
    "sw.js",
  ]);
});

test("do not package corrupt downloads, altered builds, or incomplete previous manifests", async () => {
  const root = await fixture();
  await assert.rejects(prepare(root, "bad"), /checksum/);
  await assert.rejects(
    prepare(root, "old", previous.replace(previousPath, "../outside")),
    /asset path/,
  );
  await assert.rejects(
    prepare(root, "old", previous.replace(previousPath, "index2.html")),
    /incomplete/i,
  );
  await writeFile(join(root, "dist/mauzdoku/index.html"), "bad");
  await assert.rejects(prepare(root), /checksum/);
});

test("verify the entry URL and every release file, rejecting stale bytes and broken cache or MIME headers", async () => {
  const root = await fixture();
  for (const problem of ["none", "mime", "manifest", "immutable", "transform", "body", "root"]) {
    const seen: string[] = [];
    const result = cloudflare(["--verify"], root, {}, async (url, options) => {
      assert.equal(options.redirect, "error");
      assert.equal(new Headers(options.headers).has("authorization"), false);
      const path = url.slice(publicUrl.length);
      seen.push(path);
      const cache =
        path === wasmPath && problem !== "immutable"
          ? "public, max-age=31536000, immutable"
          : "no-cache";
      const mime =
        path === wasmPath && problem !== "mime"
          ? "application/wasm"
          : path === "manifest.webmanifest" && problem !== "manifest"
            ? "application/manifest+json"
            : "text/html";
      const corrupt = (problem === "body" && path === "sw.js") || (problem === "root" && !path);
      return new Response(corrupt ? "stale" : files[path || "index.html"], {
        headers: {
          "cache-control": cache + (problem === "transform" ? "" : ", no-transform"),
          "content-type": mime,
        },
      });
    });
    if (problem === "none") {
      await result;
      assert.deepEqual(seen.sort(), ["", ...Object.keys(files)].sort());
    } else await assert.rejects(result);
  }
});
