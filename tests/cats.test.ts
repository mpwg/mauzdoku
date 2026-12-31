// SPDX-License-Identifier: AGPL-3.0-or-later

import { expect, test } from "bun:test";
import { Resvg } from "@resvg/resvg-js";
import { cat } from "../web/cats";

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
