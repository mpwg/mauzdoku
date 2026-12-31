<!-- SPDX-License-Identifier: AGPL-3.0-or-later -->

# MauzDoku

A bilingual, installable logic game. Place one cat in each color, row and column. Cats cannot touch, even at corners. The campaign starts with a guided 4 × 4 puzzle and adapts up to 12 × 12. All illustrations, puzzles, effects and game code were made for MauzDoku.

[Play MauzDoku](https://games.gehri.xyz/mauzdoku/) · [All games](https://games.gehri.xyz/)

## Run locally

Use Git, rustup, Bun 1.5.0 and a current Node.js LTS for Playwright. The project pins Rust and its WebAssembly target in `rust-toolchain.toml`, Bun in `mise.toml` and `package.json`, and TypeScript in `bun.lock`. Run from a Git working tree. For a downloaded source archive without Git history, first initialize a local Git repository and commit the extracted source so the build can record its revision.

```sh
bun install --frozen-lockfile
bun run dev
```

Open [MauzDoku on localhost](http://127.0.0.1:4173/mauzdoku/). The server binds to loopback. `PORT=4199 bun run serve` serves an existing build on another port. Run `bun run build` to regenerate `dist/mauzdoku/` after changes. Keep the port stable to reuse a local save. To install, open the site in a browser with installation support and use its install or home screen action. Wait for the offline indicator in Settings before disconnecting.

## Play

| Action | Touch or mouse | Keyboard |
| --- | --- | --- |
| Select | Hold for a preview on dense boards | Tab to the board, then arrow keys |
| Place a cat | Double tap or double click | Enter |
| Add or remove a cross | Single tap or click | Space |
| Set or erase multiple crosses | Swipe or drag from the first editable square | Space on individual squares |
| Close a menu | Close button | Escape |

Both modes check guesses immediately. A mistake in Classic costs one heart. At zero hearts the same puzzle restarts. Relaxed permits unlimited mistakes. Switching back to Classic restores three hearts and keeps the current board and counters. A new attempt resets mistakes, hints and time.

A win earns a star, with one extra each for zero mistakes and zero requested hints. Opening a hint counts once. Applying or dismissing it costs nothing extra. Tutorial tips are free. The timer pauses in dialogs and hidden tabs. Only the Next level action advances a completed game.

Use **All games** or **Alle Spiele** below the controls to open the game shelf. Return with the browser's Back action or select MauzDoku on the shelf to resume your saved puzzle. The shelf requires a connection.

## Design and data

- `src/lib.rs` owns rules, attempts, scoring and progression. Two consecutive wins without mistakes or hints within two seconds per cell raise the size by one. A retry, two or more mistakes, two or more hints, or more than four seconds per cell lowers it by one. Other outcomes retain the size. Timing affects progression only.
- `src/puzzle.rs` checks region connectivity, counts solutions and replays logical deductions independently. `src/reserve.rs` supplies twelve checked puzzles per size. `src/generator.rs` also runs in a separate worker. The game prefers boards outside the last 36 levels. Late worker results enter a bounded queue and cannot replace a live board.
- `web/core.ts` passes bounded UTF-8 JSON requests through the WebAssembly ABI. `web/input.ts` maps gestures and keyboard input to the same moves. `web/main.ts` waits for the save before displaying confirmed play. The game can continue with a warning if storage is unavailable.
- The IndexedDB database `mauzdoku` stores one versioned snapshot in `saves/active`. Schema 1 includes a game ID and revision. A stale tab must reload. Unreadable records can be archived locally before restarting. No cloud account is used. Sound, volume, patterns, motion and an explicit language choice are stored separately under `mauzdoku:preferences`.
- `web/catalog.ts` contains German and English strings. The first matching browser language wins, with English as fallback. `public/style.css` defines shared colors, outlines, tactile buttons, spacing, focus and motion. Nunito is the reading face and Baloo 2 is the display face. `web/cats.ts` and `web/art.ts` contain the vector illustrations. Regenerate launcher icons with `bun scripts/icons.ts`.
- The service worker verifies cached files against their SHA-256 digests and fetches missing or damaged files before reporting offline readiness or activating an update. Active windows must reach a safe save point. Only caches for this game's own scope are cleaned.
- The manifest ID, start URL and service worker scope resolve to `/mauzdoku/`. In 1.0.0 Chromium resolved the ID to the origin root. Installing again may create a second launcher. The launch URL, save keys and database remain unchanged.

## Check and build

```sh
bunx --no-install playwright install chromium webkit
bun run check
```

Linux hosts may need `--with-deps` for the browser install. The full check formats in check mode, runs Clippy for native and Wasm targets, type checks, checks SPDX coverage, runs Bun and Cargo tests, builds the optimized game and runs Chromium and WebKit tests. For a targeted browser check, build first and run `bun run e2e`. Browser tests use isolated profiles. Device emulation does not cover physical device behavior.

## Distribution

`Cargo.toml` is the SemVer source. Treat the save schema and web entry path as compatibility boundaries. Migrate copies before replacing older saves. For a tag build set `RELEASE_TAG` to `v` followed by the package version and `SOURCE_REVISION` to the full checked-out Git SHA. A mismatch fails the build. Without a tag the version includes a development suffix.

The build uses `GITHUB_REPOSITORY` or the GitHub `origin` for links. For local revisions absent from remote-tracking branches, it supplies the committed ZIP and revision information alongside the build. Uncommitted files are excluded from that archive.

### Release an update

Branch and pull request builds only run checks. Stable tags such as `v1.1.0` queue one release at a time. GitHub Actions checks the tagged build, verifies the previous version's assets and archives the tested `dist/` tree. Publishing only touches the static `mauzdoku` Worker on `games.gehri.xyz/mauzdoku/*`.

1. With the repository variable `CLOUDFLARE_ACCOUNT_ID` set, the release workflow uses the protected `CLOUDFLARE_API_TOKEN` secret in the deploy step and verifies the result. Without the variable, download the checked artifact into a clean `dist/` directory and run `bun scripts/cloudflare.ts --retain-live-assets` from the tagged checkout. Upload the resulting package via Cloudflare MCP using the same manifest, headers and directory rewrite as `scripts/cloudflare-deploy.ts`. The previous worker's checksum list stays outside the upload directory.
2. Run `bun scripts/cloudflare.ts --verify` to compare public files with the tested build, including cache directives and Wasm and manifest media types. Retry only reads during propagation. Check the active deployment before repeating any ambiguous write.
3. Play the public game, test offline resume and follow the shelf link in both languages. After verification, use the browser-games registration script with `--slug mauzdoku --dist dist/mauzdoku` and apply its Cloudflare MCP request to update only `game:mauzdoku`. The manifest supplies both descriptions and the local icon. Verify both language versions of the shelf, the game link and the redirect from `/mauzdoku?from=shelf` with its query intact.

## License and credits

MauzDoku is licensed under [AGPL-3.0-or-later](LICENSE). Editable source files carry SPDX headers. The project license covers original assets. Generated files and formats without comments stay unchanged. The packaged game includes the full license and dependency notices. The two variable fonts are [Baloo 2](https://github.com/EkType/Baloo2) and [Nunito](https://github.com/googlefonts/nunito), distributed through Fontsource under OFL-1.1. Their original notices accompany the font files. The build collects crate notices from the exact Cargo dependencies into `rust-notices.txt`. Sound effects are synthesized locally after interaction.
