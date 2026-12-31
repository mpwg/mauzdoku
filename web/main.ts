// SPDX-License-Identifier: AGPL-3.0-or-later
import { backdrop, boundaries, icon, logo, mascot } from "./art";
import { preferred, translate, type Language, type TextKey } from "./catalog";
import { cat } from "./cats";
import { loadEngine, Supply, type Move, type State } from "./core";
import { attachInput } from "./input";
import { startOffline } from "./offline";
import { sound } from "./sound";
import { openSave, SaveError } from "./storage";

declare const __LOCAL_SOURCE__: boolean;
declare const __REPO__: string, __SHA__: string, __VERSION__: string;
const main = document.querySelector("main")!;
const dialog = document.querySelector("dialog")!;
const get = (id: string) => document.getElementById(id)!;
const media = matchMedia("(prefers-reduced-motion: reduce)");
const preferences = {
  language: preferred(navigator.languages),
  volume: 55,
  sound: true,
  motion: media.matches,
  patterns: false,
};
const prefKey = "mauzdoku:preferences";
try {
  const saved = JSON.parse(localStorage.getItem(prefKey) ?? "{}");
  if (["de", "en"].includes(saved.language)) preferences.language = saved.language;
  for (const key of ["sound", "patterns", "motion"] as const)
    if (typeof saved[key] === "boolean") preferences[key] = saved[key];
  if (typeof saved.volume === "number")
    preferences.volume = Math.max(0, Math.min(100, saved.volume));
} catch {
  /* Defaults also work when local storage is unavailable. */
}
const t = (key: TextKey, values?: Record<string, string | number>) =>
  translate(preferences.language, key, values);
const link = (path: string, text: string) => {
  if (__REPO__ && (!path || !__LOCAL_SOURCE__))
    return `<a href="${__REPO__}${path}" target="_blank" rel="noopener noreferrer">${text}</a>`;
  if (path.startsWith("/commit/"))
    return `<a href="./commit-${__SHA__}.txt" target="_blank" rel="noopener">${text}</a>`;
  return `<a download href="./mauzdoku-${__SHA__}.zip">${path ? text + " · ZIP" : t("archive")}</a>`;
};
function setPreferences() {
  document.documentElement.lang = preferences.language;
  get("shelf-label").textContent = t("allGames");
  document.body.classList.toggle("reduce", preferences.motion);
  document.body.classList.toggle("patterns", preferences.patterns);
}
setPreferences();
function play(effect: Parameters<typeof sound>[0]) {
  if (preferences.sound) sound(effect, preferences.volume);
}

function failure(error: unknown) {
  const issue = error instanceof SaveError ? error : null;
  const message = t(issue?.code ?? "failed");
  if (!dialog.open) dialog.showModal();
  dialog.innerHTML = `<h2 id="dialog-title">MauzDoku</h2><p>${message}</p><button id="recover" class="primary">${t(issue?.recover ? "recover" : "reload")}</button>`;
  dialog.oncancel = (e) => e.preventDefault();
  get("recover").onclick = async () => {
    try {
      await issue?.recover?.();
      location.reload();
    } catch {
      get("recover").textContent = t("reload");
      get("recover").onclick = () => location.reload();
    }
  };
}
function tipText(s: State, count: number) {
  if (s.hint) return t(s.hint.kind, { position: coordinate(s.hint.index, s.puzzle.size) });
  if (count === s.puzzle.size - 1) return t("last");
  if (s.level === 1) {
    if (!s.cells.includes(2)) return t("first");
    if (count === 1 && !s.cells.includes(1)) return t("second");
    return t("third");
  }
  return t(s.level === 2 ? "fourth" : s.level <= 4 || count === 0 ? "regular" : "late");
}
function coordinate(i: number, n: number) {
  return String.fromCharCode(65 + (i % n)) + (Math.floor(i / n) + 1);
}
function formatTime(ms: number) {
  const s = Math.floor(ms / 1000);
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
const palette = [
  "#ffdb86",
  "#b0dfcf",
  "#ffaFaa",
  "#cfc3f8",
  "#afd9ff",
  "#f8bce4",
  "#d8e899",
  "#ffbe8e",
  "#92dfe8",
  "#e6bd91",
  "#b1bbec",
  "#e4e6f4",
];
function field(index: number, region: number) {
  return `<button type="button" class="cell" data-index="${index}" tabindex="${index ? -1 : 0}" style="--tile:${palette[region]}"><i class="pattern p${region}"></i><span class="token"></span></button>`;
}
const statusText = ["empty", "marked", "cat", "wrong"] as const;
function paintCells(board: HTMLElement, s: State, count: number) {
  const { size, regions } = s.puzzle;
  const target = s.hint?.index ?? (s.level === 1 && count === 0 ? 1 : -1);
  board.querySelectorAll<HTMLButtonElement>(".cell").forEach((el, i) => {
    const value = s.cells[i];
    const cue = i === target && !s.hint;
    const related = s.hint?.related.includes(i);
    el.className =
      "cell " +
      ["free", "mark", "cat", "wrong"][value] +
      (cue ? " cue" : i === target ? " target" : related ? " related" : s.hint ? " muted" : "");
    const label = t("cell", {
      position: coordinate(i, size),
      region: regions[i] + 1,
      status: t(statusText[value]),
    });
    el.setAttribute("aria-label", label + (i === target || related ? ", " + t("target") : ""));
    const token = el.querySelector<HTMLElement>(".token")!;
    const key = value + "-" + cue;
    if (token.dataset.key !== key) {
      token.dataset.key = key;
      token.innerHTML =
        value === 1
          ? icon.close
          : value === 2
            ? cat((s.level - 1 + regions[i]) % 12)
            : value === 3
              ? icon.wrong
              : cue
                ? icon.paw
                : "";
    }
  });
}
async function boot() {
  const engine = await loadEngine();
  let store: Awaited<ReturnType<typeof openSave<State>>> | undefined;
  let storageWarning = false;
  try {
    store = await openSave(engine.restore);
  } catch (e) {
    if (e instanceof SaveError && e.code !== "storage") throw e;
    storageWarning = true;
  }
  let state = store?.value ?? engine.start();
  const supply = new Supply();
  let offline = false,
    stopped = false;
  let clock: number | undefined;
  let rendered = 0;
  let timer: number | undefined;
  main.insertAdjacentHTML("beforebegin", backdrop());
  get("loading").outerHTML = `
  <header><button class="round" id="settings">${icon.settings}</button>${logo()}<button class="round" id="help">${icon.help}</button></header>
  <section id="game">
   <div id="hud">
    <div id="count" role="img"></div><strong id="level"></strong><div id="hearts" role="img"></div>
   </div>
   <div id="board" role="group"></div>
  </section>
  <aside id="tip" aria-live="polite"></aside>
  <nav id="controls"></nav>`;
  const board = get("board");
  const input = attachInput(
    board,
    () => state,
    act,
    (i) => coordinate(i, state.puzzle.size),
  );
  const toast = get("toast");
  function announce(text: string, visual = true) {
    clearTimeout(timer);
    toast.classList.toggle("quiet", !visual);
    toast.textContent = text;
    timer = window.setTimeout(() => (toast.textContent = ""), 2100);
  }
  function tick() {
    const now = performance.now();
    if (clock !== undefined) state.elapsedMs += Math.max(0, Math.round(now - clock));
    clock = dialog.open || document.hidden || state.won ? undefined : now;
  }
  let writing = Promise.resolve(!!store);
  let playedHere = false;
  function persist() {
    writing = write();
    return writing;
  }
  async function write() {
    if (!store || stopped) return false;
    try {
      await store.save(state);
      return true;
    } catch (e) {
      if (e instanceof SaveError && e.code !== "storage") {
        stopped = true;
        failure(e);
      } else {
        storageWarning = true;
        get("storage").textContent = t("storage");
      }
      return false;
    }
  }
  function ui() {
    get("settings").setAttribute("aria-label", t("settings"));
    get("help").setAttribute("aria-label", t("help"));
    const [version, suffix] = __VERSION__.split("+");
    const display = version + (suffix ? `<span class="build-suffix">+${suffix}</span>` : "");
    main.querySelector("footer")!.innerHTML =
      `<span>${t("version")} ${display}</span><span>${t("commit")} ${link("/commit/" + __SHA__, __SHA__.slice(0, 12))}</span> <b>·</b> ${link("", t("repository"))}
       <div id="storage" role="alert"></div>`;
    if (storageWarning) get("storage").textContent = t("storage");
  }
  function draw() {
    const { size, regions } = state.puzzle;
    const count = state.cells.filter((v) => v === 2).length;
    const level = t("level", { level: state.level });
    get("level").textContent = level;
    get("count").innerHTML = cat(0) + `<span>${count} <small>/</small> ${size}</span>`;
    get("count").setAttribute("aria-label", t("cats", { count, size }));
    const lives = t(state.classic ? "hearts" : "unlimited", { count: state.hearts });
    get("hearts").innerHTML = state.classic
      ? [0, 1, 2]
          .map((n) => `<span class="${n < state.hearts ? "full" : "lost"}">${icon.heart}</span>`)
          .join("")
      : icon.infinity;
    get("hearts").setAttribute("aria-label", lives);
    if (state.level !== rendered) {
      rendered = state.level;
      board.style.setProperty("--n", String(size));
      board.innerHTML = regions.map((r, i) => field(i, r)).join("") + boundaries(size, regions);
      input.home();
      supply.prepare(state.nextSize);
    }
    board.setAttribute("aria-label", t("board", { size }));
    paintCells(board, state, count);
    const tip = get("tip");
    const message = tipText(state, count);
    if (tip.dataset.text !== message) {
      tip.dataset.text = message;
      tip.innerHTML = mascot((state.level - 1) % 12) + `<div>${message}</div>`;
    }
    tip.classList.toggle("explaining", !!state.hint);
    const mode = t(state.classic ? "classic" : "relaxed");
    const controls = get("controls");
    const key = [state.classic, !!state.hint, preferences.language].join(".");
    if (controls.dataset.key !== key) {
      const focused = document.activeElement?.id;
      controls.dataset.key = key;
      controls.innerHTML = state.hint
        ? `<button id="dismiss">${icon.close}${t("dismiss")}</button>
   <button id="apply" class="primary">${icon.check}${t("apply")}</button>`
        : `<button id="restart">${icon.restart}${t("restart")}</button>
    <button class="primary" id="hint">${icon.bulb}${t("hint")}</button>
    <button id="mode" aria-label="${t("switchMode", { mode, other: t(state.classic ? "relaxed" : "classic") })}">${state.classic ? icon.heart : icon.infinity}${mode}</button>`;
      if (focused === "hint") get("apply")?.focus({ preventScroll: true });
      else if (focused === "apply" || focused === "dismiss")
        get("hint")?.focus({ preventScroll: true });
      else if (focused === "mode") get("mode")?.focus({ preventScroll: true });
    }
    if (state.won) {
      supply.prepare(state.nextSize);
      show("result");
    }
  }
  async function act(action: Move) {
    if (stopped || dialog.open || (state.won && action.action !== "next")) return;
    tick();
    const next = engine.move(state, action);
    if (!next) return;
    const before = state;
    state = next;
    tick();
    playedHere = true;
    // A visible move must survive immediate reload. Newer input may supersede
    // a pending paint, but the storage queue commits both snapshots in order.
    await persist();
    if (stopped || next !== state) return;
    draw();
    if (state.won) {
      toast.textContent = "";
      play("won");
    } else if (action.action === "mode") {
      play("switch");
      announce(
        t("switched", {
          mode: t(state.classic ? "classic" : "relaxed"),
          lives: t(state.classic ? "hearts" : "unlimited", { count: state.hearts }),
        }),
      );
    } else if (action.action === "next" || action.action === "restart") {
      toast.textContent = "";
      play("switch");
      board.querySelector("button")?.focus({ preventScroll: true });
    } else if (state.attempt !== before.attempt || state.errors > before.errors) {
      play("wrong");
      announce(
        t(state.attempt !== before.attempt ? "lose" : state.classic ? "mistake" : "freeError"),
      );
      if (!preferences.motion)
        board.animate(
          [
            { transform: "translateX(-3px)" },
            { transform: "translateX(3px)" },
            { transform: "none" },
          ],
          { duration: 140 },
        );
    } else if (
      state.cells.filter((v) => v === 2).length > before.cells.filter((v) => v === 2).length
    ) {
      toast.textContent = "";
      play("place");
      announce(t("placed"), false);
    } else if (action.action === "mark") play("mark");
    else play("switch");
  }
  function close() {
    dialog.close();
    dialog.innerHTML = "";
    tick();
  }
  function offlineStatus() {
    if (get("offline")) get("offline").textContent = t(offline ? "offline" : "waiting");
  }
  function show(kind: "help" | "result" | "settings" | "restart") {
    input.cancel();
    toast.textContent = "";
    const result = kind === "result";
    dialog.className = kind;
    const title = result
      ? t("won", { level: state.level })
      : t(kind === "restart" ? "again" : kind);
    const heading = `<h2 id="dialog-title">${title}</h2>`;
    const closeButton = `<button id="close" class="round" aria-label="${t("close")}">${icon.close}</button>`;
    if (kind === "result") {
      dialog.innerHTML = `<div class="celebrate">${icon.spark}${mascot(state.level)}${icon.spark}</div>${heading}
    <div class="stars" role="img" aria-label="${t("stars", { stars: state.stars })}">${[0, 1, 2].map((i) => `<span class="star ${i < state.stars ? "filled" : ""}">${icon.star}</span>`).join("")}</div>
    <dl><div><dt>${t("time")}</dt><dd>${formatTime(state.elapsedMs)}</dd></div><div><dt>${t("errors")}</dt><dd>${state.errors}</dd></div><div><dt>${t("hints")}</dt><dd id="used">${state.hints}</dd></div></dl>
    <button id="next" class="primary">${t("next")} ${icon.paw}</button>`;
      get("next").onclick = () => {
        close();
        act(supply.next(state.nextSize));
      };
    } else if (kind === "restart") {
      dialog.innerHTML =
        heading +
        `<p>${t("clear")}</p><div class="pair"><button id="cancel">${t("cancel")}</button><button id="confirm" class="primary">${t("restart")}</button></div>`;
      get("cancel").onclick = close;
      get("confirm").onclick = () => {
        close();
        act({ action: "restart" });
      };
    } else if (kind === "help") {
      dialog.innerHTML =
        closeButton +
        heading +
        `<h3>${t("goal")}</h3>
   <div class="rule"><div class="sample">${[1, 0, 3, 2].map((r, i) => `<i style="background:${palette[r]}">${i === 0 ? cat(0) : icon.close}</i>`).join("")}</div><p>${t("rules")} ${t("gap")}</p></div>
   <h3>${t("controls")}</h3><p>${t("touch")}</p><p>${t("keys")}</p>
   <h3>${t("modes")}</h3><p>${t("lives")}</p><p>${t("scoring")}</p>`;
    } else {
      const toggle = (key: "sound" | "motion" | "patterns") =>
        `<label>${t(key)}<input type="checkbox" role="switch" id="${key}" ${preferences[key] ? "checked" : ""}></label>`;
      dialog.innerHTML =
        closeButton +
        heading +
        `<label>${t("language")}<select id="language"><option value="de" lang="de">Deutsch</option><option value="en" lang="en">English</option></select></label>
    ${toggle("sound")}<label>${t("volume")}<input type="range" min="0" max="100" value="${preferences.volume}" id="volume"></label>
    ${toggle("patterns")}${toggle("motion")}
    <div class="info"><span id="offline"></span><span>${t("version")} ${__VERSION__}</span>${link("/tree/" + __SHA__, t("code"))}</div>`;
      (get("language") as HTMLSelectElement).value = preferences.language;
      offlineStatus();
    }
    if (get("close")) get("close").onclick = close;
    dialog.oncancel = (e) => {
      e.preventDefault();
      if (!result) close();
    };
    if (!dialog.open) {
      dialog.showModal();
      tick();
    }
  }
  dialog.addEventListener("change", (e) => {
    if (stopped) return;
    const el = e.target as HTMLInputElement;
    switch (el.id) {
      case "language":
        preferences.language = el.value as Language;
        break;
      case "volume":
        preferences.volume = el.valueAsNumber;
        break;
      case "motion":
      case "sound":
      case "patterns":
        preferences[el.id] = el.checked;
        break;
      default:
        return;
    }
    try {
      localStorage.setItem(prefKey, JSON.stringify(preferences));
    } catch {
      storageWarning = true;
    }
    setPreferences();
    ui();
    draw();
    if (el.id === "language") {
      show("settings");
      get("language").focus();
    }
    if (el.id === "sound" || el.id === "volume") play("switch");
  });
  main.addEventListener("click", (event) => {
    const id = (event.target as Element).closest("button")?.id;
    if (!id || stopped) return;
    input.cancel();
    switch (id) {
      case "settings":
      case "help":
      case "restart":
        show(id);
        break;
      case "mode":
        act({ action: "mode", classic: !state.classic });
        break;
      case "hint":
      case "dismiss":
        act({ action: id });
        break;
      case "apply":
        if (state.hint) act({ action: id, hint: state.hint });
        break;
    }
  });
  function checkpoint() {
    tick();
    if (playedHere && !state.won && !dialog.open) void persist();
  }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) checkpoint();
    else tick();
  });
  window.addEventListener("pagehide", checkpoint);
  window.setInterval(() => {
    if (!document.hidden) checkpoint();
  }, 10000);
  ui();
  draw();
  tick();
  startOffline(
    (value) => {
      offline = value;
      offlineStatus();
    },
    async () => {
      if (input.active() || stopped) return false;
      tick();
      const saved = state;
      const current = writing;
      return (await current) && current === writing && saved === state && !input.active();
    },
  );
}
boot().catch(failure);
