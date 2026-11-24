//! Nova Graphics — Display list builder and wgpu surface compositing interface.

use nova_layout::{LayoutBox, Rect};

#[derive(Debug, Clone)]
pub enum DisplayCommand {
    FillRect { rect: Rect, rgba: [u8; 4] },
    DrawText { text: String, x: f32, y: f32, size_px: f32, rgba: [u8; 4] },
}

#[derive(Debug, Default, Clone)]
pub struct DisplayList {
    pub commands: Vec<DisplayCommand>,
}

impl DisplayList {
    pub fn from_layout(root: &LayoutBox) -> Self {
        let mut list = Self::default();
        paint_box(root, &mut list.commands);
        list
    }
}

fn paint_box(b: &LayoutBox, out: &mut Vec<DisplayCommand>) {
    if b.style.background_rgba[3] > 0 {
        out.push(DisplayCommand::FillRect {
            rect: b.rect,
            rgba: b.style.background_rgba,
        });
    }
    if let Some(ref text) = b.text {
        let trimmed = text.trim();
        if !trimmed.is_empty() {
            out.push(DisplayCommand::DrawText {
                text: trimmed.to_string(),
                x: b.rect.x,
                y: b.rect.y + b.style.font_size_px,
                size_px: b.style.font_size_px,
                rgba: b.style.color_rgba,
            });
        }
    }
    for child in &b.children {
        paint_box(child, out);
    }
}
