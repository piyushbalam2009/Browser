//! Nova Layout — Box model geometry, block flow, and reflow calculation.

use std::collections::HashMap;
use nova_css::{ComputedStyle, Display};
use nova_dom::{Document, NodeId};

#[derive(Debug, Clone, Copy, Default)]
pub struct Rect {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

#[derive(Debug, Clone)]
pub struct LayoutBox {
    pub node_id: NodeId,
    pub rect: Rect,
    pub style: ComputedStyle,
    pub text: Option<String>,
    pub children: Vec<LayoutBox>,
}

pub fn build_layout_tree(
    doc: &Document,
    styles: &HashMap<NodeId, ComputedStyle>,
    viewport_width: f32,
) -> LayoutBox {
    let mut cursor_y = 24.0_f32;
    let children = layout_children(doc, doc.root(), styles, 24.0, &mut cursor_y, (viewport_width - 48.0).max(200.0));
    LayoutBox {
        node_id: doc.root(),
        rect: Rect {
            x: 0.0,
            y: 0.0,
            width: viewport_width,
            height: cursor_y + 24.0,
        },
        style: ComputedStyle::default(),
        text: None,
        children,
    }
}

fn layout_children(
    doc: &Document,
    parent_id: NodeId,
    styles: &HashMap<NodeId, ComputedStyle>,
    x: f32,
    cursor_y: &mut f32,
    max_width: f32,
) -> Vec<LayoutBox> {
    let mut boxes = Vec::new();
    let Some(parent) = doc.get(parent_id) else {
        return boxes;
    };

    for &child_id in &parent.children {
        let style = styles.get(&child_id).cloned().unwrap_or_default();
        if style.display == Display::None {
            continue;
        }
        let start_y = *cursor_y;
        let text = doc.text_content(child_id);
        let nested = layout_children(doc, child_id, styles, x + style.padding_px, cursor_y, max_width - style.padding_px * 2.0);
        let line_h = style.font_size_px * 1.5;
        let height = if nested.is_empty() && !text.trim().is_empty() {
            *cursor_y += line_h + style.margin_bottom_px;
            line_h
        } else {
            (*cursor_y - start_y).max(0.0)
        };
        boxes.push(LayoutBox {
            node_id: child_id,
            rect: Rect {
                x,
                y: start_y,
                width: max_width,
                height,
            },
            style,
            text: if nested.is_empty() { Some(text) } else { None },
            children: nested,
        });
    }
    boxes
}
