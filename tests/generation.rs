// SPDX-License-Identifier: AGPL-3.0-or-later

use serde_json::{Value, json};
use std::collections::BTreeSet;

fn request(v: Value) -> Value {
    serde_json::from_slice(&mauzdoku::execute(&serde_json::to_vec(&v).unwrap())).unwrap()
}

fn generated(size: usize, seed: u32) -> Value {
    request(json!({"action":"generate","size":size,"seed":seed}))
}

// This oracle works by row rather than region. It never uses the solution
// or hint logic from the game to decide which placements are possible.
fn enumerate(size: usize, regions: &[usize], cats: &mut Vec<usize>, results: &mut Vec<Vec<usize>>) {
    let y = cats.len();
    if y == size {
        results.push(cats.clone());
        return;
    }
    for x in 0..size {
        let i = y * size + x;
        if cats
            .iter()
            .any(|&j| x == j % size || regions[i] == regions[j])
            || cats.last().is_some_and(|j| x.abs_diff(j % size) == 1)
        {
            continue;
        }
        cats.push(i);
        enumerate(size, regions, cats, results);
        cats.pop();
    }
}

#[test]
fn generated_levels_have_one_independently_verified_solution() {
    for size in 4..=12 {
        let puzzle = generated(size, 42);
        assert_eq!(puzzle["size"], size);
        let regions: Vec<usize> = serde_json::from_value(puzzle["regions"].clone()).unwrap();
        let mut results = vec![];
        enumerate(size, &regions, &mut vec![], &mut results);
        assert_eq!(json!(results), json!([puzzle["solution"]]), "size={size}");
    }
}

#[test]
fn generator_is_seeded_and_changes_the_layout_at_every_size() {
    for size in 4..=12 {
        assert_eq!(generated(size, 0), generated(size, 0));
        let layouts: BTreeSet<_> = (0..8)
            .map(|seed| {
                let puzzle = generated(size, seed);
                assert_eq!(puzzle["size"], size, "seed={seed}");
                puzzle["regions"].to_string()
            })
            .collect();
        assert!(layouts.len() >= 6, "size={size}");
    }
    for size in [0, 3, 13, 99999] {
        assert!(generated(size, 1).is_null());
    }
}

#[test]
fn players_can_finish_large_boards_after_placing_other_cats_and_erroneous_crosses() {
    for size in [4, 7, 10, 12] {
        let puzzle = generated(size, 9834);
        assert_eq!(puzzle["size"], size);
        let mut s = request(json!({"action":"start"}));
        s["puzzle"] = puzzle.clone();
        s["cells"] = json!(vec![0; size * size]);
        s["nextSize"] = json!(size);
        s = request(json!({"action":"restore","state":s}));
        assert_eq!(s["puzzle"], puzzle);
        s = request(json!({"action":"place","index":puzzle["solution"][size-1],"state":s}));
        s = request(
            json!({"action":"mark","indices":[puzzle["solution"][0]],"marked":true,"state":s}),
        );
        for i in 0..=size * size {
            s = request(json!({"action":"hint","state":s}));
            let hint = &s["hint"];
            assert!(hint.is_object(), "Missing hint on {size} at step {i}");
            if i == 0 {
                assert_eq!(hint["kind"], "correct");
            }
            s = request(json!({"action":"apply","hint":hint,"state":s}));
            if s["won"] == true {
                break;
            }
        }
        assert_eq!(s["won"], true);
        assert_eq!(s["errors"], 0);
    }
}
