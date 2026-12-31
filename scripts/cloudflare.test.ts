// SPDX-License-Identifier: AGPL-3.0-or-later

import { onTestFinished, test } from "bun:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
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
    [`./${path}`]: sha(bytes),
  };
  return `(()=>{let a=${JSON.stringify(hashes)}[x]})();`;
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
    if (url === `${publicUrl}sw.js`) return new Response(sw);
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

const env = {
  CLOUDFLARE_API_TOKEN: "test-only",
  CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
  RELEASE_TAG: "v1.2.3",
};
const api = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/workers`;
const script = `${api}/scripts/mauzdoku`;
const version = `${api}/workers/mauzdoku/versions/latest`;
const session = `${script}/assets-upload-session`;
const upload = `${api}/assets/upload?base64=true`;
const redirects = "/mauzdoku/ /mauzdoku/index.html 200\n";
const live = {
  id: "initial",
  compatibility_date: "2026-01-01",
  assets: {
    config: {
      base_path: "/",
      run_worker_first: false,
      html_handling: "none",
      not_found_handling: "none",
      _redirects: redirects,
    },
  },
};
const ok = (result: object, status = 200) => Response.json({ success: true, result }, { status });

test("publish just the checked files to the existing static Worker and keep the game entry rewrite", async () => {
  const root = await fixture();
  await prepare(root);
  await writeFile(join(root, "target/cloudflare/mauzdoku/stray"), "exclude");
  const calls: string[] = [];
  const hash = sha(`${wasm.toString("base64")}wasm`).slice(0, 32);
  await cloudflare(["--deploy"], root, env, async (url, options) => {
    calls.push(`${options.method} ${url}`);
    assert.equal(options.redirect, "error");
    const token = url === upload ? "session-jwt" : env.CLOUDFLARE_API_TOKEN;
    assert.equal(new Headers(options.headers).get("authorization"), `Bearer ${token}`);
    if (url === version) return ok(live);
    if (url === session) {
      const { manifest } = JSON.parse(String(options.body));
      assert.deepEqual(
        Object.keys(manifest).sort(),
        [previousPath, ...Object.keys(files)].map((path) => `/mauzdoku/${path}`).sort(),
      );
      assert.deepEqual(manifest[`/mauzdoku/${wasmPath}`], { hash, size: wasm.length });
      return ok({ jwt: "session-jwt", buckets: [[hash]] });
    }
    const form = await new Request(url, options).formData();
    if (url === upload) {
      assert.deepEqual([...form.keys()], [hash]);
      const part = form.get(hash);
      assert.ok(part instanceof File);
      assert.equal(part.type, "application/wasm");
      assert.deepEqual(Buffer.from(await part.text(), "base64"), wasm);
      return ok({ jwt: "completed" }, 201);
    }
    assert.equal(url, script);
    assert.deepEqual([...form.keys()], ["metadata"]);
    const part = form.get("metadata");
    assert.ok(part instanceof Blob);
    assert.deepEqual(JSON.parse(await part.text()), {
      compatibility_date: "2026-01-01",
      annotations: { "workers/tag": env.RELEASE_TAG },
      assets: {
        jwt: "completed",
        config: {
          _headers: headers,
          _redirects: redirects,
          html_handling: "none",
          not_found_handling: "none",
        },
      },
    });
    return ok({ id: "mauzdoku", has_assets: true });
  });
  assert.deepEqual(calls, [`GET ${version}`, `POST ${session}`, `POST ${upload}`, `PUT ${script}`]);
});

test("reject altered versioned or root files before contacting Cloudflare", async () => {
  const root = await fixture();
  for (const path of [previousPath, "index.html"]) {
    await prepare(root);
    await writeFile(join(root, "target/cloudflare/mauzdoku", path), "corrupt");
    await assert.rejects(
      cloudflare(["--deploy"], root, env, async () => assert.fail("Unexpected API call")),
      /checksum/i,
    );
  }
});

test("do not activate a missing or scripted Worker, an unknown hash or an unfinished upload", async () => {
  const root = await fixture();
  await prepare(root);
  for (const problem of ["missing", "module", "bindings", "unknown", "incomplete", "failure"]) {
    let writes = 0;
    await assert.rejects(
      cloudflare(["--deploy"], root, env, async (url, options) => {
        if (options.method === "PUT") writes++;
        if (url === version) {
          if (problem === "missing") return new Response("missing", { status: 404 });
          if (problem === "module") return ok({ ...live, main_module: "entry.js" });
          if (problem === "bindings") return ok({ ...live, bindings: [{ type: "kv_namespace" }] });
          return ok(live);
        }
        if (url === session) {
          if (problem === "failure")
            return Response.json({
              success: false,
              errors: [{ message: env.CLOUDFLARE_API_TOKEN }],
            });
          const hash = JSON.parse(String(options.body)).manifest["/mauzdoku/sw.js"].hash;
          return ok({ jwt: "session", buckets: [[problem === "unknown" ? "other" : hash]] });
        }
        return ok({}, 202);
      }),
      (error: Error) =>
        !error.message.includes(env.CLOUDFLARE_API_TOKEN) && !error.message.includes("Unsupported"),
    );
    assert.equal(writes, 0, problem);
  }
});

test("reuse the session JWT for cached files and confirm a lost PUT response without replaying it", async () => {
  const root = await fixture();
  await prepare(root);
  for (const active of ["new", "old"]) {
    let writes = 0;
    let token = "";
    const action = cloudflare(["--deploy"], root, env, async (url, options) => {
      if (url === version)
        return writes === 0
          ? ok(live)
          : ok({ ...live, id: "new", annotations: { "workers/tag": env.RELEASE_TAG } });
      if (url === session) return ok({ buckets: [], jwt: "unchanged" });
      if (url === `${script}/deployments`)
        return ok({ deployments: [{ versions: [{ version_id: active, percentage: 100 }] }] });
      assert.equal(options.method, "PUT");
      writes++;
      const part = (await new Request(url, options).formData()).get("metadata");
      assert.ok(part instanceof File);
      token = JSON.parse(await part.text()).assets.jwt;
      throw new Error("connection lost");
    });
    if (active === "new") await action;
    else await assert.rejects(action, /unconfirmed/i);
    assert.equal(writes, 1);
    assert.equal(token, "unchanged");
  }
});

test("do not publish a modified service worker or header policy even if precache hashes still match", async () => {
  const root = await fixture();
  for (const path of ["mauzdoku/sw.js", "_headers"]) {
    await prepare(root);
    const file = join(root, "target/cloudflare", path);
    await writeFile(file, `${await readFile(file, "utf8")}\nchanged\n`);
    await assert.rejects(
      cloudflare(["--deploy"], root, env, async () => assert.fail("Unexpected API call")),
      /changed/i,
    );
  }
});
