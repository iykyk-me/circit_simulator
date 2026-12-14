import JSZip from 'jszip';
import { PartDefinition, PartPin } from '../types/circuit';

/**
 * Parses a real Fritzing .fzpz archive (ZIP containing .fzp XML + breadboard SVG)
 * into a simulator PartDefinition with extracted connector coordinates.
 */
export async function parseFzpzFile(file: File): Promise<PartDefinition> {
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
    svgEntry = entries.find((e) => e.toLowerCase().endsWith('.svg') && e.toLowerCase().includes('breadboard'));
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

  breadboardSvgText = await zip.files[svgEntry].async('text');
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

  // Normalize visual display size to a reasonable breadboard scale (max 240px wide)
  const targetWidth = Math.min(240, Math.max(90, vbW));
  const scale = targetWidth / (vbW || 1);
  const targetHeight = Math.max(60, vbH * scale);

  // Extract connectors from .fzp and map to SVG element coordinates
  const connectorEls = Array.from(fzpDoc.querySelectorAll('connectors > connector'));
  const pins: PartPin[] = [];

  connectorEls.forEach((conn, idx) => {
    const id = conn.getAttribute('id') || `connector${idx}`;
    const name = conn.getAttribute('name') || `Pin ${idx + 1}`;
    const bbPinEl = conn.querySelector('views > breadboardView > p');
    const svgId = bbPinEl?.getAttribute('svgId') || `${id}pin`;

    let px = ((idx + 1) / (connectorEls.length + 1)) * targetWidth;
    let py = targetHeight - 8;

    if (svgRoot && svgId) {
      const targetEl = svgDoc.getElementById(svgId);
      if (targetEl) {
        const coords = extractSvgElementCenter(targetEl);
        if (coords) {
          px = (coords.x - vbX) * scale;
          py = (coords.y - vbY) * scale;
        }
      }
    }

    const lower = name.toLowerCase();
    let role: PartPin['role'] = 'generic';
    if (lower.includes('gnd') || lower.includes('ground') || lower === '-') role = 'gnd';
    else if (lower.includes('vcc') || lower.includes('5v') || lower.includes('3v3') || lower === '+') role = 'power';
    else if (lower.startsWith('a') && /^a\d+$/.test(lower)) role = 'analog';
    else if (lower.includes('sda')) role = 'i2c_sda';
    else if (lower.includes('scl')) role = 'i2c_scl';
    else if (lower.includes('sig') || lower.includes('in') || lower.includes('out') || lower.includes('data'))
      role = 'signal';

    pins.push({
      id,
      label: name,
      x: Math.round(px * 10) / 10,
      y: Math.round(py * 10) / 10,
      role,
    });
  });

  // Ensure SVG fills container cleanly
  if (svgRoot) {
    svgRoot.setAttribute('width', '100%');
    svgRoot.setAttribute('height', '100%');
    if (!svgRoot.getAttribute('viewBox')) {
      svgRoot.setAttribute('viewBox', `${vbX} ${vbY} ${vbW} ${vbH}`);
    }
    breadboardSvgText = new XMLSerializer().serializeToString(svgRoot);
  }

  const uniqueType = `fzpz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  return {
    type: uniqueType,
    name: title,
    englishName: title,
    category: 'fritzing',
    description,
    width: Math.round(targetWidth),
    height: Math.round(targetHeight),
    pins,
    customSvg: breadboardSvgText,
    isFritzingImported: true,
  };
}

function extractSvgElementCenter(el: Element): { x: number; y: number } | null {
  const tag = el.tagName.toLowerCase();
  if (tag === 'circle' || tag === 'ellipse') {
    const cx = parseFloat(el.getAttribute('cx') || 'NaN');
    const cy = parseFloat(el.getAttribute('cy') || 'NaN');
    if (!Number.isNaN(cx) && !Number.isNaN(cy)) return { x: cx, y: cy };
  }
  if (tag === 'rect') {
    const x = parseFloat(el.getAttribute('x') || '0');
    const y = parseFloat(el.getAttribute('y') || '0');
    const w = parseFloat(el.getAttribute('width') || '0');
    const h = parseFloat(el.getAttribute('height') || '0');
    if (!Number.isNaN(x) && !Number.isNaN(y)) return { x: x + w / 2, y: y + h / 2 };
  }
  if (tag === 'line') {
    const x1 = parseFloat(el.getAttribute('x1') || '0');
    const y1 = parseFloat(el.getAttribute('y1') || '0');
    const x2 = parseFloat(el.getAttribute('x2') || '0');
    const y2 = parseFloat(el.getAttribute('y2') || '0');
    return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  }
  if (tag === 'polygon' || tag === 'polyline') {
    const pts = (el.getAttribute('points') || '')
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (pts.length >= 2) {
      let sx = 0;
      let sy = 0;
      let count = 0;
      for (let i = 0; i + 1 < pts.length; i += 2) {
        sx += pts[i];
        sy += pts[i + 1];
        count++;
      }
      if (count > 0) return { x: sx / count, y: sy / count };
    }
  }
  return null;
}
