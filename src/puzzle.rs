// SPDX-License-Identifier: AGPL-3.0-or-later

use super::{CAT, CROSS, EMPTY};
use serde::{Deserialize, Serialize};

pub(super) const MIN: usize = 4;
pub(super) const MAX: usize = 12;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
pub(super) struct Puzzle {
    pub size: usize,
    pub regions: Vec<usize>,
    pub solution: Vec<usize>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub(super) enum Rule {
    Correct,
    Region,
    Row,
    Column,
    Locked,
}

#[derive(Debug, Deserialize, Serialize, PartialEq, Eq)]
pub(super) struct Hint {
    pub kind: Rule,
    pub index: usize,
    pub related: Vec<usize>,
}

impl Puzzle {
    pub fn first() -> Self {
        Self {
            size: 4,
            regions: vec![2, 0, 1, 1, 2, 2, 1, 1, 2, 3, 3, 1, 2, 3, 3, 3],
            solution: vec![1, 7, 8, 14],
        }
    }

    // Normalize region labels so recoloring cannot disguise a recent board.
    pub fn code(&self) -> String {
        let mut labels = [0; MAX];
        let mut next = b'a';
        self.regions
            .iter()
            .enumerate()
            .map(|(i, &r)| {
                if labels[r] == 0 {
                    labels[r] = next;
                    next += 1;
                }
                let key = labels[r] as char;
                if self.solution.contains(&i) {
                    key.to_ascii_uppercase()
                } else {
                    key
                }
            })
            .collect()
    }

    pub fn shape_ok(&self) -> bool {
        let n = self.size;
        (MIN..=MAX).contains(&n)
            && self.regions.len() == n * n
            && self.solution.len() == n
            && self.regions.iter().all(|&r| r < n)
            && self
                .solution
                .iter()
                .enumerate()
                .all(|(row, &i)| i / n == row)
    }

    pub fn verified(&self) -> bool {
        self.shape_ok() && self.connected() && self.has_explanation() && self.unique()
    }

    fn connected(&self) -> bool {
        let n = self.size;
        let mut seen = vec![false; n * n];
        for &cat in &self.solution {
            let mut queue = vec![cat];
            seen[cat] = true;
            while let Some(i) = queue.pop() {
                for j in neighbors(i, n) {
                    if !seen[j] && self.regions[i] == self.regions[j] {
                        seen[j] = true;
                        queue.push(j);
                    }
                }
            }
        }
        seen.into_iter().all(|b| b)
    }

    // Count solutions independently from the hint rules. Visit small regions
    // first so their row/column constraints prune the largest regions early.
    fn unique(&self) -> bool {
        let n = self.size;
        let mut regions = vec![Vec::new(); n];
        for (i, &region) in self.regions.iter().enumerate() {
            regions[region].push(i);
        }
        regions.sort_by_key(Vec::len);
        count(&regions, n, &mut [usize::MAX; MAX], 0) == 1
    }

    // Every step fills an empty cell. The solution checks the deductions,
    // but is never used to choose the next logical step.
    pub fn has_explanation(&self) -> bool {
        let mut cells = vec![EMPTY; self.regions.len()];
        let mut cats = 0;
        while cats < self.size {
            let Some(hint) = self.deduce(&cells) else {
                return false;
            };
            let add_cat = hint.kind != Rule::Locked;
            if add_cat != self.solution.contains(&hint.index) {
                return false;
            }
            cells[hint.index] = if add_cat { CAT } else { CROSS };
            cats += usize::from(add_cat);
        }
        true
    }

    pub fn hint(&self, cells: &[u8]) -> Option<Hint> {
        if let Some(&index) = self.solution.iter().find(|&&i| cells[i] == CROSS) {
            return Some(Hint {
                kind: Rule::Correct,
                index,
                related: vec![index],
            });
        }
        self.deduce(cells)
    }

    fn deduce(&self, cells: &[u8]) -> Option<Hint> {
        let n = self.size;
        let cats: Vec<_> = (0..cells.len()).filter(|&i| cells[i] == CAT).collect();
        let mut groups = vec![Vec::new(); 3 * n];
        for (i, &cell) in cells.iter().enumerate() {
            if cell != EMPTY || cats.iter().any(|&cat| self.conflict(i, cat)) {
                continue;
            }
            groups[self.regions[i]].push(i);
            groups[n + i / n].push(i);
            groups[2 * n + i % n].push(i);
        }
        for (group, options) in groups.iter().enumerate() {
            if let &[index] = options.as_slice() {
                let kind = [Rule::Region, Rule::Row, Rule::Column][group / n];
                let related = (0..cells.len())
                    .filter(|&i| [self.regions[i], n + i / n, 2 * n + i % n].contains(&group))
                    .collect();
                return Some(Hint {
                    kind,
                    index,
                    related,
                });
            }
        }
        for (region, options) in groups[..n].iter().enumerate() {
            let Some(&first) = options.first() else {
                continue;
            };
            for line in [n + first / n, 2 * n + first % n] {
                if options.iter().all(|i| groups[line].contains(i))
                    && let Some(&index) = groups[line].iter().find(|&&i| self.regions[i] != region)
                {
                    return Some(Hint {
                        kind: Rule::Locked,
                        index,
                        related: options.clone(),
                    });
                }
            }
        }
        None
    }

    fn conflict(&self, a: usize, b: usize) -> bool {
        let n = self.size;
        let dy = (a / n).abs_diff(b / n);
        let dx = (a % n).abs_diff(b % n);
        dx == 0 || dy == 0 || (dx == 1 && dy == 1) || self.regions[a] == self.regions[b]
    }
}

pub(super) fn neighbors(i: usize, n: usize) -> impl Iterator<Item = usize> {
    [
        i.checked_sub(n),
        (i + n < n * n).then_some(i + n),
        (!i.is_multiple_of(n)).then(|| i - 1),
        (i % n + 1 < n).then_some(i + 1),
    ]
    .into_iter()
    .flatten()
}

fn count(regions: &[Vec<usize>], n: usize, rows: &mut [usize; MAX], cols: u16) -> usize {
    let Some((head, tail)) = regions.split_first() else {
        return 1;
    };
    let mut total = 0;
    for &i in head {
        let (y, x) = (i / n, i % n);
        if rows[y] != usize::MAX
            || cols & (1 << x) != 0
            || (y > 0 && rows[y - 1].abs_diff(x) == 1)
            || (y + 1 < n && rows[y + 1].abs_diff(x) == 1)
        {
            continue;
        }
        rows[y] = x;
        total += count(tail, n, rows, cols | (1 << x));
        rows[y] = usize::MAX;
        if total >= 2 {
            return 2;
        }
    }
    total
}
