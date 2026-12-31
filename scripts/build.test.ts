// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "bun:test";
import { buildAssets, buildVersion } from "./build";

const head = "123456789abc0123456789abcdef0123456789ab";

test("untagged builds show the development version and the short commit", () => {
  expect(buildVersion("1.2.3", head)).toBe("1.2.3-dev+g123456789abc");
});

test("only a matching tag and full checkout revision produce a release", () => {
  expect(buildVersion("1.2.3", head, "v1.2.3", head)).toBe("1.2.3");
  expect(() => buildVersion("1.2.3", head, "v1.2.4", head)).toThrow("RELEASE_TAG");
  expect(() => buildVersion("1.2.3", head, "v1.2.3")).toThrow("SOURCE_REVISION");
  expect(() => buildVersion("1.2.3", head, "v1.2.3", "123456789abc")).toThrow("SOURCE_REVISION");
  expect(() => buildVersion("1.2.3", head, "v1.2.3", "a".repeat(40))).toThrow("SOURCE_REVISION");
});

test("the entry page resolves every asset within the game and a changed Wasm gets a new URL", async () => {
  const wasm = Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0);
  const updated = Uint8Array.of(...wasm, 0, 2, 1, 65);
  const before = await buildAssets("1.2.3", head, "https://github.com/example/game", wasm);
  const after = await buildAssets("1.2.3", head, "https://github.com/example/game", updated);
  expect(before.get("./index.html")).not.toEqual(after.get("./index.html"));
  const links: string[] = [];
  const page = String(before.get("./index.html"));
  new HTMLRewriter()
    .on("script,link", {
      element(el) {
        links.push(el.getAttribute("src") || el.getAttribute("href") || "");
      },
    })
    .transform(page);
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) expect(before.has(link), link).toBe(true);
  const base = links.find((path) => path.endsWith("/main.js"))?.replace(/main\.js$/, "");
  expect(before.get(`${base}game.wasm`)).toEqual(wasm);
  expect(before.has(`${base}generate.js`)).toBe(true);
  expect(before.has("./sw.js")).toBe(true);
  expect(before.get("./LICENSE")).toEqual(await Bun.file("LICENSE").bytes());
  expect([...before.keys()].filter((name) => name.endsWith(".license"))).toEqual([]);
  const notices = before.get(`${base}rust-notices.txt`);
  for (const name of [
    "serde_json",
    "memchr",
    "zmij",
    "Unicode-3.0",
    "Permission is hereby granted",
  ]) {
    expect(notices).toContain(name);
  }
  for (const [file, family] of [
    ["nunito", "nunito"],
    ["baloo", "baloo-2"],
  ]) {
    const font = `${base}${file}.woff2`;
    expect(before.has(font)).toBe(true);
    const license = await Bun.file(`node_modules/@fontsource-variable/${family}/LICENSE`).bytes();
    expect(before.get(`${base}${file}-OFL.txt`)).toEqual(license);
  }
});

test("local source archives omit sidecars even when the checkout still tracks them", async () => {
  const sha = (await Bun.$`git rev-parse HEAD`.text()).trim();
  const files = await buildAssets("1.2.3", sha, "", Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0));
  const archive = files.get(`./mauzdoku-${sha}.zip`);
  if (!(archive instanceof Uint8Array)) throw new Error("Missing source archive");
  const source = await new Bun.Archive(archive).files();
  expect(source.has("mauzdoku/LICENSE")).toBe(true);
  expect([...source.keys()].filter((name) => name.endsWith(".license"))).toEqual([]);
  expect([...files.keys()].filter((name) => name.endsWith(".license"))).toEqual([]);
});

test("resolve GitHub project links from CI and local Git without leaking credentials", async () => {
  const { repositoryUrl } = await import("./build");
  expect(repositoryUrl("mpwg/mauzdoku", "git@github.com:someone/fork.git")).toBe(
    "https://github.com/mpwg/mauzdoku",
  );
  for (const origin of [
    "https://github.com/mpwg/mauzdoku.git",
    "git@github.com:mpwg/mauzdoku.git",
    "ssh://git@github.com/mpwg/mauzdoku",
    "https://user:token@github.com/mpwg/mauzdoku.git",
  ]) {
    expect(repositoryUrl(undefined, origin)).toBe("https://github.com/mpwg/mauzdoku");
  }
  expect(repositoryUrl(undefined, "")).toBe("");
  expect(repositoryUrl(undefined, "https://other.invalid/example/project.git")).toBe("");
});

test("the shared games catalog can read both descriptions and load the game icon", async () => {
  const manifest = await Bun.file("public/manifest.webmanifest").json();
  expect(manifest.name).toBe("MauzDoku");
  expect(manifest.games).toEqual({
    de: "Finde die versteckten Katzen im bunten Raster.",
    en: "Find the hidden cats in the colorful grid.",
    theme: "cat",
  });
  expect(manifest.icons).toContainEqual({
    src: "./icon.svg",
    type: "image/svg+xml",
    sizes: "any",
  });
  expect(await Bun.file("public/icon.svg").exists()).toBe(true);
});
