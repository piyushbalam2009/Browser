//! Nova Network — Strict TLS 1.3, URL validation, routing policy, and leak protection.

pub mod leak_guard;
pub mod network_policy;

use thiserror::Error;
use url::Url;

pub use network_policy::{NetworkPolicy, PolicyError, PrivacyProfile, RoutingMode, TransportStatus};

#[derive(Debug, Error)]
pub enum NetworkError {
    #[error("invalid URL: {0}")]
    InvalidUrl(#[from] url::ParseError),
    #[error("policy rejected request: {0}")]
    Policy(#[from] PolicyError),
    #[error("unapproved local network host '{0}' blocked")]
    LocalHostBlocked(String),
    #[error("redirect limit ({0}) exceeded")]
    TooManyRedirects(u8),
}

pub fn validate_request_url(raw: &str, policy: &NetworkPolicy) -> Result<Url, NetworkError> {
    let url = Url::parse(raw)?;
    if let Some(host) = url.host_str() {
        let lower = host.to_ascii_lowercase();
        if lower == "localhost" || lower.ends_with(".localhost") || lower.ends_with(".local") {
            return Err(NetworkError::LocalHostBlocked(lower));
        }
        if let Ok(ip) = lower.parse() {
            if leak_guard::is_restricted_ip(ip) {
                return Err(NetworkError::LocalHostBlocked(lower));
            }
        }
    }
    policy.evaluate(&url)?;
    Ok(url)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tor_mode_fails_closed_when_circuit_not_ready() {
        let policy = NetworkPolicy {
            mode: RoutingMode::Tor,
            profile: PrivacyProfile::Tor,
            transport: TransportStatus::default(),
            block_trackers: true,
        };
        let err = validate_request_url("https://example.com", &policy).unwrap_err();
        assert!(matches!(err, NetworkError::Policy(PolicyError::TorFailClosed)));
    }

    #[test]
    fn private_ip_and_localhost_blocked() {
        let policy = NetworkPolicy::default();
        assert!(validate_request_url("http://127.0.0.1/secret", &policy).is_err());
        assert!(validate_request_url("http://169.254.169.254/latest", &policy).is_err());
        assert!(validate_request_url("https://example.com/", &policy).is_ok());
    }
}
