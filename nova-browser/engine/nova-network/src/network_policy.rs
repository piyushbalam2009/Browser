//! Unified routing policy for Nova Browser.
//!
//! Every network request must pass through `NetworkPolicy::evaluate`.
//! Tor and Custom VPN modes operate strictly fail-closed: direct clearnet
//! fallback is never permitted when the selected transport is unavailable.

use serde::{Deserialize, Serialize};
use thiserror::Error;
use url::Url;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum RoutingMode {
    EncryptedStandard,
    CustomVpn,
    Tor,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum PrivacyProfile {
    Standard,
    Strict,
    Tor,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TransportStatus {
    pub vpn_tunnel_connected: bool,
    pub tor_circuit_ready: bool,
}

impl Default for TransportStatus {
    fn default() -> Self {
        Self {
            vpn_tunnel_connected: false,
            tor_circuit_ready: false,
        }
    }
}

#[derive(Debug, Error, PartialEq, Eq)]
pub enum PolicyError {
    #[error("scheme '{0}' is blocked by Nova Network policy")]
    BlockedScheme(String),
    #[error("strict privacy profile prohibits unencrypted HTTP connections")]
    HttpsOnlyRequired,
    #[error("Tor fail-closed guard: no active Tor circuit; direct fallback prohibited")]
    TorFailClosed,
    #[error("VPN kill-switch active: tunnel disconnected; direct bypass blocked")]
    VpnFailClosed,
    #[error("known tracker domain '{0}' blocked")]
    TrackerBlocked(String),
}

#[derive(Debug, Clone)]
pub struct NetworkPolicy {
    pub mode: RoutingMode,
    pub profile: PrivacyProfile,
    pub transport: TransportStatus,
    pub block_trackers: bool,
}

impl Default for NetworkPolicy {
    fn default() -> Self {
        Self {
            mode: RoutingMode::EncryptedStandard,
            profile: PrivacyProfile::Standard,
            transport: TransportStatus::default(),
            block_trackers: true,
        }
    }
}

impl NetworkPolicy {
    pub fn evaluate(&self, url: &Url) -> Result<(), PolicyError> {
        match url.scheme() {
            "http" | "https" => {}
            other => return Err(PolicyError::BlockedScheme(other.to_string())),
        }

        match self.mode {
            RoutingMode::Tor if !self.transport.tor_circuit_ready => {
                return Err(PolicyError::TorFailClosed);
            }
            RoutingMode::CustomVpn if !self.transport.vpn_tunnel_connected => {
                return Err(PolicyError::VpnFailClosed);
            }
            _ => {}
        }

        if matches!(self.profile, PrivacyProfile::Strict | PrivacyProfile::Tor)
            && url.scheme() == "http"
        {
            return Err(PolicyError::HttpsOnlyRequired);
        }

        if self.block_trackers {
            if let Some(host) = url.host_str() {
                if crate::leak_guard::is_known_tracker(host) {
                    return Err(PolicyError::TrackerBlocked(host.to_string()));
                }
            }
        }

        Ok(())
    }
}
