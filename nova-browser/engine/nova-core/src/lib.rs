//! Nova Core — Lifecycle, navigation orchestration, and rendering pipeline coordinator.

use nova_css::compute_styles;
use nova_graphics::DisplayList;
use nova_html::parse_html;
use nova_layout::build_layout_tree;
use nova_network::{validate_request_url, NetworkError, NetworkPolicy};
use nova_storage::{CleanupReport, MemoryNavigationStore};
use thiserror::Error;

#[derive(Debug, Clone)]
pub struct EngineConfig {
    pub viewport_width: u32,
    pub viewport_height: u32,
    pub network_policy: NetworkPolicy,
}

impl Default for EngineConfig {
    fn default() -> Self {
        Self {
            viewport_width: 1280,
            viewport_height: 800,
            network_policy: NetworkPolicy::default(),
        }
    }
}

#[derive(Debug, Error)]
pub enum EngineError {
    #[error("engine is not initialized")]
    NotInitialized,
    #[error("network validation error: {0}")]
    Network(#[from] NetworkError),
    #[error("no navigation target available")]
    NoHistoryEntry,
}

pub struct NovaEngine {
    config: EngineConfig,
    initialized: bool,
    navigation: MemoryNavigationStore,
    last_display_list: DisplayList,
}

impl NovaEngine {
    pub fn new(config: EngineConfig) -> Self {
        Self {
            config,
            initialized: false,
            navigation: MemoryNavigationStore::new(),
            last_display_list: DisplayList::default(),
        }
    }

    pub fn initialize(&mut self) -> Result<(), EngineError> {
        self.initialized = true;
        Ok(())
    }

    pub fn navigate(&mut self, raw_url: &str, html_body: &str) -> Result<&DisplayList, EngineError> {
        if !self.initialized {
            return Err(EngineError::NotInitialized);
        }
        let validated = validate_request_url(raw_url, &self.config.network_policy)?;
        self.navigation.push(validated.to_string());

        let parsed = parse_html(html_body);
        let styles = compute_styles(&parsed.document);
        let layout = build_layout_tree(&parsed.document, &styles, self.config.viewport_width as f32);
        self.last_display_list = DisplayList::from_layout(&layout);
        Ok(&self.last_display_list)
    }

    pub fn back(&mut self) -> Result<String, EngineError> {
        self.navigation
            .back()
            .map(str::to_string)
            .ok_or(EngineError::NoHistoryEntry)
    }

    pub fn forward(&mut self) -> Result<String, EngineError> {
        self.navigation
            .forward()
            .map(str::to_string)
            .ok_or(EngineError::NoHistoryEntry)
    }

    pub fn stop(&mut self) {}

    pub fn resize(&mut self, width: u32, height: u32) {
        self.config.viewport_width = width;
        self.config.viewport_height = height;
    }

    pub fn shutdown(&mut self) -> CleanupReport {
        self.initialized = false;
        self.last_display_list.commands.clear();
        self.navigation.purge_and_verify()
    }
}
