import type { DomNode } from './types';
import {
  appendChild,
  createDocumentNode,
  createElementNode,
  createTextNode,
  findElementsByTag,
  getAttribute,
  getTextContent,
} from './nova-dom';

const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const RAW_TEXT_ELEMENTS = new Set(['script', 'style', 'title', 'textarea']);

const IMPLICIT_P_CLOSERS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'div',
  'dl',
  'fieldset',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'table',
  'ul',
]);

type HtmlToken =
  | { type: 'doctype'; name: string }
  | { type: 'startTag'; name: string; attributes: Record<string, string>; selfClosing: boolean }
  | { type: 'endTag'; name: string }
  | { type: 'text'; data: string }
  | { type: 'comment'; data: string };

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00A0',
  copy: '\u00A9',
  reg: '\u00AE',
  trade: '\u2122',
  mdash: '\u2014',
  ndash: '\u2013',
  hellip: '\u2026',
  middot: '\u00B7',
  bull: '\u2022',
  rarr: '\u2192',
  larr: '\u2190',
  laquo: '\u00AB',
  raquo: '\u00BB',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201C',
  rdquo: '\u201D',
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (full, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const cp = Number.parseInt(body.slice(2), 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full;
    }
    if (body.startsWith('#')) {
      const cp = Number.parseInt(body.slice(1), 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : full;
    }
    return NAMED_ENTITIES[body] ?? full;
  });
}

/**
 * Custom HTML5 tokenizer producing a stream of typed tokens without delegating to browser DOMParser.
 */
export function tokenizeHtml(input: string): HtmlToken[] {
  const tokens: HtmlToken[] = [];
  const len = input.length;
  let i = 0;

  while (i < len) {
    if (input[i] === '<') {
      // Comment <!-- ... -->
      if (input.startsWith('<!--', i)) {
        const end = input.indexOf('-->', i + 4);
        if (end === -1) {
          tokens.push({ type: 'comment', data: input.slice(i + 4) });
          break;
        }
        tokens.push({ type: 'comment', data: input.slice(i + 4, end) });
        i = end + 3;
        continue;
      }

      // DOCTYPE <!DOCTYPE ...>
      if (input.slice(i, i + 9).toLowerCase() === '<!doctype') {
        const end = input.indexOf('>', i + 9);
        if (end === -1) break;
        tokens.push({ type: 'doctype', name: input.slice(i + 9, end).trim() });
        i = end + 1;
        continue;
      }

      // End tag </tag>
      if (input[i + 1] === '/') {
        const close = input.indexOf('>', i + 2);
        if (close === -1) break;
        const name = input.slice(i + 2, close).trim().toLowerCase().split(/\s+/)[0] ?? '';
        if (name) {
          tokens.push({ type: 'endTag', name });
        }
        i = close + 1;
        continue;
      }

      // Start tag <tag attr="val">
      if (i + 1 < len && /[a-zA-Z]/.test(input[i + 1])) {
        let j = i + 1;
        while (j < len && /[a-zA-Z0-9:-]/.test(input[j])) j++;
        const tagName = input.slice(i + 1, j).toLowerCase();
        const attributes: Record<string, string> = {};
        let selfClosing = false;

        while (j < len) {
          while (j < len && /\s/.test(input[j])) j++;
          if (j >= len) break;
          if (input[j] === '>') {
            j++;
            break;
          }
          if (input[j] === '/' && input[j + 1] === '>') {
            selfClosing = true;
            j += 2;
            break;
          }
          // Parse attribute name
          const attrStart = j;
          while (j < len && !/[\s=/>]/.test(input[j])) j++;
          const attrName = input.slice(attrStart, j).toLowerCase();
          while (j < len && /\s/.test(input[j])) j++;

          let attrValue = '';
          if (input[j] === '=') {
            j++;
            while (j < len && /\s/.test(input[j])) j++;
            if (input[j] === '"' || input[j] === "'") {
              const quote = input[j];
              j++;
              const valStart = j;
              while (j < len && input[j] !== quote) j++;
              attrValue = decodeHtmlEntities(input.slice(valStart, j));
              if (input[j] === quote) j++;
            } else {
              const valStart = j;
              while (j < len && !/[\s>]/.test(input[j])) j++;
              attrValue = decodeHtmlEntities(input.slice(valStart, j));
            }
          }
          if (attrName) {
            attributes[attrName] = attrValue;
          }
        }

        tokens.push({ type: 'startTag', name: tagName, attributes, selfClosing });
        i = j;

        // Raw text mode for <script>, <style>, <title>, <textarea>
        if (RAW_TEXT_ELEMENTS.has(tagName) && !selfClosing) {
          const endRegex = new RegExp(`</${tagName}\\s*>`, 'i');
          const rest = input.slice(i);
          const match = endRegex.exec(rest);
          if (match) {
            const rawData = rest.slice(0, match.index);
            if (rawData.length > 0) {
              tokens.push({
                type: 'text',
                data: tagName === 'title' ? decodeHtmlEntities(rawData) : rawData,
              });
            }
            tokens.push({ type: 'endTag', name: tagName });
            i += match.index + match[0].length;
          } else {
            tokens.push({ type: 'text', data: rest });
            i = len;
          }
        }
        continue;
      }
    }

    // Plain text node up to next '<'
    const nextTag = input.indexOf('<', i + 1);
    const slice = nextTag === -1 ? input.slice(i) : input.slice(i, nextTag);
    tokens.push({ type: 'text', data: decodeHtmlEntities(slice) });
    i = nextTag === -1 ? len : nextTag;
  }

  return tokens;
}

export interface ParsedHtmlResult {
  document: DomNode;
  title: string;
  inlineStyles: string[];
  externalStylesheets: string[];
  imageUrls: string[];
  parseErrors: string[];
}

/**
 * Custom HTML tree builder converting token streams into a Nova DOM Document
 * with malformed markup recovery and subresource discovery.
 */
export function parseHtml(html: string): ParsedHtmlResult {
  let nextId = 1;
  const doc = createDocumentNode(0);
  const stack: DomNode[] = [doc];
  const parseErrors: string[] = [];
  const tokens = tokenizeHtml(html);

  const currentParent = () => stack[stack.length - 1];

  for (const token of tokens) {
    if (token.type === 'doctype' || token.type === 'comment') {
      continue;
    }

    if (token.type === 'text') {
      const parent = currentParent();
      // Drop pure-whitespace text nodes at document root
      if (parent.type === 'document' && token.data.trim() === '') continue;
      const textNode = createTextNode(nextId++, token.data, parent.id);
      appendChild(parent, textNode);
      continue;
    }

    if (token.type === 'startTag') {
      const tag = token.name;

      // Implicit closing rules for malformed HTML recovery
      if (IMPLICIT_P_CLOSERS.has(tag)) {
        if (currentParent().tagName === 'p') {
          stack.pop();
        }
      }
      if (tag === 'li' && currentParent().tagName === 'li') {
        stack.pop();
      }
      if ((tag === 'dt' || tag === 'dd') && (currentParent().tagName === 'dt' || currentParent().tagName === 'dd')) {
        stack.pop();
      }

      const el = createElementNode(nextId++, tag, token.attributes, currentParent().id);
      appendChild(currentParent(), el);

      if (!token.selfClosing && !VOID_ELEMENTS.has(tag)) {
        stack.push(el);
      }
      continue;
    }

    if (token.type === 'endTag') {
      const tag = token.name;
      // Search open element stack for matching tag
      let matchIndex = -1;
      for (let k = stack.length - 1; k >= 1; k--) {
        if (stack[k].tagName === tag) {
          matchIndex = k;
          break;
        }
      }
      if (matchIndex !== -1) {
        if (matchIndex !== stack.length - 1) {
          parseErrors.push(`Implicitly closed unclosed elements before </${tag}>`);
        }
        stack.length = matchIndex;
      } else {
        parseErrors.push(`Stray closing tag </${tag}> ignored`);
      }
    }
  }

  // Extract document title
  const titleEl = findElementsByTag(doc, 'title')[0];
  const title = titleEl ? getTextContent(titleEl).trim() : '';

  // Extract inline <style> blocks
  const inlineStyles = findElementsByTag(doc, 'style').map((el) => getTextContent(el));

  // Extract <link rel="stylesheet" href="...">
  const externalStylesheets: string[] = [];
  for (const linkEl of findElementsByTag(doc, 'link')) {
    const rel = (getAttribute(linkEl, 'rel') ?? '').toLowerCase();
    const href = getAttribute(linkEl, 'href');
    if (rel.includes('stylesheet') && href) {
      externalStylesheets.push(href);
    }
  }

  // Extract <img src="...">
  const imageUrls: string[] = [];
  for (const imgEl of findElementsByTag(doc, 'img')) {
    const src = getAttribute(imgEl, 'src');
    if (src) imageUrls.push(src);
  }

  return {
    document: doc,
    title,
    inlineStyles,
    externalStylesheets,
    imageUrls,
    parseErrors,
  };
}
