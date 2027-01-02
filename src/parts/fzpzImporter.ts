import JSZip from 'jszip';
import { PartDefinition, PartPin } from '../types/circuit';
import {
  MAX_FZPZ_ENTRY_BYTES,
  MAX_FZPZ_FILE_BYTES,
  sanitizeSvgMarkup,
} from '../engine/security';

interface SvgBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
  endpoints?: [{ x: number; y: number }, { x: number; y: number }];
}

interface ViewBoxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Parses a real Fritzing .fzpz archive (ZIP containing .fzp XML + breadboard SVG)
 * into a simulator PartDefinition with tip-aligned connector coordinates.
 */
export async function parseFzpzFile(file: File): Promise<PartDefinition> {
  if (file.size > MAX_FZPZ_FILE_BYTES) {
    throw new Error('.fzpz 파일 크기는 5MB 이하여야 합니다.');
  }

  const zip = await JSZip.loadAsync(file);

  let fzpXmlText: string | null = null;
  let breadboardSvgText: string | null = null;
  let breadboardSvgPathHint: string | null = null;

  const entries = Object.keys(zip.files);
  const fzpEntry = entries.find((name) => name.toLowerCase().endsWith('.fzp'));
  if (!fzpEntry) {
    throw new Error('유효한 Fritzing .fzpz 파일이 아닙니다 (.fzp 메타데이터 없음).');
  }
  fzpXmlText = await zip.files[fzpEntry].async('text');
  if (fzpXmlText.length > MAX_FZPZ_ENTRY_BYTES) {
    throw new Error('.fzp 메타데이터 파일이 허용 크기(2MB)를 초과했습니다.');
  }

  const parser = new DOMParser();
  const fzpDoc = parser.parseFromString(fzpXmlText, 'application/xml');

  const titleEl = fzpDoc.querySelector('module > title');
  const descEl = fzpDoc.querySelector('module > description');
  const title = titleEl?.textContent?.trim() || file.name.replace(/\.fzpz$/i, '');
  const description =
    descEl?.textContent?.replace(/<[^>]+>/g, '').trim() || 'Fritzing에서 가져온 사용자 부품';

  // Find breadboard SVG image filename from fzp
  const bbLayers = fzpDoc.querySelector('views > breadboardView > layers');
  if (bbLayers) {
    breadboardSvgPathHint = bbLayers.getAttribute('image');
  }

  // Locate the breadboard SVG in the zip
  let svgEntry: string | undefined;
  if (breadboardSvgPathHint) {
    const basename = breadboardSvgPathHint.split('/').pop()?.toLowerCase();
    svgEntry = entries.find(
      (e) => e.toLowerCase().endsWith('.svg') && e.toLowerCase().includes('breadboard')
    );
    if (!svgEntry && basename) {
      svgEntry = entries.find((e) => e.toLowerCase().endsWith(basename));
    }
  }
  if (!svgEntry) {
    svgEntry =
      entries.find((e) => e.toLowerCase().includes('breadboard') && e.toLowerCase().endsWith('.svg')) ||
      entries.find((e) => e.toLowerCase().endsWith('.svg'));
  }

  if (!svgEntry) {
    throw new Error('Fritzing 파일 안에 브레드보드 SVG 그래픽이 없습니다.');
  }

  const rawBreadboardSvgText = await zip.files[svgEntry].async('text');
  if (rawBreadboardSvgText.length > MAX_FZPZ_ENTRY_BYTES) {
    throw new Error('브레드보드 SVG 파일이 허용 크기(2MB)를 초과했습니다.');
  }
  // Sanitize SVG BEFORE parsing and mounting into offscreen DOM to prevent XSS
  breadboardSvgText = sanitizeSvgMarkup(rawBreadboardSvgText);
  const svgDoc = parser.parseFromString(breadboardSvgText, 'image/svg+xml');
  const svgRoot = svgDoc.querySelector('svg');

  // Determine viewBox / width / height
  let vbX = 0;
  let vbY = 0;
  let vbW = 160;
  let vbH = 120;

  const viewBoxAttr = svgRoot?.getAttribute('viewBox');
  if (viewBoxAttr) {
    const parts = viewBoxAttr
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts.every((n) => !Number.isNaN(n))) {
      [vbX, vbY, vbW, vbH] = parts;
    }
  } else if (svgRoot) {
    const w = parseFloat(svgRoot.getAttribute('width') || '160');
    const h = parseFloat(svgRoot.getAttribute('height') || '120');
    if (!Number.isNaN(w) && w > 0) vbW = w;
    if (!Number.isNaN(h) && h > 0) vbH = h;
  }

  const vb: ViewBoxRect = { x: vbX, y: vbY, w: vbW || 1, h: vbH || 1 };

  // Preserve exact aspect ratio while normalizing visual display size
  const targetWidth = Math.round(Math.min(240, Math.max(48, vb.w)));
  const scale = targetWidth / vb.w;
  const targetHeight = Math.max(20, Math.round(vb.h * scale));
  const scaleX = targetWidth / vb.w;
  const scaleY = targetHeight / vb.h;

  // Mount an offscreen copy of the SVG so getBBox() + getCTM() resolves all <g transform> and <path>
  let offscreenHost: HTMLDivElement | null = null;
  let mountedSvg: SVGSVGElement | null = null;

  if (svgRoot && typeof document !== 'undefined' && document.body) {
    try {
      offscreenHost = document.createElement('div');
      offscreenHost.style.position = 'fixed';
      offscreenHost.style.left = '-99999px';
      offscreenHost.style.top = '-99999px';
      offscreenHost.style.visibility = 'hidden';
      offscreenHost.style.pointerEvents = 'none';
      offscreenHost.style.width = `${vb.w}px`;
      offscreenHost.style.height = `${vb.h}px`;

      const cloned = document.importNode(svgRoot, true) as unknown as SVGSVGElement;
      cloned.setAttribute('width', `${vb.w}`);
      cloned.setAttribute('height', `${vb.h}`);
      cloned.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
      offscreenHost.appendChild(cloned);
      document.body.appendChild(offscreenHost);
      mountedSvg = cloned;
    } catch {
      if (offscreenHost) offscreenHost.remove();
      offscreenHost = null;
      mountedSvg = null;
    }
  }

  const pins: PartPin[] = [];
  const connectorEls = Array.from(fzpDoc.querySelectorAll('connectors > connector'));

  try {
    connectorEls.forEach((conn, idx) => {
      const id = conn.getAttribute('id') || `connector${idx}`;
      const name = conn.getAttribute('name') || `Pin ${idx + 1}`;
      const bbPinEl = conn.querySelector('views > breadboardView > p');
      const svgId = bbPinEl?.getAttribute('svgId') || `${id}pin`;
      const terminalId = bbPinEl?.getAttribute('terminalId') || `${id}terminal`;
      const legId = bbPinEl?.getAttribute('legId') || `${id}leg`;

      let px = ((idx + 1) / (connectorEls.length + 1)) * targetWidth;
      let py = targetHeight;

      const tip = resolveConnectorTip(
        mountedSvg,
        svgDoc,
        vb,
        { svgId, terminalId, legId }
      );
      if (tip) {
        px = (tip.x - vb.x) * scaleX;
        py = (tip.y - vb.y) * scaleY;
      }

      const lower = name.toLowerCase();
      let role: PartPin['role'] = 'generic';
      if (lower.includes('gnd') || lower.includes('ground') || lower === '-') role = 'gnd';
      else if (
        lower.includes('vcc') ||
        lower.includes('5v') ||
        lower.includes('3v3') ||
        lower === '+'
      )
        role = 'power';
      else if (lower.startsWith('a') && /^a\d+$/.test(lower)) role = 'analog';
      else if (lower.includes('sda')) role = 'i2c_sda';
      else if (lower.includes('scl')) role = 'i2c_scl';
      else if (
        lower.includes('sig') ||
        lower.includes('in') ||
        lower.includes('out') ||
        lower.includes('data')
      )
        role = 'signal';

      pins.push({
        id,
        label: name,
        x: Math.round(px * 10) / 10,
        y: Math.round(py * 10) / 10,
        role,
      });
    });
  } finally {
    if (offscreenHost) {
      offscreenHost.remove();
    }
  }

  // Ensure SVG fills container cleanly
  if (svgRoot) {
    svgRoot.setAttribute('width', '100%');
    svgRoot.setAttribute('height', '100%');
    if (!svgRoot.getAttribute('viewBox')) {
      svgRoot.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    }
    breadboardSvgText = sanitizeSvgMarkup(new XMLSerializer().serializeToString(svgRoot));
  }

  const uniqueType = `fzpz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    type: uniqueType,
    name: title,
    englishName: title,
    category: 'fritzing',
    description,
    width: targetWidth,
    height: targetHeight,
    pins,
    customSvg: breadboardSvgText,
    isFritzingImported: true,
  };
}

/**
 * Resolves the outer physical tip coordinate (in SVG viewBox units) for a Fritzing connector.
 * Priority:
 *  1. `legId` (e.g. LED/resistor legs) clamped to the visible viewBox edge
 *  2. `terminalId` (Fritzing's explicit outer terminal marker)
 *  3. `svgId` outer tip (for elongated pins) or center (for square/round pads & screw terminals)
 */
function resolveConnectorTip(
  mountedSvg: SVGSVGElement | null,
  svgDoc: Document,
  vb: ViewBoxRect,
  ids: { svgId: string; terminalId: string; legId: string }
): { x: number; y: number } | null {
  const findBounds = (elId: string): SvgBounds | null => {
    if (!elId) return null;
    if (mountedSvg) {
      const liveEl = mountedSvg.getElementById(elId);
      if (liveEl) {
        const b = getRenderedSvgBounds(liveEl, mountedSvg);
        if (b) return b;
      }
    }
    const parsedEl = svgDoc.getElementById(elId);
    if (parsedEl) {
      return extractSvgElementBoundsFromAttrs(parsedEl);
    }
    return null;
  };

  const vbCenterX = vb.x + vb.w / 2;
  const vbCenterY = vb.y + vb.h / 2;

  // 1. Check leg element first (for legged components like LEDs, resistors, capacitors)
  const legBounds = findBounds(ids.legId);
  if (legBounds) {
    const legTip = pickOuterLegTip(legBounds, vb, vbCenterX, vbCenterY);
    if (legTip) return legTip;
  }

  // 2. Check explicit terminal element
  const termBounds = findBounds(ids.terminalId);
  if (termBounds) {
    return clampPointToViewBox(termBounds.cx, termBounds.cy, vb);
  }

  // 3. Fall back to main pin element (`svgId`), snapping elongated pins to their outer tip
  const pinBounds = findBounds(ids.svgId);
  if (pinBounds) {
    return pickPinTipFromBounds(pinBounds, vb, vbCenterX, vbCenterY);
  }

  return null;
}

function getRenderedSvgBounds(el: Element, svgRoot: SVGSVGElement): SvgBounds | null {
  if (!(el instanceof SVGGraphicsElement)) return null;
  try {
    const rootCtm = svgRoot.getCTM();
    const elCtm = el.getCTM();
    const toRoot = rootCtm && elCtm ? rootCtm.inverse().multiply(elCtm) : null;

    const transformPt = (x: number, y: number) => {
      if (!toRoot) return { x, y };
      const pt = new DOMPoint(x, y).matrixTransform(toRoot);
      return { x: pt.x, y: pt.y };
    };

    // Preserve exact line endpoints for <line> legs
    if (el.tagName.toLowerCase() === 'line') {
      const x1 = parseFloat(el.getAttribute('x1') || 'NaN');
      const y1 = parseFloat(el.getAttribute('y1') || 'NaN');
      const x2 = parseFloat(el.getAttribute('x2') || 'NaN');
      const y2 = parseFloat(el.getAttribute('y2') || 'NaN');
      if (!Number.isNaN(x1) && !Number.isNaN(y1) && !Number.isNaN(x2) && !Number.isNaN(y2)) {
        const p1 = transformPt(x1, y1);
        const p2 = transformPt(x2, y2);
        const minX = Math.min(p1.x, p2.x);
        const maxX = Math.max(p1.x, p2.x);
        const minY = Math.min(p1.y, p2.y);
        const maxY = Math.max(p1.y, p2.y);
        return {
          minX,
          minY,
          maxX,
          maxY,
          cx: (minX + maxX) / 2,
          cy: (minY + maxY) / 2,
          width: maxX - minX,
          height: maxY - minY,
          endpoints: [p1, p2],
        };
      }
    }

    const bbox = el.getBBox();
    if (
      Number.isNaN(bbox.x) ||
      Number.isNaN(bbox.y) ||
      (bbox.width === 0 && bbox.height === 0 && el.tagName.toLowerCase() !== 'circle')
    ) {
      return extractSvgElementBoundsFromAttrs(el);
    }

    const corners = [
      transformPt(bbox.x, bbox.y),
      transformPt(bbox.x + bbox.width, bbox.y),
      transformPt(bbox.x, bbox.y + bbox.height),
      transformPt(bbox.x + bbox.width, bbox.y + bbox.height),
    ];
    const minX = Math.min(...corners.map((c) => c.x));
    const maxX = Math.max(...corners.map((c) => c.x));
    const minY = Math.min(...corners.map((c) => c.y));
    const maxY = Math.max(...corners.map((c) => c.y));

    return {
      minX,
      minY,
      maxX,
      maxY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      width: maxX - minX,
      height: maxY - minY,
    };
  } catch {
    return extractSvgElementBoundsFromAttrs(el);
  }
}

function pickOuterLegTip(
  bounds: SvgBounds,
  vb: ViewBoxRect,
  vbCenterX: number,
  vbCenterY: number
): { x: number; y: number } | null {
  if (bounds.endpoints) {
    const [p1, p2] = bounds.endpoints;
    // Choose the endpoint further from the part center, then clamp along the line to the visible viewBox
    const d1 = Math.hypot(p1.x - vbCenterX, p1.y - vbCenterY);
    const d2 = Math.hypot(p2.x - vbCenterX, p2.y - vbCenterY);
    const inner = d1 <= d2 ? p1 : p2;
    const outer = d1 <= d2 ? p2 : p1;
    return clampSegmentEndToViewBox(inner, outer, vb);
  }
  return pickPinTipFromBounds(bounds, vb, vbCenterX, vbCenterY);
}

function pickPinTipFromBounds(
  bounds: SvgBounds,
  vb: ViewBoxRect,
  vbCenterX: number,
  vbCenterY: number
): { x: number; y: number } {
  // Clamp bounding box to visible viewBox so off-canvas legs snap cleanly to the visible edge
  const minX = Math.max(vb.x, Math.min(vb.x + vb.w, bounds.minX));
  const maxX = Math.max(vb.x, Math.min(vb.x + vb.w, bounds.maxX));
  const minY = Math.max(vb.y, Math.min(vb.y + vb.h, bounds.minY));
  const maxY = Math.max(vb.y, Math.min(vb.y + vb.h, bounds.maxY));
  const w = maxX - minX;
  const h = maxY - minY;
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  // Elongated vertical pin -> snap to outer top/bottom tip
  if (h > w * 1.35 && h > 1.5) {
    const tipY = Math.abs(maxY - vbCenterY) >= Math.abs(minY - vbCenterY) ? maxY : minY;
    return clampPointToViewBox(cx, tipY, vb);
  }

  // Elongated horizontal pin -> snap to outer left/right tip
  if (w > h * 1.35 && w > 1.5) {
    const tipX = Math.abs(maxX - vbCenterX) >= Math.abs(minX - vbCenterX) ? maxX : minX;
    return clampPointToViewBox(tipX, cy, vb);
  }

  // Round/square pad or screw terminal -> keep center
  return clampPointToViewBox(cx, cy, vb);
}

function clampPointToViewBox(x: number, y: number, vb: ViewBoxRect): { x: number; y: number } {
  return {
    x: Math.max(vb.x, Math.min(vb.x + vb.w, x)),
    y: Math.max(vb.y, Math.min(vb.y + vb.h, y)),
  };
}

/**
 * Given a leg segment (inner -> outer), returns the outermost point on the segment
 * that still lies within the SVG viewBox.
 */
function clampSegmentEndToViewBox(
  inner: { x: number; y: number },
  outer: { x: number; y: number },
  vb: ViewBoxRect
): { x: number; y: number } {
  const inside = (p: { x: number; y: number }) =>
    p.x >= vb.x && p.x <= vb.x + vb.w && p.y >= vb.y && p.y <= vb.y + vb.h;

  if (inside(outer)) return outer;

  // Liang-Barsky clip of segment inner -> outer against viewBox
  const dx = outer.x - inner.x;
  const dy = outer.y - inner.y;
  let t0 = 0;
  let t1 = 1;
  const checks: Array<[number, number]> = [
    [-dx, inner.x - vb.x],
    [dx, vb.x + vb.w - inner.x],
    [-dy, inner.y - vb.y],
    [dy, vb.y + vb.h - inner.y],
  ];

  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return clampPointToViewBox(outer.x, outer.y, vb);
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return clampPointToViewBox(outer.x, outer.y, vb);
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return clampPointToViewBox(outer.x, outer.y, vb);
        if (r < t1) t1 = r;
      }
    }
  }

  return clampPointToViewBox(inner.x + t1 * dx, inner.y + t1 * dy, vb);
}

function extractSvgElementBoundsFromAttrs(el: Element): SvgBounds | null {
  const tag = el.tagName.toLowerCase();
  if (tag === 'circle' || tag === 'ellipse') {
    const cx = parseFloat(el.getAttribute('cx') || 'NaN');
    const cy = parseFloat(el.getAttribute('cy') || 'NaN');
    const rx = parseFloat(el.getAttribute('rx') || el.getAttribute('r') || '0');
    const ry = parseFloat(el.getAttribute('ry') || el.getAttribute('r') || '0');
    if (!Number.isNaN(cx) && !Number.isNaN(cy)) {
      return {
        minX: cx - rx,
        minY: cy - ry,
        maxX: cx + rx,
        maxY: cy + ry,
        cx,
        cy,
        width: rx * 2,
        height: ry * 2,
      };
    }
  }
  if (tag === 'rect') {
    const x = parseFloat(el.getAttribute('x') || '0');
    const y = parseFloat(el.getAttribute('y') || '0');
    const w = parseFloat(el.getAttribute('width') || '0');
    const h = parseFloat(el.getAttribute('height') || '0');
    if (!Number.isNaN(x) && !Number.isNaN(y)) {
      return {
        minX: x,
        minY: y,
        maxX: x + w,
        maxY: y + h,
        cx: x + w / 2,
        cy: y + h / 2,
        width: w,
        height: h,
      };
    }
  }
  if (tag === 'line') {
    const x1 = parseFloat(el.getAttribute('x1') || '0');
    const y1 = parseFloat(el.getAttribute('y1') || '0');
    const x2 = parseFloat(el.getAttribute('x2') || '0');
    const y2 = parseFloat(el.getAttribute('y2') || '0');
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    return {
      minX,
      minY,
      maxX,
      maxY,
      cx: (minX + maxX) / 2,
      cy: (minY + maxY) / 2,
      width: maxX - minX,
      height: maxY - minY,
      endpoints: [
        { x: x1, y: y1 },
        { x: x2, y: y2 },
      ],
    };
  }
  if (tag === 'polygon' || tag === 'polyline') {
    const pts = (el.getAttribute('points') || '')
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (pts.length >= 2) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (let i = 0; i + 1 < pts.length; i += 2) {
        minX = Math.min(minX, pts[i]);
        maxX = Math.max(maxX, pts[i]);
        minY = Math.min(minY, pts[i + 1]);
        maxY = Math.max(maxY, pts[i + 1]);
      }
      if (minX !== Infinity) {
        return {
          minX,
          minY,
          maxX,
          maxY,
          cx: (minX + maxX) / 2,
          cy: (minY + maxY) / 2,
          width: maxX - minX,
          height: maxY - minY,
        };
      }
    }
  }
  return null;
}
