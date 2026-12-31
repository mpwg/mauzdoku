// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "bun:test";
import { mkdtemp, readdir, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { cat } from "../web/cats";

test("the launcher generator writes only the four icons", async () => {
  const dir = await mkdtemp(join(tmpdir(), "mauzdoku-icons-"));
  try {
    await symlink(join(import.meta.dir, "../node_modules"), join(dir, "node_modules"), "dir");
    await symlink(join(import.meta.dir, "../web"), join(dir, "web"), "dir");
    const script = join(dir, "scripts/icons.ts");
    await Bun.write(script, Bun.file(join(import.meta.dir, "../scripts/icons.ts")));
    await Bun.$`bun ${script}`;
    expect((await readdir(join(dir, "public"))).sort()).toEqual([
      "apple-touch-icon.png",
      "icon-192.png",
      "icon-512.png",
      "icon.svg",
    ]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("the largest puzzle has twelve distinct portraits even at 24 pixels", () => {
  const portraits = new Set<string>();
  for (let index = 0; index < 12; index++) {
    const image = new Resvg(cat(index), {
      fitTo: { mode: "width", value: 24 },
      font: { loadSystemFonts: false },
    }).render();
    expect(image.height).toBe(24);
    const alpha = image.pixels.filter((_, offset) => offset % 4 === 3);
    expect(alpha[12 * 24 + 12]).toBe(255);
    expect(alpha[0]).toBe(0);
    portraits.add(image.pixels.toString("base64"));
  }
  expect(portraits.size).toBe(12);
});

test("the launcher icons have an opaque square background and a mask-safe face", async () => {
  for (const [file, size] of [
    ["icon.svg", 512],
    ["icon-192.png", 192],
    ["icon-512.png", 512],
    ["apple-touch-icon.png", 180],
  ] as const) {
    const icon = Bun.file(new URL(`../public/${file}`, import.meta.url));
    expect(await icon.exists(), file).toBe(true);
    const bytes = Buffer.from(await icon.arrayBuffer());
    let svg: string;
    if (file.endsWith(".png")) {
      expect(bytes.readUInt32BE(16)).toBe(size);
      expect(bytes.readUInt32BE(20)).toBe(size);
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
        <image width="${size}" height="${size}" href="data:image/png;base64,${bytes.toString("base64")}"/>
      </svg>`;
    } else svg = bytes.toString();

    const image = new Resvg(svg, { font: { loadSystemFonts: false } }).render();
    expect(image.width).toBe(size);
    expect(image.height).toBe(size);
    const pixels = image.pixels;
    // The dark outline must stay inside the central 80% diameter safe circle.
    let furthestInk = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] !== 255) throw new Error(`${file} has a transparent pixel`);
      if (pixels[i] > 120) continue;
      const x = (i / 4) % size;
      const y = Math.floor(i / 4 / size);
      furthestInk = Math.max(furthestInk, Math.hypot(x - size / 2, y - size / 2));
    }
    expect(furthestInk, file).toBeGreaterThan(size * 0.3);
    expect(furthestInk, file).toBeLessThan(size * 0.4);
  }
});
