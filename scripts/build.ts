// SPDX-License-Identifier: AGPL-3.0-or-later

import { rm } from "node:fs/promises";
import { dirname, join } from "node:path";

export function buildVersion(
  version: string,
  head: string,
  tag?: string,
  revision?: string,
): string {
  if (!tag) return `${version}-dev+g${head.slice(0, 12)}`;
  if (tag !== `v${version}`) throw new Error(`RELEASE_TAG must match v${version}`);
  if (revision !== head) throw new Error("SOURCE_REVISION must match the full checkout SHA");
  return version;
}

export function repositoryUrl(project?: string, origin = "") {
  const remote = origin
    .trim()
    .replace(/\.git\/?$/, "")
    .match(/^(?:(?:https|ssh):\/\/(?:[^/]*@)?github\.com\/|git@github\.com:)([^/]+\/[^/]+)\/?$/i);
  const slug = project || remote?.[1] || "";
  return /^[a-z0-9._-]+\/[a-z0-9._-]+$/i.test(slug) ? `https://github.com/${slug}` : "";
}

type Asset = Uint8Array | string;
const license = "SPDX-License-Identifier: AGPL-3.0-or-later";

function digest(data: Asset): string {
  return new Bun.CryptoHasher("sha256").update(data).digest("hex");
}

async function rustNotices() {
  const { packages } = (await Bun.$`cargo metadata --format-version 1 --locked`.json()) as {
    packages: {
      name: string;
      version: string;
      manifest_path: string;
      source: string | null;
      license: string;
    }[];
  };
  const notices: string[] = [];
  for (const pkg of packages) {
    if (!pkg.source) continue;
    if (
      ![
        "MIT",
        "MIT OR Apache-2.0",
        "Unlicense OR MIT",
        "(MIT OR Apache-2.0) AND Unicode-3.0",
      ].includes(pkg.license)
    ) {
      throw new Error("Review new dependency terms for " + pkg.name);
    }
    const dir = dirname(pkg.manifest_path);
    notices.push(pkg.name + " " + pkg.version, await Bun.file(join(dir, "LICENSE-MIT")).text());
    if (pkg.license.includes("Unicode-3.0")) {
      notices.push("Unicode-3.0", await Bun.file(join(dir, "LICENSE-UNICODE")).text());
    }
  }
  return notices.join("\n\n");
}

async function bundle(entry: string, define: Record<string, string>) {
  const result = await Bun.build({
    entrypoints: [`web/${entry}.ts`],
    target: "browser",
    format: "iife",
    minify: true,
    banner: `// ${license}`,
    define,
  });
  return result.outputs[0].text();
}

export async function buildAssets(
  version: string,
  sha: string,
  repo: string,
  wasm: Uint8Array,
  localSource = !repo,
) {
  const root = new Map<string, Asset>();
  const assets = new Map<string, Asset>();
  for (const name of [
    "manifest.webmanifest",
    "apple-touch-icon.png",
    "icon-192.png",
    "icon-512.png",
    "icon.svg",
  ]) {
    root.set(`./${name}`, await Bun.file(`public/${name}`).bytes());
    if (!name.endsWith(".svg")) {
      root.set(`./${name}.license`, await Bun.file(`public/${name}.license`).bytes());
    }
  }
  root.set("./LICENSE", await Bun.file("LICENSE").bytes());
  root.set("./LICENSE.license", await Bun.file("LICENSE.license").bytes());
  if (localSource) {
    // An unpublished commit has no GitHub page. Distribute only the tracked
    // snapshot at the displayed revision, never the surrounding working tree.
    const source =
      await Bun.$`git archive --format=zip --prefix=mauzdoku/ ${sha} -- . ':(exclude)inspiration'`.quiet();
    root.set(`./mauzdoku-${sha}.zip`, source.stdout);
    root.set(`./mauzdoku-${sha}.zip.license`, `${license}\n`);
    root.set(`./commit-${sha}.txt`, `${license}\nMauzDoku ${version}\nGit ${sha}\n`);
  }
  assets.set("game.wasm", wasm);
  assets.set("rust-notices.txt", await rustNotices());
  assets.set("game.wasm.license", `${license}\n`);
  assets.set("style.css", await Bun.file("public/style.css").bytes());
  for (const [family, name] of [
    ["nunito", "nunito"],
    ["baloo-2", "baloo"],
  ]) {
    const dir = `node_modules/@fontsource-variable/${family}`;
    assets.set(
      `${name}.woff2`,
      await Bun.file(`${dir}/files/${family}-latin-wght-normal.woff2`).bytes(),
    );
    assets.set(`${name}.woff2.license`, "SPDX-License-Identifier: OFL-1.1\n");
    assets.set(`${name}-OFL.txt`, await Bun.file(`${dir}/LICENSE`).bytes());
  }

  // Include all sources in the cache key so uncommitted changes also invalidate local builds.
  const template = await Bun.file("public/index.html").text();
  const inputs = [
    Bun.version,
    version,
    sha,
    repo,
    template,
    await Bun.file(import.meta.path).text(),
  ];
  for (const [name, data] of [...root, ...assets]) inputs.push(name, digest(data));
  for (const path of [...new Bun.Glob("web/**/*.ts").scanSync()].sort()) {
    inputs.push(path, digest(await Bun.file(path).bytes()));
  }
  const id = digest(JSON.stringify(inputs)).slice(0, 20);
  const define = {
    __BUILD_ID__: JSON.stringify(id),
    __VERSION__: JSON.stringify(version),
    __SHA__: JSON.stringify(sha),
    __REPO__: JSON.stringify(repo),
    __LOCAL_SOURCE__: JSON.stringify(localSource),
  };
  root.set("./index.html", template.replaceAll("%BUILD%", id));
  for (const entry of ["main", "generate"]) assets.set(`${entry}.js`, await bundle(entry, define));
  for (const [name, data] of assets) root.set(`./${id}/${name}`, data);

  const hashes = Object.fromEntries([...root].map(([path, data]) => [path, digest(data)]));
  root.set(
    "./sw.js",
    await bundle("sw", {
      ...define,
      __PRECACHE__: JSON.stringify([...root.keys()]),
      __PRECACHE_HASHES__: JSON.stringify(hashes),
    }),
  );
  return root;
}

if (import.meta.main) {
  const { $ } = Bun;
  const { RELEASE_TAG, SOURCE_REVISION, GITHUB_REPOSITORY, CARGO_TARGET_DIR } = process.env;
  const head = (await $`git rev-parse HEAD`.text()).trim();
  const cargo = Bun.TOML.parse(await Bun.file("Cargo.toml").text()) as {
    package: { version: string };
  };
  const version = buildVersion(cargo.package.version, head, RELEASE_TAG, SOURCE_REVISION);
  const origin = await $`git remote get-url origin`.quiet().nothrow();
  const repo = repositoryUrl(GITHUB_REPOSITORY, origin.text());
  const published =
    !!GITHUB_REPOSITORY ||
    !!(await $`git branch --remotes --contains ${head} --list 'origin/*'`.text()).trim();
  await $`cargo build --release --locked --target wasm32-unknown-unknown`;
  const wasm = await Bun.file(
    `${CARGO_TARGET_DIR || "target"}/wasm32-unknown-unknown/release/mauzdoku.wasm`,
  ).bytes();
  const files = await buildAssets(version, head, repo, wasm, !repo || !published);
  await rm("dist/mauzdoku", { recursive: true, force: true });
  for (const [path, data] of files) await Bun.write(`dist/mauzdoku/${path}`, data);
  console.log(`Built MauzDoku ${version} in dist/mauzdoku/`);
}
