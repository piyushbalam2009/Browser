//! Nova DOM — Independent arena-allocated Document Object Model.
//!
//! Tracks live DOM mutations so style and layout invalidation remain explicit
//! and free of cyclic reference leaks.

use std::collections::BTreeMap;

/// Stable node identifier within a `Document`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct NodeId(pub usize);

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum NodeKind {
    Document,
    Element {
        tag_name: String,
        attributes: BTreeMap<String, String>,
    },
    Text(String),
    Comment(String),
}

#[derive(Debug, Clone)]
pub struct Node {
    pub id: NodeId,
    pub kind: NodeKind,
    pub parent: Option<NodeId>,
    pub children: Vec<NodeId>,
}

/// Live DOM tree storing nodes in a contiguous arena with monotonic mutation versioning.
#[derive(Debug, Clone)]
pub struct Document {
    nodes: Vec<Node>,
    root: NodeId,
    mutation_generation: u64,
}

impl Default for Document {
    fn default() -> Self {
        Self::new()
    }
}

impl Document {
    pub fn new() -> Self {
        let root = NodeId(0);
        let root_node = Node {
            id: root,
            kind: NodeKind::Document,
            parent: None,
            children: Vec::new(),
        };
        Self {
            nodes: vec![root_node],
            root,
            mutation_generation: 0,
        }
    }

    pub fn root(&self) -> NodeId {
        self.root
    }

    pub fn mutation_generation(&self) -> u64 {
        self.mutation_generation
    }

    pub fn len(&self) -> usize {
        self.nodes.len()
    }

    pub fn is_empty(&self) -> bool {
        self.nodes.is_empty()
    }

    pub fn get(&self, id: NodeId) -> Option<&Node> {
        self.nodes.get(id.0)
    }

    pub fn create_element(&mut self, tag_name: &str, attributes: BTreeMap<String, String>) -> NodeId {
        let id = NodeId(self.nodes.len());
        self.nodes.push(Node {
            id,
            kind: NodeKind::Element {
                tag_name: tag_name.to_ascii_lowercase(),
                attributes,
            },
            parent: None,
            children: Vec::new(),
        });
        self.mutation_generation = self.mutation_generation.saturating_add(1);
        id
    }

    pub fn create_text(&mut self, text: impl Into<String>) -> NodeId {
        let id = NodeId(self.nodes.len());
        self.nodes.push(Node {
            id,
            kind: NodeKind::Text(text.into()),
            parent: None,
            children: Vec::new(),
        });
        self.mutation_generation = self.mutation_generation.saturating_add(1);
        id
    }

    pub fn append_child(&mut self, parent: NodeId, child: NodeId) -> bool {
        if parent.0 >= self.nodes.len() || child.0 >= self.nodes.len() || parent == child {
            return false;
        }
        self.nodes[child.0].parent = Some(parent);
        self.nodes[parent.0].children.push(child);
        self.mutation_generation = self.mutation_generation.saturating_add(1);
        true
    }

    pub fn text_content(&self, id: NodeId) -> String {
        let mut out = String::new();
        self.collect_text(id, &mut out);
        out
    }

    fn collect_text(&self, id: NodeId, out: &mut String) {
        if let Some(node) = self.nodes.get(id.0) {
            match &node.kind {
                NodeKind::Text(t) => out.push_str(t),
                NodeKind::Document | NodeKind::Element { .. } => {
                    for &child in &node.children {
                        self.collect_text(child, out);
                    }
                }
                NodeKind::Comment(_) => {}
            }
        }
    }

    pub fn find_elements_by_tag(&self, tag: &str) -> Vec<NodeId> {
        let needle = tag.to_ascii_lowercase();
        self.nodes
            .iter()
            .filter_map(|n| match &n.kind {
                NodeKind::Element { tag_name, .. } if tag_name == &needle => Some(n.id),
                _ => None,
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn arena_dom_mutations_increment_generation() {
        let mut doc = Document::new();
        let body = doc.create_element("body", BTreeMap::new());
        let h1 = doc.create_element("h1", BTreeMap::new());
        let text = doc.create_text("Nova Engine");
        assert!(doc.append_child(doc.root(), body));
        assert!(doc.append_child(body, h1));
        assert!(doc.append_child(h1, text));
        assert_eq!(doc.text_content(body), "Nova Engine");
        assert_eq!(doc.find_elements_by_tag("H1"), vec![h1]);
        assert!(doc.mutation_generation() >= 6);
    }
}
