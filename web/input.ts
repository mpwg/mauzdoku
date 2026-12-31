// SPDX-License-Identifier: AGPL-3.0-or-later
import type { Move, State } from "./core";
const tapInterval = 315;
type Point = { index: number; time: number; source: string; timer: number; marked: boolean };
type Stroke = {
  id: number;
  start: number;
  last: number;
  visited: Set<number>;
  marked?: boolean;
  swipe: boolean;
};

export function attachInput(
  board: HTMLElement,
  state: () => State,
  move: (action: Move) => void,
  describe: (index: number) => string,
) {
  const preview = document.getElementById("preview")!;
  let stroke: Stroke | undefined, lastTap: Point | undefined;
  const fingers = new Set<number>();
  let cursor = 0;
  const cell = (i: number) => board.querySelectorAll<HTMLButtonElement>(".cell")[i];
  function focus(index: number) {
    const before = cell(cursor);
    if (before) before.tabIndex = -1;
    cursor = index;
    cell(cursor).tabIndex = 0;
  }
  function clear() {
    stroke = undefined;
    preview.hidden = true;
    for (const button of board.querySelectorAll(".drawing,.erasing,.pressed"))
      button.classList.remove("drawing", "erasing", "pressed");
  }
  // Commit a single tap only when it can no longer be the first half of a
  // double tap. Finishing on another control flushes it before that control acts.
  function finishTap(mark = true) {
    if (!lastTap) return;
    const { index, timer, marked } = lastTap;
    clearTimeout(timer);
    lastTap = undefined;
    cell(index)?.classList.remove("pending");
    if (mark) move({ action: "mark", indices: [index], marked });
  }
  function cancel() {
    clear();
    finishTap();
  }
  function reset() {
    cancel();
    fingers.clear();
  }
  function indexAt(event: PointerEvent) {
    const n = state().puzzle.size;
    const r = board.getBoundingClientRect();
    const x = Math.floor(((event.clientX - r.left) * n) / r.width);
    const y = Math.floor(((event.clientY - r.top) * n) / r.height);
    return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x;
  }
  function highlight(i: number) {
    const el = cell(i);
    el.classList.add("pressed");
    const rect = el.getBoundingClientRect();
    if (rect.width >= 44) return;
    preview.hidden = false;
    preview.style.left = Math.max(40, Math.min(innerWidth - 40, rect.x + rect.width / 2)) + "px";
    preview.style.top = (rect.top > 106 ? rect.top - 94 : rect.bottom + 40) + "px";
    preview.style.background = getComputedStyle(el).backgroundColor;
    preview.innerHTML = el.querySelector(".token")?.innerHTML || describe(i);
  }
  function visit(line: Stroke, index: number) {
    const status = state().cells[index];
    if (status > 1) return;
    line.marked ??= status === 0;
    line.visited.add(index);
    if (line.swipe) cell(index).classList.add(line.marked ? "drawing" : "erasing");
  }
  function extend(e: PointerEvent) {
    if (!stroke || stroke.id !== e.pointerId) return;
    const end = indexAt(e);
    if (end < 0) {
      cancel();
      return;
    }
    if (stroke.last === end) return;
    finishTap();
    stroke.swipe = true;
    const n = state().puzzle.size;
    const x = stroke.last % n,
      y = Math.floor(stroke.last / n);
    const dx = (end % n) - x,
      dy = Math.floor(end / n) - y;
    const steps = Math.max(Math.abs(dx), Math.abs(dy));
    cell(stroke.last).classList.remove("pressed");
    for (let k = 0; k <= steps; k++) {
      visit(stroke, Math.round(y + (dy * k) / steps) * n + Math.round(x + (dx * k) / steps));
    }
    stroke.last = end;
    highlight(end);
  }
  document.addEventListener(
    "pointerdown",
    (e) => {
      fingers.add(e.pointerId);
      if (fingers.size > 1 || !board.contains(e.target as Node) || !e.isPrimary) {
        cancel();
        return;
      }
      if (e.button !== 0 || state().won) return;
      const start = indexAt(e);
      if (start < 0) return;
      if (
        lastTap?.index === start &&
        lastTap.source === e.pointerType &&
        e.timeStamp - lastTap.time <= tapInterval
      ) {
        clearTimeout(lastTap.timer);
      } else {
        finishTap();
      }
      e.preventDefault();
      board.setPointerCapture(e.pointerId);
      stroke = { start, id: e.pointerId, last: start, visited: new Set(), swipe: false };
      focus(start);
      visit(stroke, start);
      highlight(start);
    },
    true,
  );
  board.addEventListener("pointermove", extend);
  document.addEventListener("pointerup", (e) => {
    fingers.delete(e.pointerId);
    extend(e);
    if (!stroke || stroke.id !== e.pointerId) return;
    const { start, visited, marked, swipe } = stroke;
    clear();
    if (marked === undefined) {
      finishTap();
      return;
    }
    if (swipe) {
      move({ action: "mark", indices: Array.from(visited), marked });
    } else if (lastTap) {
      const held = e.timeStamp - lastTap.time > tapInterval * 2;
      finishTap(held);
      if (!held) move({ action: "place", index: start });
    } else {
      cell(start).classList.add("pending");
      const timer = window.setTimeout(finishTap, tapInterval);
      lastTap = { index: start, time: e.timeStamp, source: e.pointerType, timer, marked };
    }
  });
  document.addEventListener("pointercancel", (e) => {
    fingers.delete(e.pointerId);
    cancel();
  });
  board.addEventListener("lostpointercapture", () => {
    if (stroke) cancel();
  });
  board.addEventListener("contextmenu", (e) => e.preventDefault());
  window.addEventListener("blur", reset);
  window.addEventListener("resize", reset);
  document.addEventListener("visibilitychange", reset);
  board.addEventListener("keydown", (event) => {
    const n = state().puzzle.size;
    const index = Number((event.target as HTMLElement).dataset.index);
    if (!Number.isInteger(index) || state().won) return;
    const step: Record<string, number> = {
      ArrowLeft: index % n ? -1 : 0,
      ArrowRight: index % n < n - 1 ? 1 : 0,
      ArrowDown: n,
      ArrowUp: -n,
    };
    if (!Object.hasOwn(step, event.key) && event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    cancel();
    if (event.key in step) {
      const target = index + step[event.key];
      if (target >= 0 && target < n * n) {
        focus(target);
        cell(target).focus({ preventScroll: true });
      }
    } else if (!event.repeat) {
      move(
        event.key === "Enter"
          ? { action: "place", index }
          : { action: "mark", indices: [index], marked: !state().cells[index] },
      );
    }
  });
  // Screen readers activate a button without emitting pointer events.
  board.addEventListener("click", (event) => {
    const i = Number((event.target as HTMLElement).dataset.index);
    if (!event.detail && Number.isInteger(i) && !state().won) move({ action: "place", index: i });
  });
  return {
    active: () => !!stroke || !!lastTap,
    cancel,
    home: () => {
      reset();
      cursor = 0;
    },
  };
}
