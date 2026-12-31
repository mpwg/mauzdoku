// SPDX-License-Identifier: AGPL-3.0-or-later

use serde::{Deserialize, Serialize};

mod generator;
mod puzzle;
mod reserve;
use puzzle::{Hint, MAX, MIN, Puzzle, Rule};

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
    #[serde(default)]
    recent: Vec<String>,
    #[serde(default)]
    fast_win: bool,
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
            recent: Vec::new(),
            fast_win: false,
            puzzle,
        }
    }

    // A quick pair of clean wins unlocks a bigger board. After a rough
    // level, step down by one size even if the final attempt was perfect.
    fn target(&self) -> (usize, bool) {
        let n = self.puzzle.size;
        let budget = 2_000 * (n * n) as u64;
        if self.attempt > 1 || self.errors >= 2 || self.hints >= 2 || self.elapsed_ms > budget * 2 {
            ((n - 1).max(MIN), false)
        } else if self.errors == 0 && self.hints == 0 && self.elapsed_ms <= budget {
            if self.fast_win {
                ((n + 1).min(MAX), false)
            } else {
                (n, true)
            }
        } else {
            (n, false)
        }
    }

    fn next(mut self, puzzle: Option<Puzzle>, seed: Option<u32>) -> Self {
        if !self.won {
            return self;
        }
        self.recent.push(self.puzzle.code());
        if self.recent.len() > 36 {
            self.recent.remove(0);
        }
        let puzzle = puzzle
            .filter(|p| {
                p.size == self.next_size && p.verified() && !self.recent.contains(&p.code())
            })
            .unwrap_or_else(|| {
                reserve::pick(self.next_size, seed.unwrap_or(self.level), &self.recent)
            });
        let mut next = Self {
            level: self.level.saturating_add(1),
            classic: self.classic,
            fast_win: self.fast_win,
            recent: self.recent,
            ..Self::new(puzzle)
        };
        next.next_size = next.target().0;
        next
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

    fn valid(&self) -> bool {
        self.puzzle.shape_ok()
            && self.cells.len() == self.puzzle.regions.len()
            && self.level > 0
            && self.attempt > 0
            && self.recent.len() <= 36
            && self.recent.iter().all(|s| s.len() <= MAX * MAX)
            && (1..=3).contains(&self.hearts)
            && (MIN..=MAX).contains(&self.next_size)
            && self.cells.iter().enumerate().all(|(i, &cell)| match cell {
                EMPTY | CROSS => true,
                CAT => self.puzzle.solution.contains(&i),
                MISTAKE => !self.puzzle.solution.contains(&i),
                _ => false,
            })
            && self.errors as usize == self.cells.iter().filter(|&&c| c == MISTAKE).count()
            && self.won == self.puzzle.solution.iter().all(|&i| self.cells[i] == CAT)
            && self.stars
                == if self.won {
                    1 + u8::from(self.errors == 0) + u8::from(self.hints == 0)
                } else {
                    0
                }
            && self.hint.as_ref().is_none_or(|h| {
                self.hints > 0 && !self.won && self.puzzle.hint(&self.cells).as_ref() == Some(h)
            })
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
            Action::Hint => {
                if self.hint.is_none()
                    && let Some(h) = self.puzzle.hint(&self.cells)
                {
                    self.hints = self.hints.saturating_add(1);
                    self.hint = Some(h);
                }
            }
            Action::Apply { hint } => {
                if hint.is_some() && self.hint != hint {
                    return;
                }
                if let Some(hint) = self.hint.take() {
                    match hint.kind {
                        Rule::Correct => self.cells[hint.index] = EMPTY,
                        Rule::Locked => self.cells[hint.index] = CROSS,
                        _ => self.place(hint.index),
                    }
                }
            }
            Action::Dismiss => self.hint = None,
            Action::Start | Action::Restore | Action::Generate { .. } | Action::Next { .. } => {
                return;
            }
        }
        let (size, fast_win) = self.target();
        self.next_size = size;
        if self.won {
            self.fast_win = fast_win;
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
    Generate {
        size: usize,
        seed: u32,
    },
    Restore,
    Next {
        puzzle: Option<Puzzle>,
        seed: Option<u32>,
    },
    Hint,
    Dismiss,
    Apply {
        hint: Option<Hint>,
    },
    Place {
        index: usize,
    },
    Mark {
        indices: Vec<usize>,
        marked: bool,
    },
    Mode {
        classic: bool,
    },
    Restart,
}

fn handle(Request { state, action }: Request) -> Option<State> {
    if matches!(action, Action::Start) {
        return Some(State::new(Puzzle::first()));
    }
    let mut state = state?;
    if !state.valid() || (matches!(action, Action::Restore) && !state.puzzle.verified()) {
        return None;
    }
    if let Action::Next { puzzle, seed } = action {
        return Some(state.next(puzzle, seed));
    }
    state.act(action);
    Some(state)
}

/// Handles one UTF-8 JSON request from the browser. Invalid requests return JSON null.
pub fn execute(request: &[u8]) -> Vec<u8> {
    match serde_json::from_slice(request) {
        Ok(Request {
            action: Action::Generate { size, seed },
            ..
        }) => serde_json::to_vec(&generator::generate(size, seed)),
        Ok(req) => serde_json::to_vec(&handle(req)),
        Err(_) => return b"null".to_vec(),
    }
    .unwrap_or_else(|_| b"null".to_vec())
}

#[cfg(target_arch = "wasm32")]
mod wasm;
