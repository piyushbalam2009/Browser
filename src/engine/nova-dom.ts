import type { DomNode } from './types';

export function createDocumentNode(id = 0): DomNode {
  return {
    id,
    type: 'document',
    parentId: null,
    children: [],
  };
}

export function createElementNode(
  id: number,
  tagName: string,
  attributes: Record<string, string> = {},
  parentId: number | null = null
): DomNode {
  return {
    id,
    type: 'element',
    tagName: tagName.toLowerCase(),
    attributes,
    parentId,
    children: [],
  };
}

export function createTextNode(id: number, text: string, parentId: number | null = null): DomNode {
  return {
    id,
    type: 'text',
    text,
    parentId,
    children: [],
  };
}

export function appendChild(parent: DomNode, child: DomNode): void {
  child.parentId = parent.id;
  parent.children.push(child);
}

export function removeChild(parent: DomNode, childId: number): boolean {
  const idx = parent.children.findIndex((c) => c.id === childId);
  if (idx === -1) return false;
  parent.children[idx].parentId = null;
  parent.children.splice(idx, 1);
  return true;
}

export function getAttribute(node: DomNode, name: string): string | undefined {
  if (node.type !== 'element' || !node.attributes) return undefined;
  return node.attributes[name.toLowerCase()];
}

export function setAttribute(node: DomNode, name: string, value: string): void {
  if (node.type !== 'element') return;
  if (!node.attributes) node.attributes = {};
  node.attributes[name.toLowerCase()] = value;
}

export function getClassList(node: DomNode): string[] {
  const cls = getAttribute(node, 'class');
  if (!cls) return [];
  return cls.trim().split(/\s+/).filter(Boolean);
}

export function getTextContent(node: DomNode): string {
  if (node.type === 'text') return node.text ?? '';
  if (node.type === 'comment') return '';
  return node.children.map(getTextContent).join('');
}

export function indexNodesById(root: DomNode): Map<number, DomNode> {
  const map = new Map<number, DomNode>();
  const stack: DomNode[] = [root];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    map.set(cur.id, cur);
    for (let i = cur.children.length - 1; i >= 0; i--) {
      stack.push(cur.children[i]);
    }
  }
  return map;
}

export function countDomNodes(root: DomNode): number {
  let count = 1;
  for (const child of root.children) {
    count += countDomNodes(child);
  }
  return count;
}

export function findElementsByTag(root: DomNode, tagName: string): DomNode[] {
  const target = tagName.toLowerCase();
  const out: DomNode[] = [];
  const walk = (node: DomNode) => {
    if (node.type === 'element' && node.tagName === target) {
      out.push(node);
    }
    for (const child of node.children) walk(child);
  };
  walk(root);
  return out;
}

/**
 * Matches a single compound CSS selector (e.g. `div.card#main[data-role="hero"]`)
 * against a DOM Element node.
 */
export function matchesSimpleSelector(node: DomNode, simple: string): boolean {
  if (node.type !== 'element') return false;
  const trimmed = simple.trim();
  if (!trimmed) return false;
  if (trimmed === '*') return true;

  // Strip pseudo-classes like :hover, :visited, :first-child for static pass
  const withoutPseudo = trimmed.replace(/:+[a-zA-Z0-9_-]+(\([^)]*\))?/g, '');
  if (!withoutPseudo) return true;

  // Parse tag, #id, .class, [attr] / [attr=val]
  let remaining = withoutPseudo;

  // Attribute selectors
  const attrRegex = /\[([a-zA-Z0-9_-]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g;
  let attrMatch: RegExpExecArray | null;
  while ((attrMatch = attrRegex.exec(withoutPseudo)) !== null) {
    const attrName = attrMatch[1].toLowerCase();
    const expected = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4];
    const actual = getAttribute(node, attrName);
    if (actual === undefined) return false;
    if (expected !== undefined && actual !== expected) return false;
  }
  remaining = remaining.replace(attrRegex, '');

  // ID selector
  const idMatch = remaining.match(/#([a-zA-Z0-9_-]+)/);
  if (idMatch) {
    if (getAttribute(node, 'id') !== idMatch[1]) return false;
    remaining = remaining.replace(/#[a-zA-Z0-9_-]+/g, '');
  }

  // Class selectors
  const classMatches = remaining.match(/\.([a-zA-Z0-9_-]+)/g);
  if (classMatches) {
    const classes = getClassList(node);
    for (const cm of classMatches) {
      const clsName = cm.slice(1);
      if (!classes.includes(clsName)) return false;
    }
    remaining = remaining.replace(/\.[a-zA-Z0-9_-]+/g, '');
  }

  // Tag selector
  const tag = remaining.trim().toLowerCase();
  if (tag && tag !== '*' && node.tagName !== tag) {
    return false;
  }

  return true;
}

/**
 * Matches a full CSS selector supporting descendant (` `) and direct child (`>`) combinators.
 */
export function matchesSelector(
  node: DomNode,
  selector: string,
  nodeMap: Map<number, DomNode>
): boolean {
  if (node.type !== 'element') return false;
  // Normalize combinators so `a > b` becomes `a > b` tokens
  const tokens = selector
    .trim()
    .replace(/\s*>\s*/g, ' > ')
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) return false;

  // Walk backwards from the subject (rightmost token)
  let tokenIdx = tokens.length - 1;
  if (!matchesSimpleSelector(node, tokens[tokenIdx])) return false;
  tokenIdx -= 1;

  let current: DomNode | undefined = node;

  while (tokenIdx >= 0) {
    const token = tokens[tokenIdx];
    if (token === '>') {
      tokenIdx -= 1;
      if (tokenIdx < 0) return false;
      const parentId: number | null | undefined = current?.parentId;
      const parent: DomNode | undefined =
        parentId !== null && parentId !== undefined ? nodeMap.get(parentId) : undefined;
      if (!parent || parent.type !== 'element') return false;
      if (!matchesSimpleSelector(parent, tokens[tokenIdx])) return false;
      current = parent;
      tokenIdx -= 1;
    } else {
      // Descendant combinator: walk ancestors until one matches
      let found: DomNode | undefined;
      let cursor = current?.parentId;
      while (cursor !== null && cursor !== undefined) {
        const anc = nodeMap.get(cursor);
        if (!anc) break;
        if (anc.type === 'element' && matchesSimpleSelector(anc, token)) {
          found = anc;
          break;
        }
        cursor = anc.parentId;
      }
      if (!found) return false;
      current = found;
      tokenIdx -= 1;
    }
  }

  return true;
}

export function querySelectorAll(root: DomNode, selectorList: string): DomNode[] {
  const selectors = selectorList
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const nodeMap = indexNodesById(root);
  const results: DomNode[] = [];
  const walk = (node: DomNode) => {
    if (node.type === 'element') {
      if (selectors.some((sel) => matchesSelector(node, sel, nodeMap))) {
        results.push(node);
      }
    }
    for (const child of node.children) walk(child);
  };
  walk(root);
  return results;
}

export function querySelector(root: DomNode, selectorList: string): DomNode | null {
  const all = querySelectorAll(root, selectorList);
  return all[0] ?? null;
}
