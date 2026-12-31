// SPDX-License-Identifier: AGPL-3.0-or-later
import { loadEngine } from "./core";
const engine = loadEngine("./game.wasm");
self.onmessage = async ({ data: { size, seed } }: MessageEvent<{ size: number; seed: number }>) => {
  const puzzle = (await engine).generate(size, seed);
  self.postMessage({ size, puzzle });
};
