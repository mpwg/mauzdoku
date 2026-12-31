// SPDX-License-Identifier: AGPL-3.0-or-later
declare const __BUILD_ID__: string;
export interface Puzzle {
  size: number;
  regions: number[];
  solution: number[];
}
export interface Hint {
  kind: "correct" | "region" | "row" | "column" | "locked";
  index: number;
  related: number[];
}
export interface State {
  puzzle: Puzzle;
  level: number;
  classic: boolean;
  hearts: number;
  errors: number;
  hints: number;
  cells: number[];
  elapsedMs: number;
  won: boolean;
  stars: number;
  hint: Hint | null;
  attempt: number;
  nextSize: number;
}
export type Move =
  | { action: "place"; index: number }
  | { action: "mark"; indices: number[]; marked: boolean }
  | { action: "mode"; classic: boolean }
  | { action: "apply"; hint: Hint }
  | { action: "restart" | "hint" | "dismiss" }
  | { action: "next"; puzzle?: Puzzle; seed: number };

interface GameExports extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  input_ptr(): number;
  run(bytes: number): number;
  output_len(): number;
}
export async function loadEngine(url = "./" + __BUILD_ID__ + "/game.wasm") {
  const module = await WebAssembly.instantiateStreaming(fetch(url), {});
  const api = module.instance.exports as GameExports;
  const encoder = new TextEncoder(),
    decoder = new TextDecoder();
  function send<T>(request: unknown): T | null {
    const bytes = encoder.encode(JSON.stringify(request));
    if (bytes.length > 65536) return null;
    const dest = api.input_ptr();
    new Uint8Array(api.memory.buffer, dest, bytes.length).set(bytes);
    const addr = api.run(bytes.length);
    return JSON.parse(decoder.decode(new Uint8Array(api.memory.buffer, addr, api.output_len())));
  }
  return {
    start: () => send<State>({ action: "start" })!,
    restore: (state: unknown) => send<State>({ action: "restore", state }),
    move: (state: State, input: Move) => send<State>({ state, ...input }),
    generate: (size: number, seed: number) => send<Puzzle>({ action: "generate", size, seed }),
  };
}

function randomSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

// Keep late results for later levels. Only the next action can consume them.
export class Supply {
  private readonly stock = new Map<number, Puzzle[]>();
  private worker?: Worker;
  private readonly active = new Set<number>();
  constructor() {
    try {
      this.worker = new Worker("./" + __BUILD_ID__ + "/generate.js");
      this.worker.onmessage = ({ data }: { data: { size: number; puzzle: Puzzle | null } }) => {
        const { size, puzzle } = data;
        this.active.delete(size);
        if (!puzzle || puzzle.size !== size) return;
        const queue = this.stock.get(size) ?? [];
        if (queue.length < 3) queue.push(puzzle);
        this.stock.set(size, queue);
      };
      this.worker.onerror = () => {
        this.worker?.terminate();
        this.worker = undefined;
      };
    } catch {
      /* The embedded reserve works without a worker. */
    }
  }
  prepare(size: number) {
    if (!this.worker || this.active.has(size) || (this.stock.get(size)?.length ?? 0) >= 3) return;
    this.active.add(size);
    this.worker.postMessage({ size, seed: randomSeed() });
  }
  next(size: number): Move {
    return { action: "next", seed: randomSeed(), puzzle: this.stock.get(size)?.shift() };
  }
}
