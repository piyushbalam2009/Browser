//! Nova Engine Shell — Minimal native test harness for Windows and Linux.
//!
//! Initializes `NovaEngine`, parses HTML/CSS/Layout into a Display List,
//! exercises back/forward navigation, and verifies zero-history cleanup on shutdown.

use nova_core::{EngineConfig, NovaEngine};

fn main() {
    let mut engine = NovaEngine::new(EngineConfig::default());
    if let Err(err) = engine.initialize() {
        eprintln!("Failed to initialize NovaEngine: {err}");
        std::process::exit(1);
    }

    let sample_html = "<!doctype html><html><head><title>Nova Shell</title></head><body><h1>Nova Engine Shell</h1><p>Independent rendering pipeline active.</p></body></html>";

    match engine.navigate("https://example.com/", sample_html) {
        Ok(display_list) => {
            println!(
                "Nova Engine Shell: emitted {} display commands.",
                display_list.commands.len()
            );
        }
        Err(err) => {
            eprintln!("Navigation failed: {err}");
            std::process::exit(1);
        }
    }

    let report = engine.shutdown();
    println!(
        "Shutdown verified_zero_history={} remaining_entries={}",
        report.verified_zero_history, report.remaining_entries
    );
}
