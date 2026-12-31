// SPDX-License-Identifier: AGPL-3.0-or-later

use serde_json::{Value, json};

fn call(request: Value) -> Value {
    serde_json::from_slice(&mauzdoku::execute(&serde_json::to_vec(&request).unwrap())).unwrap()
}

fn start() -> Value {
    call(json!({"action": "start"}))
}

fn place(state: Value, index: usize) -> Value {
    call(json!({"action": "place", "state": state, "index": index}))
}

#[test]
fn the_last_cat_completes_the_first_level() {
    let mut state = start();
    assert_eq!(state["puzzle"]["size"], 4);
    for cell in [1, 7, 8, 14] {
        assert_eq!(state["won"], false);
        state = place(state, cell);
        assert_eq!(state["cells"][cell], 2);
    }
    assert_eq!(state["won"], true);
    assert_eq!(state["stars"], 3);
    assert_eq!(state["level"], 1);
    assert_eq!(place(state.clone(), 3), state);
}

fn mode(state: Value, classic: bool) -> Value {
    call(json!({"action":"mode", "state":state, "classic":classic}))
}

fn mark(state: Value, indices: &[usize], marked: bool) -> Value {
    call(json!({"action":"mark","state":state, "indices": indices, "marked": marked}))
}

#[test]
fn swiping_sets_or_erases_crosses_without_changing_cats_or_error_cells() {
    let state = mark(place(place(start(), 1), 0), &[0, 1, 2, 2, 3], true);
    assert_eq!(&state["cells"].as_array().unwrap()[..4], &[3, 2, 1, 1]);
    let erased = mark(state, &[0, 1, 2, 3], false);
    assert_eq!(&erased["cells"].as_array().unwrap()[..4], &[3, 2, 0, 0]);
    assert_eq!(place(erased.clone(), 0), erased);
    assert_eq!(erased["hearts"], 2);
    assert_eq!(erased["errors"], 1);
}

#[test]
fn changing_modes_only_refills_hearts_on_the_return_to_classic() {
    let state = mark(place(start(), 6), &[5], true);
    assert_eq!(state["hearts"], 2);
    assert_eq!(mode(state.clone(), true), state);
    let relaxed = place(mode(state, false), 0);
    assert_eq!(relaxed["hearts"], 2);
    let mut again = mode(relaxed, true);
    assert_eq!(again["hearts"], 3);
    assert_eq!(again["errors"], 2);
    assert_eq!(again["cells"][5], 1);
    for cell in [8, 7, 14, 1] {
        again = place(again, cell);
    }
    assert_eq!(again["stars"], 2);
}

#[test]
fn loss_starts_only_one_fresh_attempt_on_the_same_puzzle() {
    let mut state = place(start(), 1);
    let board = state["puzzle"].clone();
    state["elapsedMs"] = json!(18000);
    for cell in [2, 3, 4] {
        state = place(state, cell);
    }
    assert_eq!(state["attempt"], 2);
    assert_eq!(state["level"], 1);
    assert_eq!(state["puzzle"], board);
    assert_eq!(state["cells"], json!(vec![0; 16]));
    assert_eq!(state["hearts"], 3);
    assert_eq!(state["elapsedMs"], 0);
    assert_eq!(state["errors"], 0);
    let restart = call(json!({"action":"restart", "state":mode(state,false)}));
    assert_eq!(restart["attempt"], 3);
    assert_eq!(restart["classic"], false);
}
