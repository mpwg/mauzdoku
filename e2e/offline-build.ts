// SPDX-License-Identifier: AGPL-3.0-or-later

import { buildAssets } from "../scripts/build.ts";

// Playwright runs under Node. Bundle both releases in Bun, leaving dist untouched.
const [wasmPath] = new Bun.Glob("dist/mauzdoku/*/game.wasm").scanSync();
if (!wasmPath) throw new Error("Run bun run build before the offline tests");
const wasm = await Bun.file(wasmPath).bytes();
const releases = [];
for (const label of ["a", "b"]) {
  const files = await buildAssets(
    "0.1.0-" + label,
    label.repeat(40),
    "https://github.com/example/mauzdoku",
    wasm,
  );
  releases.push(
    Object.fromEntries(
      [...files].map(([path, value]) => [
        path,
        { type: Bun.file(path).type, data: Buffer.from(value).toString("base64") },
      ]),
    ),
  );
}
console.log(JSON.stringify(releases));
