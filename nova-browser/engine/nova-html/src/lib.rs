//! Nova HTML — HTML tokenizer & tree builder producing `nova_dom::Document`.

use std::collections::BTreeMap;
use nova_dom::{Document, NodeId};

const VOID_ELEMENTS: &[&str] = &[
    "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source",
    "track", "wbr",
];

#[derive(Debug)]
pub struct ParseOutput {
    pub document: Document,
    pub title: String,
    pub inline_styles: Vec<String>,
}

/// Parses an HTML document into a `nova_dom::Document` with basic malformed-tag recovery.
pub fn parse_html(input: &str) -> ParseOutput {
    let mut doc = Document::new();
    let mut stack: Vec<(String, NodeId)> = vec![("#document".to_string(), doc.root())];
    let bytes = input.as_bytes();
    let len = bytes.len();
    let mut i = 0;

    while i < len {
        if bytes[i] == b'<' {
            if input[i..].starts_with("<!--") {
                if let Some(end) = input[i + 4..].find("-->") {
                    i += 4 + end + 3;
                    continue;
                } else {
                    break;
                }
            }
            if i + 1 < len && bytes[i + 1] == b'/' {
                if let Some(end) = input[i + 2..].find('>') {
                    let close_tag = input[i + 2..i + 2 + end].trim().to_ascii_lowercase();
                    if let Some(pos) = stack.iter().rposition(|(name, _)| name == &close_tag) {
                        if pos > 0 {
                            stack.truncate(pos);
                        }
                    }
                    i += 2 + end + 1;
                    continue;
                }
            }
            if let Some(end) = input[i + 1..].find('>') {
                let inside = input[i + 1..i + 1 + end].trim();
                if !inside.starts_with('!') && !inside.is_empty() {
                    let self_closing = inside.ends_with('/');
                    let body = inside.trim_end_matches('/').trim();
                    let mut parts = body.split_whitespace();
                    if let Some(raw_tag) = parts.next() {
                        let tag = raw_tag.to_ascii_lowercase();
                        let attrs = BTreeMap::new();
                        let parent = stack.last().map(|(_, id)| *id).unwrap_or_else(|| doc.root());
                        let el = doc.create_element(&tag, attrs);
                        doc.append_child(parent, el);
                        if !self_closing && !VOID_ELEMENTS.contains(&tag.as_str()) {
                            stack.push((tag, el));
                        }
                    }
                }
                i += 1 + end + 1;
                continue;
            }
        }

        let next = input[i + 1..].find('<').map(|o| i + 1 + o).unwrap_or(len);
        let text = &input[i..next];
        if !text.is_empty() {
            let parent = stack.last().map(|(_, id)| *id).unwrap_or_else(|| doc.root());
            let tid = doc.create_text(text);
            doc.append_child(parent, tid);
        }
        i = next;
    }

    let title = doc
        .find_elements_by_tag("title")
        .first()
        .map(|&id| doc.text_content(id).trim().to_string())
        .unwrap_or_default();

    let inline_styles = doc
        .find_elements_by_tag("style")
        .into_iter()
        .map(|id| doc.text_content(id))
        .collect();

    ParseOutput {
        document: doc,
        title,
        inline_styles,
    }
}
