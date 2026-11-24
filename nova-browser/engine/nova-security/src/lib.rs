//! Nova Security — Origin model, Same-Origin Policy, and Sandbox process boundaries.

use url::Url;

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Origin {
    pub scheme: String,
    pub host: String,
    pub port: u16,
}

impl Origin {
    pub fn from_url(url: &Url) -> Option<Self> {
        let host = url.host_str()?.to_ascii_lowercase();
        let port = url.port_or_known_default()?;
        Some(Self {
            scheme: url.scheme().to_ascii_lowercase(),
            host,
            port,
        })
    }

    pub fn is_same_origin(&self, other: &Self) -> bool {
        self == other
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ProcessRole {
    BrowserUi,
    BrowserCoordinator,
    NetworkService,
    WebsiteRenderer,
    JavaScriptRuntime,
    GpuCompositor,
    StorageService,
}
