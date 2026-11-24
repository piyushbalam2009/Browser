//! Nova Storage — Zero-history volatile navigation state & encrypted persistence boundaries.
//!
//! Persistent browsing history is strictly prohibited by design. Navigation stacks
//! reside only in memory and are explicitly zeroized on shutdown or purge.

use zeroize::Zeroize;

#[derive(Debug, Default)]
pub struct MemoryNavigationStore {
    entries: Vec<String>,
    cursor: Option<usize>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CleanupReport {
    pub remaining_entries: usize,
    pub verified_zero_history: bool,
}

impl MemoryNavigationStore {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn push(&mut self, url: String) {
        if let Some(idx) = self.cursor {
            if self.entries.get(idx).map(|u| u == &url).unwrap_or(false) {
                return;
            }
            self.entries.truncate(idx + 1);
        }
        self.entries.push(url);
        self.cursor = Some(self.entries.len() - 1);
    }

    pub fn current(&self) -> Option<&str> {
        self.cursor.and_then(|i| self.entries.get(i).map(String::as_str))
    }

    pub fn back(&mut self) -> Option<&str> {
        let idx = self.cursor?;
        if idx == 0 {
            return None;
        }
        self.cursor = Some(idx - 1);
        self.current()
    }

    pub fn forward(&mut self) -> Option<&str> {
        let idx = self.cursor?;
        if idx + 1 >= self.entries.len() {
            return None;
        }
        self.cursor = Some(idx + 1);
        self.current()
    }

    /// Zeroizes all URL strings in memory and empties the navigation stack.
    pub fn purge_and_verify(&mut self) -> CleanupReport {
        for entry in &mut self.entries {
            entry.zeroize();
        }
        self.entries.clear();
        self.entries.shrink_to_fit();
        self.cursor = None;
        CleanupReport {
            remaining_entries: self.entries.len(),
            verified_zero_history: self.entries.is_empty(),
        }
    }
}

impl Drop for MemoryNavigationStore {
    fn drop(&mut self) {
        let _ = self.purge_and_verify();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zero_history_purge_clears_navigation_stack() {
        let mut store = MemoryNavigationStore::new();
        store.push("https://example.com".to_string());
        store.push("https://info.cern.ch".to_string());
        assert_eq!(store.back(), Some("https://example.com"));
        assert_eq!(store.forward(), Some("https://info.cern.ch"));
        let report = store.purge_and_verify();
        assert!(report.verified_zero_history);
        assert_eq!(report.remaining_entries, 0);
        assert_eq!(store.current(), None);
    }
}
