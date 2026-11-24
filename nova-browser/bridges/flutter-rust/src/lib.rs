//! Typed FFI bridge between Flutter/Dart UI and Rust `nova-core`.
//!
//! Exposes stable opaque `EngineHandle` and `TabHandle` identifiers instead of
//! raw pointers to Dart, guarding against use-after-free and thread races.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, OnceLock};

use nova_core::{EngineConfig, NovaEngine};
use thiserror::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct EngineHandle(pub u64);

#[derive(Debug, Error)]
pub enum BridgeError {
    #[error("invalid or destroyed engine handle {0}")]
    InvalidHandle(u64),
    #[error("engine lock poisoned")]
    LockPoisoned,
    #[error("core engine error: {0}")]
    Core(#[from] nova_core::EngineError),
}

static NEXT_HANDLE: AtomicU64 = AtomicU64::new(1);
static REGISTRY: OnceLock<Mutex<HashMap<u64, NovaEngine>>> = OnceLock::new();

fn registry() -> &'static Mutex<HashMap<u64, NovaEngine>> {
    REGISTRY.get_or_init(|| Mutex::new(HashMap::new()))
}

pub fn create_engine() -> Result<EngineHandle, BridgeError> {
    let id = NEXT_HANDLE.fetch_add(1, Ordering::Relaxed);
    let mut guard = registry().lock().map_err(|_| BridgeError::LockPoisoned)?;
    guard.insert(id, NovaEngine::new(EngineConfig::default()));
    Ok(EngineHandle(id))
}

pub fn initialize_engine(handle: EngineHandle) -> Result<(), BridgeError> {
    let mut guard = registry().lock().map_err(|_| BridgeError::LockPoisoned)?;
    let engine = guard
        .get_mut(&handle.0)
        .ok_or(BridgeError::InvalidHandle(handle.0))?;
    engine.initialize()?;
    Ok(())
}

pub fn resize_surface(handle: EngineHandle, width: u32, height: u32) -> Result<(), BridgeError> {
    let mut guard = registry().lock().map_err(|_| BridgeError::LockPoisoned)?;
    let engine = guard
        .get_mut(&handle.0)
        .ok_or(BridgeError::InvalidHandle(handle.0))?;
    engine.resize(width, height);
    Ok(())
}

pub fn shutdown_engine(handle: EngineHandle) -> Result<bool, BridgeError> {
    let mut guard = registry().lock().map_err(|_| BridgeError::LockPoisoned)?;
    let mut engine = guard
        .remove(&handle.0)
        .ok_or(BridgeError::InvalidHandle(handle.0))?;
    let report = engine.shutdown();
    Ok(report.verified_zero_history)
}
