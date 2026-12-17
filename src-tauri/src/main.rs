// Windows only (no console window behind a release build); harmless on the Mac.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    fixer_lib::run()
}
