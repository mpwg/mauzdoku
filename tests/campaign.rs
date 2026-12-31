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

fn show(state: Value) -> Value {
    call(json!({"action":"hint", "state":state}))
}

fn apply(state: Value) -> Value {
    call(json!({"action":"apply","hint":state["hint"],"state":state}))
}

#[test]
fn hints_charge_on_display_only_and_never_automatically_change_the_board() {
    let offered = show(start());
    assert_eq!(
        offered["hint"],
        json!({"kind":"region","index":1,"related":[1]})
    );
    assert_eq!(offered["hints"], 1);
    assert_eq!(offered["cells"], start()["cells"]);
    let dismissed = call(json!({"action":"dismiss", "state":offered}));
    assert!(dismissed["hint"].is_null());
    assert_eq!(dismissed["hints"], 1);
    assert_eq!(dismissed["cells"], start()["cells"]);
    let mut again = apply(show(dismissed));
    assert_eq!(again["hints"], 2);
    assert_eq!(again["cells"][1], 2);
    for cell in [8, 7, 14] {
        again = place(again, cell);
    }
    assert_eq!(again["stars"], 2);
}

#[test]
fn a_wrong_cross_is_corrected_before_explaining_the_next_move() {
    let state = mark(place(place(start(), 8), 0), &[7, 9], true);
    let offered = show(state);
    assert_eq!(offered["hint"]["kind"], "correct");
    assert_eq!(offered["hint"]["index"], 7);
    let mut again = apply(offered);
    assert_eq!(again["cells"][7], 0);
    assert_eq!(again["cells"][9], 1);
    for _ in 0..3 {
        again = apply(show(again));
    }
    assert_eq!(again["won"], true);
    assert_eq!(again["stars"], 1);
}

#[test]
fn stale_suggestions_do_not_overwrite_new_moves_or_a_new_hint() {
    let state = show(start());
    let first = state["hint"].clone();
    assert!(first.is_object());
    let changed = place(state, 1);
    assert!(changed["hint"].is_null());
    let next = show(changed);
    assert_eq!(
        call(json!({"action":"apply","hint":first,"state":next})),
        next
    );
}

#[test]
fn restore_checks_the_board_and_the_attempt_instead_of_trusting_saved_json() {
    let state = show(place(mark(start(), &[0, 2], true), 14));
    assert!(state.is_object());
    assert_eq!(call(json!({"action":"restore","state":state})), state);
    for (field, invalid) in [
        ("/puzzle/size", json!(0)),
        ("/puzzle/regions/6", json!(4)),
        ("/puzzle/solution/2", json!(0)),
        ("/puzzle/solution/0", json!(99)),
        ("/cells/5", json!(2)),
        ("/cells/8", json!(3)),
        ("/hearts", json!(0)),
        ("/won", json!(true)),
        ("/hint/index", json!(8)),
    ] {
        let mut corrupt = state.clone();
        *corrupt.pointer_mut(field).unwrap() = invalid;
        assert!(
            call(json!({"action":"restore","state":corrupt})).is_null(),
            "{field}"
        );
    }
}

#[test]
fn a_region_confined_to_one_row_rules_out_another_region_in_that_row() {
    let mut state = start();
    state["puzzle"]["regions"] = json!([0, 0, 1, 1, 2, 2, 1, 1, 2, 3, 3, 3, 3, 3, 3, 3]);
    let offer = show(state);
    assert_eq!(
        offer["hint"],
        json!({"kind":"locked","index":2,"related":[0,1]})
    );
    let after = apply(offer);
    assert_eq!(after["cells"][2], 1);
    assert_eq!(after["cells"][3], 0);
    assert_eq!(after["errors"], 0);
}

#[test]
fn reject_ambiguous_and_disconnected_saved_boards() {
    let mut state = start();
    state["puzzle"]["regions"] = json!([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3]);
    assert!(call(json!({"action":"restore","state":state})).is_null());
    state["puzzle"]["regions"] = json!([2, 0, 1, 1, 2, 2, 1, 1, 2, 3, 3, 1, 2, 3, 3, 2]);
    assert!(call(json!({"action":"restore","state":state})).is_null());
}

fn next(state: Value) -> Value {
    call(json!({"action":"next","state":state,"seed":10}))
}

fn solve(mut state: Value) -> Value {
    let solution: Vec<usize> = serde_json::from_value(state["puzzle"]["solution"].clone()).unwrap();
    for index in solution {
        state = place(state, index);
    }
    assert_eq!(state["won"], true);
    state
}

#[test]
fn the_worker_cannot_replace_the_active_level_or_choose_the_difficulty() {
    let initial = mode(start(), false);
    assert_eq!(next(initial.clone()), initial);
    let won = solve(initial);
    let generated = call(json!({"action":"generate","size":won["nextSize"],"seed":45}));
    let second = call(json!({"action":"next","state":won,"puzzle":generated}));
    assert_eq!(second["puzzle"], generated);
    assert_eq!(second["classic"], false);
    assert_eq!(second["level"], 2);
    assert_eq!(second["won"], false);
    assert_eq!(second["stars"], 0);
    let stale = call(json!({"action":"generate","size":12,"seed":42}));
    let replacement = call(json!({"action":"next","state":won,"puzzle":stale}));
    assert_eq!(replacement["puzzle"]["size"], won["nextSize"]);
}

#[test]
fn offline_reserves_cover_all_sizes_without_immediate_repeats() {
    let mut state = start();
    let mut sizes = std::collections::BTreeSet::new();
    for _ in 0..22 {
        sizes.insert(state["puzzle"]["size"].as_u64().unwrap());
        let won = solve(state);
        assert_eq!(call(json!({"action":"restore","state":won})), won);
        let fresh = next(won.clone());
        assert_eq!(fresh["puzzle"]["size"], won["nextSize"]);
        assert_ne!(fresh["puzzle"]["regions"], won["puzzle"]["regions"]);
        assert_eq!(call(json!({"action":"restore","state":fresh})), fresh);
        state = fresh;
    }
    assert_eq!(sizes, (4..=12).collect());
}

#[test]
fn assistance_mistakes_and_long_active_times_slow_progress_without_changing_star_rules() {
    let mut baseline = start();
    for _ in 0..4 {
        baseline = next(solve(baseline));
    }
    let size = baseline["puzzle"]["size"].as_u64().unwrap();
    assert!(size > 4);
    let mut slow = baseline.clone();
    slow["elapsedMs"] = json!(2_000_000);
    let slow = solve(slow);
    assert_eq!(slow["stars"], 3);
    assert!(slow["nextSize"].as_u64().unwrap() < size);

    let assisted = solve(apply(show(apply(show(baseline.clone())))));
    assert!(assisted["nextSize"].as_u64().unwrap() < size);

    let wrong: Vec<_> = (0..size * size)
        .filter(|i| {
            !baseline["puzzle"]["solution"]
                .as_array()
                .unwrap()
                .contains(&json!(i))
        })
        .take(3)
        .collect();
    for idx in wrong {
        baseline = place(baseline, idx as usize);
    }
    let retry = solve(baseline);
    assert_eq!(retry["stars"], 3);
    assert_eq!(retry["attempt"], 2);
    assert!(retry["nextSize"].as_u64().unwrap() < size);
}

#[test]
fn an_exhausted_offline_reserve_rotates_instead_of_repeating_the_last_level() {
    let mut state = start();
    for _ in 0..2 {
        let mut layouts = std::collections::BTreeSet::new();
        for _ in 0..12 {
            state = next(solve(show(state)));
            assert_eq!(state["puzzle"]["size"], 4);
            assert!(
                layouts.insert(state["puzzle"]["regions"].to_string()),
                "repeated before exhausting supply"
            );
        }
    }
}
