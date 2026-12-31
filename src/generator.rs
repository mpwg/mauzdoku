// SPDX-License-Identifier: AGPL-3.0-or-later

use super::puzzle::{MAX, MIN, Puzzle, neighbors};

// SplitMix64 with fixed-width operations keeps native and Wasm games in sync.
struct Random(u64);

impl Random {
    fn index(&mut self, length: usize) -> usize {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut x = self.0;
        x = (x ^ (x >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        x = (x ^ (x >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        ((x ^ (x >> 31)) % length as u64) as usize
    }

    fn shuffle(&mut self, list: &mut [usize]) {
        for i in (1..list.len()).rev() {
            list.swap(i, self.index(i + 1));
        }
    }

    fn positions(&mut self, n: usize) -> Option<Vec<usize>> {
        let mut columns: Vec<_> = (0..n).collect();
        for _ in 0..96 {
            self.shuffle(&mut columns);
            if columns.windows(2).all(|pair| pair[0].abs_diff(pair[1]) > 1) {
                return Some(
                    columns
                        .iter()
                        .enumerate()
                        .map(|(r, &c)| r * n + c)
                        .collect(),
                );
            }
        }
        None
    }

    // Grow one connected region around each cat, in random order. Prefer
    // cells ruled out by earlier cats, so the areas tend to reveal a chain
    // of deductions. On harder boards try to hide the first single, too.
    fn grow(&mut self, n: usize, solution: &[usize], hide_first: bool) -> Option<Puzzle> {
        let mut order = solution.to_vec();
        self.shuffle(&mut order);
        let mut regions = vec![n; n * n];
        for (r, &cat) in order.iter().enumerate() {
            regions[cat] = r;
        }
        let earliest: Vec<_> = (0..n * n)
            .map(|i| {
                order
                    .iter()
                    .position(|&cat| {
                        let dx = (cat % n).abs_diff(i % n);
                        let dy = (cat / n).abs_diff(i / n);
                        dx == 0 || dy == 0 || (dx == 1 && dy == 1)
                    })
                    .unwrap_or(n)
            })
            .collect();
        let mut frontier = order;
        let mut sizes = vec![1; n];
        while !frontier.is_empty() {
            let i = frontier.swap_remove(self.index(frontier.len()));
            let r = regions[i];
            let mut candidates = [0; 4];
            let mut len = 0;
            for j in neighbors(i, n) {
                if regions[j] == n && (earliest[j] < r || (hide_first && r == 0 && sizes[0] == 1)) {
                    candidates[len] = j;
                    len += 1;
                }
            }
            if len == 0 {
                continue;
            }
            let j = candidates[self.index(len)];
            regions[j] = r;
            sizes[r] += 1;
            if len > 1 {
                frontier.push(i);
            }
            frontier.push(j);
        }
        // Fill holes left by the ordering constraint, keeping each region
        // connected. Only the independent checks below can admit a board.
        while regions.contains(&n) {
            for i in 0..n * n {
                if regions[i] != n {
                    continue;
                }
                if let Some(r) = neighbors(i, n)
                    .map(|j| regions[j])
                    .filter(|&r| r != n)
                    .max_by_key(|&r| (earliest[i] < r, r))
                {
                    regions[i] = r;
                    sizes[r] += 1;
                }
            }
        }
        if sizes.iter().filter(|&&s| s == 1).count() > n / 3 || sizes.iter().any(|&s| s > n * 3) {
            return None;
        }
        Some(Puzzle {
            size: n,
            regions,
            solution: solution.to_vec(),
        })
    }
}

/// Bound the worker's work per request. A miss leaves the checked reserve available.
pub(super) fn generate(size: usize, seed: u32) -> Option<Puzzle> {
    if !(MIN..=MAX).contains(&size) {
        return None;
    }
    let mut random = Random(u64::from(seed));
    for trial in 0..384 {
        let Some(solution) = random.positions(size) else {
            continue;
        };
        if let Some(puzzle) = random.grow(size, &solution, size >= 6 && trial < 32)
            && puzzle.verified()
        {
            return Some(puzzle);
        }
    }
    None
}
