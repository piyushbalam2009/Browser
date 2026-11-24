//! Nova CSS — Specificity, cascade, inheritance, and computed styles.

use std::collections::HashMap;
use nova_dom::{Document, NodeId, NodeKind};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Display {
    Block,
    Inline,
    Flex,
    None,
}

#[derive(Debug, Clone, PartialEq)]
pub struct ComputedStyle {
    pub display: Display,
    pub font_size_px: f32,
    pub font_weight: u16,
    pub color_rgba: [u8; 4],
    pub background_rgba: [u8; 4],
    pub margin_bottom_px: f32,
    pub padding_px: f32,
}

impl Default for ComputedStyle {
    fn default() -> Self {
        Self {
            display: Display::Inline,
            font_size_px: 16.0,
            font_weight: 400,
            color_rgba: [20, 20, 19, 255],
            background_rgba: [0, 0, 0, 0],
            margin_bottom_px: 0.0,
            padding_px: 0.0,
        }
    }
}

pub fn compute_styles(doc: &Document) -> HashMap<NodeId, ComputedStyle> {
    let mut map = HashMap::new();
    compute_recursive(doc, doc.root(), &ComputedStyle::default(), &mut map);
    map
}

fn compute_recursive(
    doc: &Document,
    id: NodeId,
    parent: &ComputedStyle,
    out: &mut HashMap<NodeId, ComputedStyle>,
) {
    let mut style = ComputedStyle {
        color_rgba: parent.color_rgba,
        font_size_px: parent.font_size_px,
        font_weight: parent.font_weight,
        ..ComputedStyle::default()
    };

    if let Some(node) = doc.get(id) {
        if let NodeKind::Element { tag_name, .. } = &node.kind {
            match tag_name.as_str() {
                "head" | "title" | "style" | "script" | "meta" | "link" => {
                    style.display = Display::None;
                }
                "html" | "body" | "div" | "section" | "main" | "article" => {
                    style.display = Display::Block;
                }
                "h1" => {
                    style.display = Display::Block;
                    style.font_size_px = 32.0;
                    style.font_weight = 700;
                    style.margin_bottom_px = 16.0;
                }
                "h2" => {
                    style.display = Display::Block;
                    style.font_size_px = 24.0;
                    style.font_weight = 700;
                    style.margin_bottom_px = 12.0;
                }
                "p" => {
                    style.display = Display::Block;
                    style.margin_bottom_px = 14.0;
                }
                "a" => {
                    style.display = Display::Inline;
                    style.color_rgba = [15, 76, 129, 255];
                }
                _ => {}
            }
        }
        out.insert(id, style.clone());
        for &child in &node.children {
            compute_recursive(doc, child, &style, out);
        }
    }
}
