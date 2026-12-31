// SPDX-License-Identifier: AGPL-3.0-or-later
import { cat } from "./cats";
function svg(body: string, box = "0 0 24 24", extra = "") {
  return `<svg aria-hidden="true" viewBox="${box}" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" ${extra}>${body}</svg>`;
}
const heart =
  '<path d="M12 21C9 19 2 14 2 8.6C2 3.2 8.6 1 12 6C15.4 1 22 3.2 22 8.6C22 14 15 19 12 21Z" fill="currentColor" stroke="var(--edge,currentColor)"/><path d="M5.5 9Q5.4 6.7 7.7 6.7" stroke="#fff9ef" stroke-width="1.7"/>';
const paw =
  '<g fill="currentColor" stroke="none"><ellipse cx="9" cy="5.8" rx="2.3" ry="3.2" transform="rotate(-12 9 6)"/><ellipse cx="15.3" cy="5.8" rx="2.3" ry="3.2" transform="rotate(12 15 6)"/><ellipse cx="3.8" cy="10.8" rx="2.2" ry="3.1" transform="rotate(-26 4 11)"/><ellipse cx="20.2" cy="10.8" rx="2.2" ry="3.1" transform="rotate(26 20 11)"/><path d="M12 10C8.5 10 5 15.4 5 18C5 23 10 20 12 20S19 23 19 18C19 15.4 15.5 10 12 10Z"/></g>';
const spark =
  '<path d="M12 1Q13.5 10.5 22 12Q13.5 13.5 12 23Q10.5 13.5 2 12Q10.5 10.5 12 1Z" fill="currentColor" stroke="none"/>';
export const icon = {
  settings: svg(
    '<path d="M9.3 2.8Q12 1.8 14.7 2.8L15.3 5.2L17 6.2L19.6 5.8Q21.2 7.6 21.8 10L20 11.6V13.4L21.5 15.5Q20.9 18 18.9 19.2L16.6 18.5L14.9 19.4L14.2 21.6Q12 22.4 9.5 21.6L8.7 19.3L7 18.4L4.9 19Q3 17.5 2.3 15L4 13.3V11.1L2.3 9.4Q3 7 4.8 5.5L7 6.2L8.7 5.2Z" fill="#eadbd2"/><circle cx="12" cy="12" r="3.65" fill="#fffcf4"/>',
  ),
  help: svg(
    '<path d="M6.5 8C7.2 1.3 18.9 2.2 17.3 9C16.6 11.7 12 11 12 15" stroke-width="3.5"/><circle cx="12" cy="20" r="1.85" fill="currentColor" stroke="none"/>',
  ),
  restart: svg('<path d="M4.6 10A8.4 8.4 0 1 1 5 16M3.3 4.8V10.6H9.2" stroke-width="2.65"/>'),
  bulb: svg(
    '<path fill="#fff3ac" d="M8.8 17C8.8 13.5 5.5 13.5 5.5 9A6.5 6.5 0 0 1 18.5 9C18.5 13.5 15.2 13.5 15.2 17Z"/><path d="M9 19.6H15M11 22H13M9 9Q9 6.5 11.4 6.2" /><path d="M2 3L3 4M21 4L22 3M1 10H2M22 10H23" stroke-width="1.7"/>',
  ),
  heart: svg(heart),
  paw: svg(paw),
  spark: svg(spark),
  infinity: svg(
    '<path d="M12 12C9.5 9 8.1 7 5.5 7C-.4 7-.4 17 5.5 17C10 17 14 7 18.5 7C24.4 7 24.4 17 18.5 17C16 17 14.5 15 12 12" stroke-width="2.7"/>',
  ),
  close: svg('<path d="M6 6L18 18M6 18L18 6" stroke-width="2.8"/>'),
  wrong: svg(
    '<circle cx="12" cy="12" r="10" fill="#e2515e" stroke="#97334b" stroke-width="1"/><path d="M8.5 8.5L15.5 15.5M8.5 15.5L15.5 8.5" stroke="white" stroke-width="2.8"/>',
  ),
  check: svg('<path d="M4 13L9 18L20 6" stroke-width="3"/>'),
  star: svg(
    '<path d="M11 2.4Q12 .6 13 2.4L15.6 7.6L21.4 8.5Q23.5 8.8 22 10.6L17.9 14.7L18.9 20.5Q19.2 22.8 17 21.6L12 19L7 21.6Q4.8 22.8 5.1 20.5L6.1 14.7L2 10.6Q.5 8.8 2.6 8.5L8.4 7.6Z" fill="currentColor" stroke-width="1.4" stroke="var(--edge)"/><path d="M10 10L11.8 6.5" stroke-width="1.4" stroke="#fff"/>',
  ),
};
const yarn = svg(
  '<circle cx="56" cy="28" r="24"/><path d="M79 22Q43 30 48 50M76 15Q37 21 41 46M69 8Q34 16 35 38M52 5Q64 4 68 8M40 11L43 14M50 24Q41 21 34 22M45 30L33 28M42 37L34 33M56 50Q54 31 80 29M64 50Q62 39 78 36M65 50C38 77 19 46 29 45C40 43 23 71 3 59"/>',
  "0 0 85 70",
);
const fish = svg(
  '<path d="M14 16C11 12 3 6 2 9Q0 17 2 25Q4 29 14 16L44 16M44 5Q58 3 65 16Q58 29 44 27ZM23 10L19 16L23 22M31 8L27 16L31 24M39 7L35 16L39 25M53 13H54"/>',
  "0 0 68 32",
);
const whisker = svg('<path d="M2 2L14 10M1 15L13 16M6 26L15 22" stroke-width="3"/>', "0 0 18 29");
export function backdrop() {
  return (
    '<div class="decor" aria-hidden="true">' +
    [
      icon.paw,
      yarn,
      fish,
      icon.paw,
      icon.paw,
      fish,
      yarn,
      icon.paw,
      icon.spark,
      icon.spark,
      icon.spark,
      icon.spark,
    ]
      .map((s, i) => `<i class="d${i}">${s}</i>`)
      .join("") +
    "</div>"
  );
}
export function logo() {
  return `<h1 aria-label="MauzDoku"><i>${whisker}</i><span data-word="Mauz">Mauz</span><span data-word="Doku">Doku</span><i>${whisker}</i><b>${icon.spark}</b></h1>`;
}
export function mascot(index: number) {
  return `<span class="mascot" aria-hidden="true">${cat(index)}<i></i><i></i></span>`;
}
export function boundaries(size: number, regions: number[]) {
  let outline = "";
  for (let i = 0; i < regions.length; i++) {
    const x = i % size,
      y = Math.floor(i / size);
    if (x && regions[i - 1] !== regions[i]) outline += `M${x} ${y}v1`;
    if (y && regions[i - size] !== regions[i]) outline += `M${x} ${y}h1`;
  }
  return svg(
    `<path d="${outline}" vector-effect="non-scaling-stroke"/>`,
    `0 0 ${size} ${size}`,
    'class="boundaries"',
  );
}
