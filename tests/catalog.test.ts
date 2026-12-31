// SPDX-License-Identifier: AGPL-3.0-or-later
import { expect, test } from "bun:test";
import { catalog, preferred } from "../web/catalog";
test("choose the first supported language, default to English", () => {
  expect(preferred(["it", "de-AT", "en"])).toBe("de");
  expect(preferred(["en-US", "de-CH"])).toBe("en");
  expect(preferred(["es-ES"])).toBe("en");
});
test("match every translated key and named placeholder", () => {
  expect(Object.keys(catalog.de).sort()).toEqual(Object.keys(catalog.en).sort());
  for (const key of Object.keys(catalog.en) as (keyof typeof catalog.en)[]) {
    const slots = (s: string) => s.match(/\{\w+\}/g)?.sort() ?? [];
    expect(catalog.de[key].length).toBeGreaterThan(0);
    expect(slots(catalog.en[key])).toEqual(slots(catalog.de[key]));
  }
  expect(Object.keys(catalog.en).length).toBeGreaterThan(40);
});
