// SPDX-License-Identifier: AGPL-3.0-or-later

const ink = "#482f43";
const cream = "#fff8e9";
const head =
  "M10 34C9 27 8 10 13 8C17 6 25 12 31 18Q40 16 49 18C55 12 63 6 67 8C72 10 71 27 70 34C80 54 68 70 40 70S0 54 10 34Z";

function patch(color: string, d: string) {
  return `<path fill="${color}" d="${d}"/>`;
}

function pair(left: string) {
  return `${left}<g transform="translate(80 0) scale(-1 1)">${left}</g>`;
}

const ears = pair(patch("#ff9d98", "M16 28Q13 19 16 15Q20 15 25 22Q19 24 16 28Z"));
const sheen = pair(patch("#ffffff50", "M12 30Q9 8 15 9Q22 10 29 18Q13 4 12 30Z"));
const shade = patch("#a0454926", "M7 47C7 76 73 76 73 47C69 71 11 71 7 47Z");
const bib = patch(cream, "M14 62C24 57 29 40 40 42C51 40 56 57 66 62C56 73 24 73 14 62Z");
const blaze = patch(cream, "M12 60C32 55 31 25 40 25S48 55 68 60C58 73 22 73 12 60Z");

function tabby(color: string) {
  return (
    patch(color, "M35 18Q40 17 45 18Q40 41 35 18Z") +
    pair(patch(color, "M25 19L27 14L31 18Q34 36 25 19Z M9 36Q27 41 7 42Z M7 45Q22 45 8 50Z"))
  );
}

function calico(left: string, right: string) {
  return (
    patch(left, "M10 34C9 27 8 10 13 8C17 6 25 12 31 18L38 17C35 36 18 28 10 34Z") +
    patch(right, "M46 18H49C55 12 63 6 67 8C72 10 71 27 70 34L73 41C57 29 44 38 46 18Z")
  );
}

function eye(x: number, iris = "#805567") {
  return `<g transform="translate(${x} 41)">
    <ellipse rx="5.5" ry="6.5" fill="#352437"/>
    <path d="M-4 2Q0 5 4 2Q0 9 -4 2Z" fill="${iris}"/>
    <circle cx="-1.7" cy="-2.5" r="1.85" fill="white"/>
  </g>`;
}

const bright = eye(26) + eye(54);
const blue = eye(26, "#72d3db") + eye(54, "#72d3db");
const happy = pair(`<path d="M20 43Q26 33 32 43" stroke="${ink}" stroke-width="4" fill="none"/>`);
const wink =
  eye(26) + `<path d="M49 42Q53 38 59 41" stroke="${ink}" stroke-width="4" fill="none"/>`;
const sleepy = pair(
  `<path d="M20 39Q26 47 32 40" stroke="${ink}" stroke-width="3.6" fill="none"/>`,
);
const cheeks = pair('<ellipse cx="20" cy="50.5" rx="5.7" ry="3" fill="#ff8988" opacity=".85"/>');
const nose = patch(ink, "M36.5 45Q36 43 40 43T43.5 45L41 47.5Q40 48.5 39 47.5Z");
const smile = `<path d="M33 49Q36 54 40 48Q44 54 47 49" stroke="${ink}" stroke-width="2.6" fill="none"/>`;
const laugh =
  patch(ink, "M33 50H47C46 63 34 63 33 50Z") +
  patch("#ff8c91", "M36 55Q40 52 44 55Q40 61 36 55Z") +
  smile;
const tongue =
  `<path d="M36 50V53C36 59 44 59 44 53V50" stroke="${ink}" stroke-width="2.4" fill="#ff8c91"/>` +
  smile;

function sticker(fur: string, pattern: string, eyes: string, mouth: string) {
  // All shapes are local to the SVG so repeated portraits need no document IDs.
  return `<svg xmlns="http://www.w3.org/2000/svg" class="kitty" aria-hidden="true" viewBox="0 0 80 80" stroke-linecap="round" stroke-linejoin="round">
    <path d="${head}" transform="translate(0 3)" stroke="#492a4d" stroke-width="9" opacity=".18"/>
    <path d="${head}" fill="white" stroke="white" stroke-width="9"/>
    ${patch(fur, head)}${pattern}${ears}${sheen}${shade}
    <path d="${head}" fill="none" stroke="${ink}" stroke-width="3.3"/>
    ${cheeks}${eyes}${mouth}${nose}
  </svg>`;
}

const portraits = [
  sticker("#ffb459", tabby("#de6836") + bib, bright, laugh),
  sticker(cream, calico("#f69847", "#766178"), happy, smile),
  sticker("#827a9b", blaze, wink, tongue),
  sticker("#bdcbdc", tabby("#777998") + bib, happy, laugh),
  sticker(
    "#f9e3ce",
    calico("#9e6d5f", "#9e6d5f") +
      patch("#c49179", "M14 43C15 32 27 35 33 28Q40 21 47 28C53 35 65 32 66 43C65 65 15 65 14 43Z"),
    blue,
    smile,
  ),
  sticker("#fffdf7", "", eye(26, "#71cbc9") + eye(54, "#ffc352"), tongue),
  sticker("#b57b63", tabby("#7c4c49") + blaze, sleepy, smile),
  sticker("#ffd679", blaze, wink, laugh),
  sticker("#ffecc8", calico("#a2a3bd", "#db8363"), bright, smile),
  sticker("#d6c6df", tabby("#9779ae"), blue, tongue),
  sticker("#f29367", bib, happy, smile),
  sticker("#7f8eab", bib + patch(cream, "M40 22L45 28L40 34L35 28Z"), bright, laugh),
];

export function cat(index: number): string {
  return portraits[index % portraits.length] ?? portraits[0];
}
