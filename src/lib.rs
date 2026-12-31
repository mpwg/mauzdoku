// SPDX-License-Identifier: AGPL-3.0-or-later

use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Deserialize, Serialize)]
struct Puzzle {
    size: usize,
    regions: Vec<usize>,
    solution: Vec<usize>,
}

impl Puzzle {
    fn first() -> Self {
        Self {
            size: 4,
            regions: vec![2, 0, 1, 1, 2, 2, 1, 1, 2, 3, 3, 1, 2, 3, 3, 3],
            solution: vec![1, 7, 8, 14],
        }
    }
}

#[derive(Deserialize, Serialize)]
struct Hint {
    kind: String,
    index: usize,
    related: Vec<usize>,
}

#[derive(Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct State {
    puzzle: Puzzle,
    level: u32,
    attempt: u32,
    classic: bool,
    hearts: u8,
    errors: u32,
    hints: u32,
    cells: Vec<u8>,
    elapsed_ms: u64,
    won: bool,
    stars: u8,
    hint: Option<Hint>,
    next_size: usize,
}

impl State {
    fn new(puzzle: Puzzle) -> Self {
        Self {
            level: 1,
            attempt: 1,
            classic: true,
            hearts: 3,
            errors: 0,
            hints: 0,
            cells: vec![0; puzzle.size * puzzle.size],
            elapsed_ms: 0,
            won: false,
            stars: 0,
            hint: None,
            next_size: puzzle.size,
            puzzle,
        }
    }

    fn restart(&mut self) {
        self.attempt = self.attempt.saturating_add(1);
        self.hearts = 3;
        self.elapsed_ms = 0;
        self.errors = 0;
        self.hints = 0;
        self.hint = None;
        self.cells.fill(EMPTY);
    }

    fn place(&mut self, index: usize) {
        if !matches!(self.cells.get(index), Some(&EMPTY | &CROSS)) {
            return;
        }
        self.hint = None;
        if !self.puzzle.solution.contains(&index) {
            self.cells[index] = MISTAKE;
            self.errors = self.errors.saturating_add(1);
            if self.classic {
                self.hearts = self.hearts.saturating_sub(1);
                if self.hearts == 0 {
                    self.restart();
                }
            }
            return;
        }
        self.cells[index] = CAT;
        if self
            .puzzle
            .solution
            .iter()
            .all(|&i| self.cells.get(i) == Some(&CAT))
        {
            self.won = true;
            self.stars = 1 + u8::from(self.errors == 0) + u8::from(self.hints == 0);
        }
    }

    fn act(&mut self, action: Action) {
        if self.won {
            return;
        }
        match action {
            Action::Place { index } => self.place(index),
            Action::Mark { indices, marked } => {
                self.hint = None;
                for i in indices {
                    if let Some(cell) = self.cells.get_mut(i)
                        && matches!(*cell, EMPTY | CROSS)
                    {
                        *cell = if marked { CROSS } else { EMPTY };
                    }
                }
            }
            Action::Mode { classic } => {
                if classic && !self.classic {
                    self.hearts = 3;
                }
                self.classic = classic;
            }
            Action::Restart => self.restart(),
            Action::Start => {}
        }
    }
}

const EMPTY: u8 = 0;
const CROSS: u8 = 1;
const CAT: u8 = 2;
const MISTAKE: u8 = 3;

#[derive(Deserialize)]
struct Request {
    state: Option<State>,
    #[serde(flatten)]
    action: Action,
}

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase")]
enum Action {
    Start,
    Place { index: usize },
    Mark { indices: Vec<usize>, marked: bool },
    Mode { classic: bool },
    Restart,
}

fn handle(Request { state, action }: Request) -> Option<State> {
    if matches!(action, Action::Start) {
        return Some(State::new(Puzzle::first()));
    }
    let mut state = state?;
    state.act(action);
    Some(state)
}

/// Handles one UTF-8 JSON request from the browser. Invalid requests return JSON null.
pub fn execute(request: &[u8]) -> Vec<u8> {
    let output = serde_json::from_slice(request).ok().and_then(handle);
    serde_json::to_vec(&output).unwrap_or_else(|_| b"null".to_vec())
}

#[cfg(target_arch = "wasm32")]
mod wasm;
