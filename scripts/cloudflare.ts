// SPDX-License-Identifier: AGPL-3.0-or-later

import { createHash } from "node:crypto";
import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { deploy, type RequestFn } from "./cloudflare-deploy";

const publicUrl = "https://games.gehri.xyz/mauzdoku/";

async function download(path: string, request: RequestFn) {
  const response = await request(publicUrl + path, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
  });
  if (response.status !== 200) throw new Error(`${path}: HTTP ${response.status}`);
  return response;
}

// The bundled worker embeds the precache SHA-256 map as a JSON literal.
// Never evaluate downloaded JavaScript.
function assets(worker: string) {
  const manifest = worker.match(/\{"\.\/[^{}]+\}/);
  if (!manifest) throw new Error("Missing service worker file list");
  const files: Record<string, string> = JSON.parse(manifest[0]);
  const entries = Object.entries(files).map(([name, digest]) => {
    if (!/^\.\/(?:[a-f0-9]{20}\/)?[\w-][\w.-]*$/.test(name) || name === "./sw.js") {
      throw new Error("Invalid asset path");
    }
    if (!/^[a-f0-9]{64}$/.test(digest)) throw new Error("Invalid asset checksum");
    return [name.slice(2), digest] as const;
  });
  if (
    !files["./index.html"] ||
    !files["./manifest.webmanifest"] ||
    !entries.some(([path]) => path.endsWith("/game.wasm"))
  ) {
    throw new Error("Incomplete service worker file list");
  }
  return entries;
}

function checked(path: string, bytes: Buffer, digest: string) {
  if (createHash("sha256").update(bytes).digest("hex") !== digest) {
    throw new Error(`${path}: release checksum mismatch`);
  }
  return bytes;
}

async function release(dist: string) {
  const worker = await readFile(join(dist, "sw.js"));
  const files = new Map<string, Buffer>([["sw.js", worker]]);
  for (const [path, digest] of assets(worker.toString())) {
    files.set(path, checked(path, await readFile(join(dist, path)), digest));
  }
  return files;
}

async function verify(files: Map<string, Buffer>, request: RequestFn) {
  const index = files.get("index.html");
  if (!index) throw new Error("Missing index.html");
  files.set("", index);
  await Promise.all(
    [...files].map(async ([path, local]) => {
      const response = await download(path, request);
      const cache = response.headers.get("cache-control")?.toLowerCase().split(/,\s*/) ?? [];
      const expected = path.includes("/") ? ["immutable", "max-age=31536000"] : ["no-cache"];
      if (![...expected, "no-transform"].every((directive) => cache.includes(directive))) {
        throw new Error(`${path || "/mauzdoku/"}: Cache-Control ${cache}`);
      }
      const mime = response.headers.get("content-type")?.split(";")[0];
      if (
        (path.endsWith(".wasm") && mime !== "application/wasm") ||
        (path.endsWith(".webmanifest") && mime !== "application/manifest+json")
      ) {
        throw new Error(`${path}: Content-Type ${mime}`);
      }
      if (!local.equals(Buffer.from(await response.arrayBuffer()))) {
        throw new Error(`${path || "/mauzdoku/"}: release bytes differ`);
      }
    }),
  );
  return `${publicUrl} verified ${files.size} URLs`;
}

// Keep the predecessor's manifest outside the upload directory. Only its
// versioned paths and files declared by the new build are public.
export async function readPackage(root: string) {
  const output = join(root, "target/cloudflare");
  const app = join(output, "mauzdoku");
  const previous = await readFile(join(root, "target/mauzdoku-previous-sw.js"), "utf8");
  const current = await release(app);
  const headers = await readFile(join(output, "_headers"), "utf8");
  if (
    !current.get("sw.js")?.equals(await readFile(join(root, "dist/mauzdoku/sw.js"))) ||
    headers !== (await readFile(join(root, "cloudflare/_headers"), "utf8"))
  ) {
    throw new Error("Service worker or headers changed since packaging");
  }
  const files = new Map<string, Buffer>();
  for (const [path, digest] of assets(previous)) {
    if (path.includes("/")) {
      files.set(`/mauzdoku/${path}`, checked(path, await readFile(join(app, path)), digest));
    }
  }
  for (const [path, bytes] of current) files.set(`/mauzdoku/${path}`, bytes);
  return { files, headers };
}

export async function cloudflare(
  args: string[],
  root: string,
  env: Record<string, string | undefined>,
  request: RequestFn,
) {
  const output = join(root, "target/cloudflare");
  const app = join(output, "mauzdoku");
  const dist = join(root, "dist/mauzdoku");
  if (args.length !== 1 || !["--retain-live-assets", "--verify", "--deploy"].includes(args[0]))
    throw new Error("Unsupported command");
  if (args[0] === "--verify") return verify(await release(dist), request);
  if (args[0] === "--deploy") {
    const { files, headers } = await readPackage(root);
    return deploy(files, headers, env, request);
  }
  const previous = join(root, "target/mauzdoku-previous-sw.js");
  await rm(previous, { force: true });
  await rm(output, { recursive: true, force: true });
  const files = await release(dist);
  const worker = await (await download("sw.js", request)).text();
  await Promise.all(
    assets(worker).map(async ([path, digest]) => {
      if (!path.includes("/")) return;
      const bytes =
        files.get(path) ?? Buffer.from(await (await download(path, request)).arrayBuffer());
      files.set(path, checked(path, bytes, digest));
    }),
  );
  for (const [path, bytes] of files) {
    await Bun.write(join(app, path), bytes);
  }
  await Bun.write(join(output, "_headers"), Bun.file(join(root, "cloudflare/_headers")));
  await Bun.write(previous, worker);
  return `Packaged ${files.size} MauzDoku assets`;
}

if (import.meta.main) console.log(await cloudflare(process.argv.slice(2), ".", process.env, fetch));
