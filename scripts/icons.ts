// SPDX-License-Identifier: AGPL-3.0-or-later

import { Resvg } from "@resvg/resvg-js";
import { cat } from "../web/cats";

// Leave room for circular launcher masks, including around the tips of the ears.
const license = "SPDX-License-Identifier: AGPL-3.0-or-later";
const icon = `<!-- ${license} -->
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 112 112">
  <defs>
    <linearGradient id="peach" x2=".28" y2="1">
      <stop stop-color="#fff3ba"/>
      <stop offset=".62" stop-color="#ffd38d"/>
      <stop offset="1" stop-color="#ffab89"/>
    </linearGradient>
    <path id="star" d="M0 -7Q1 -1 5 0Q1 1 0 7Q-1 1 -5 0Q-1 -1 0 -7Z"/>
  </defs>
  <rect width="112" height="112" fill="url(#peach)"/>
  <g fill="#fffdf3" stroke="#fffdf3" stroke-linejoin="round">
    <use href="#star" transform="translate(12 45) scale(.8)"/>
    <use href="#star" transform="translate(99 38)"/>
    <use href="#star" transform="translate(92 90) scale(.65)"/>
    <circle cx="17" cy="84" r="1.7"/>
    <circle cx="98" cy="81" r="1.2"/>
  </g>
  <svg x="16" y="20" width="80" height="80">${cat(0)}</svg>
</svg>
`;

const assets = new URL("../public/", import.meta.url);
await Bun.write(new URL("icon.svg", assets), icon);
for (const size of [180, 192, 512]) {
  const name = size === 180 ? "apple-touch-icon.png" : `icon-${size}.png`;
  const image = new Resvg(icon, {
    fitTo: { mode: "width", value: size },
    font: { loadSystemFonts: false },
  }).render();
  await Bun.write(new URL(name, assets), image.asPng());
  await Bun.write(new URL(`${name}.license`, assets), `${license}\n`);
}
