// SPDX-License-Identifier: AGPL-3.0-or-later

//! The main thread and generator worker each instantiate their own module.
//! The host copies in one request, calls run synchronously, then copies out
//! the response before the next call. Neither pointer transfers ownership.

use std::cell::RefCell;

thread_local! {
    static INPUT: RefCell<[u8; 65536]> = const { RefCell::new([0; 65536]) };
    static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

/// The host may write up to 65536 bytes here between calls.
#[unsafe(no_mangle)]
pub extern "C" fn input_ptr() -> u32 {
    INPUT.with(|bytes| bytes.as_ptr() as u32)
}

/// Returns a borrowed UTF-8 buffer valid until the next run.
#[unsafe(no_mangle)]
pub extern "C" fn run(len: u32) -> u32 {
    let out = INPUT.with_borrow(|buf| match buf.get(..len as usize) {
        Some(request) => super::execute(request),
        None => b"null".to_vec(),
    });
    let ptr = out.as_ptr() as u32;
    OUTPUT.set(out);
    ptr
}

#[unsafe(no_mangle)]
pub extern "C" fn output_len() -> u32 {
    OUTPUT.with_borrow(|out| out.len() as u32)
}
