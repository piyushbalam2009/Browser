export type RoutingMode = 'standard' | 'vpn' | 'tor';
export type PrivacyProfile = 'standard' | 'strict' | 'tor';

export interface TlsMetadata {
  encrypted: boolean;
  protocol: string | null;
  cipher: string | null;
  subjectCN: string | null;
  issuerO: string | null;
  validTo: string | null;
  authorized: boolean;
}

export interface NetworkResourceLog {
  id: string;
  url: string;
  kind: 'document' | 'stylesheet' | 'image';
  status: number;
  outcome: 'loaded' | 'blocked_tracker' | 'blocked_policy' | 'failed' | 'local';
  reason?: string;
  bytes: number;
  durationMs: number;
  tls?: TlsMetadata;
}

export interface DomNode {
  id: number;
  type: 'document' | 'element' | 'text' | 'comment';
  tagName?: string; // lowercase for elements
  attributes?: Record<string, string>;
  text?: string;
  parentId: number | null;
  children: DomNode[];
}

export interface CssDeclaration {
  property: string;
  value: string;
  important: boolean;
}

export interface CssRule {
  selectors: string[];
  declarations: CssDeclaration[];
  origin: 'ua' | 'author';
  order: number;
}

export interface CssStylesheet {
  source: string;
  origin: 'ua' | 'author';
  rules: CssRule[];
}

export interface BoxEdges {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ComputedStyle {
  display: 'block' | 'inline' | 'inline-block' | 'flex' | 'list-item' | 'none';
  color: string;
  backgroundColor: string;
  fontSize: number;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  fontFamily: string;
  lineHeight: number;
  textAlign: 'left' | 'center' | 'right';
  textDecoration: 'none' | 'underline';
  width: number | 'auto';
  maxWidth: number | 'none';
  height: number | 'auto';
  margin: BoxEdges;
  marginAutoHorizontal: boolean;
  padding: BoxEdges;
  borderWidth: BoxEdges;
  borderColor: string;
  borderRadius: number;
  flexDirection: 'row' | 'column';
  gap: number;
  listStyleType: 'none' | 'disc' | 'decimal';
  whiteSpace: 'normal' | 'pre';
  opacity: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TextLineBox {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  baselineY: number;
  color: string;
  fontSize: number;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  fontFamily: string;
  underline: boolean;
  href?: string;
  domNodeId: number;
}

export interface LayoutBox {
  id: number;
  domNodeId: number;
  tagName: string;
  style: ComputedStyle;
  contentRect: Rect;
  paddingRect: Rect;
  borderRect: Rect;
  marginRect: Rect;
  textLines: TextLineBox[];
  href?: string;
  imageSrc?: string;
  imageAlt?: string;
  children: LayoutBox[];
}

export interface HitRegion {
  rect: Rect;
  href: string;
  domNodeId: number;
  label: string;
}

export interface FindMatch {
  rect: Rect;
  text: string;
  index: number;
}

export type DisplayCommand =
  | {
      kind: 'FillRect';
      rect: Rect;
      color: string;
      radius?: number;
      opacity?: number;
    }
  | {
      kind: 'StrokeRect';
      rect: Rect;
      color: string;
      lineWidth: number;
      radius?: number;
    }
  | {
      kind: 'DrawText';
      text: string;
      x: number;
      y: number;
      color: string;
      font: string;
      fontSize: number;
    }
  | {
      kind: 'DrawLine';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      lineWidth: number;
    }
  | {
      kind: 'DrawImage';
      rect: Rect;
      src: string;
      alt: string;
    };

export interface PipelineMetrics {
  networkMs: number;
  htmlParseMs: number;
  styleComputeMs: number;
  layoutMs: number;
  paintMs: number;
  domNodeCount: number;
  cssRuleCount: number;
  layoutBoxCount: number;
  displayCommandCount: number;
}

export interface RenderedDocument {
  url: string;
  title: string;
  origin: string;
  isLocal: boolean;
  statusCode: number;
  contentType: string;
  tls: TlsMetadata;
  document: DomNode;
  stylesheets: CssStylesheet[];
  stylesByNode: Map<number, ComputedStyle>;
  layoutRoot: LayoutBox;
  displayList: DisplayCommand[];
  hitRegions: HitRegion[];
  contentHeight: number;
  resources: NetworkResourceLog[];
  images: Map<string, string>; // resolved URL -> data URI or SVG data URI
  metrics: PipelineMetrics;
  rawHtmlBytes: number;
}

export interface NavigationError {
  code: string;
  title: string;
  message: string;
  url: string;
  failClosed?: boolean;
}

export interface BrowserBookmark {
  id: string;
  title: string;
  url: string;
  folder: string;
  createdAt: string;
}
