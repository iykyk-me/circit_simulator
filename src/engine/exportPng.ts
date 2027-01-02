import { PartDefinition, PlacedPart, Wire } from '../types/circuit';
import { getPartDefinition, LED_PART_TYPES } from '../parts/catalog';
import { getResistor4BandColors } from '../parts/FritzingPartSvg';
import { getTransformedPinPos } from './geometry';
import { sanitizeSvgMarkup } from './security';

const PART_SVG_URLS: Record<string, string> = {
  'arduino-uno': '/fritzing/arduino-uno.svg',
  'breadboard-half': '/fritzing/breadboard-400.svg',
  'soil-moisture': '/fritzing/fc28-module.svg',
  'l9110s-driver': '/fritzing/l9110s-driver.svg',
  'water-pump': '/fritzing/water-pump.svg',
  buzzer: '/fritzing/buzzer.svg',
  'battery-9v': '/fritzing/battery-9v.svg',
  'resistor-220': '/fritzing/resistor-220.svg',
  'led-red': '/fritzing/led-5mm.svg',
  'led-yellow': '/fritzing/led-5mm.svg',
  'led-green': '/fritzing/led-5mm.svg',
  'led-blue': '/fritzing/led-5mm.svg',
  'led-white': '/fritzing/led-5mm.svg',
};

const LED_CANVAS_FILTER: Record<string, string> = {
  'led-red': 'none',
  'led-yellow': 'hue-rotate(50deg) saturate(1.4) brightness(1.2)',
  'led-green': 'hue-rotate(115deg) saturate(1.3)',
  'led-blue': 'hue-rotate(215deg) saturate(1.4)',
  'led-white': 'saturate(0) brightness(1.45)',
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function getLayerOrder(type: string): number {
  if (type === 'breadboard-half') return 1;
  if (type === 'arduino-uno') return 5;
  if (type === 'resistor-220' || type === 'buzzer' || LED_PART_TYPES.includes(type)) return 15;
  return 10;
}

/**
 * Renders the current circuit (parts + rotations/flips/scales + jumper wires)
 * onto an offscreen 2x Retina HTML5 Canvas and triggers a PNG download.
 */
export async function exportCircuitToPng(
  parts: PlacedPart[],
  wires: Wire[],
  customParts: PartDefinition[],
  filename = 'arduino-smartfarm-circuit.png'
): Promise<void> {
  if (parts.length === 0) return;

  // 1. Compute tight bounding box across all parts and wire midpoints
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const pinMap = new Map<string, { x: number; y: number }>();

  for (const part of parts) {
    const def = getPartDefinition(part.type, customParts);
    if (!def) continue;
    const scale = part.scale ?? 1;
    const halfW = (Math.max(def.width, def.height) * scale) / 2;
    const cx = part.x + def.width / 2;
    const cy = part.y + def.height / 2;

    minX = Math.min(minX, cx - halfW);
    minY = Math.min(minY, cy - halfW - (part.type === 'soil-moisture' ? 35 : 0));
    maxX = Math.max(maxX, cx + halfW + (part.type === 'soil-moisture' ? 95 : 0));
    maxY = Math.max(maxY, cy + halfW + (part.type === 'soil-moisture' ? 40 : 0));

    for (const pin of def.pins) {
      const pos = getTransformedPinPos(part, def, pin.x, pin.y);
      pinMap.set(`${part.id}::${pin.id}`, pos);
      minX = Math.min(minX, pos.x);
      minY = Math.min(minY, pos.y);
      maxX = Math.max(maxX, pos.x);
      maxY = Math.max(maxY, pos.y);
    }
  }

  for (const w of wires) {
    if (w.midX !== undefined) {
      minX = Math.min(minX, w.midX);
      maxX = Math.max(maxX, w.midX);
    }
    if (w.midY !== undefined) {
      minY = Math.min(minY, w.midY);
      maxY = Math.max(maxY, w.midY);
    }
  }

  const padding = 44;
  minX = Math.floor(minX - padding);
  minY = Math.floor(minY - padding);
  maxX = Math.ceil(maxX + padding);
  maxY = Math.ceil(maxY + padding);

  const logicalW = Math.max(320, maxX - minX);
  const logicalH = Math.max(240, maxY - minY);
  const dpr = 2;

  const canvas = document.createElement('canvas');
  canvas.width = logicalW * dpr;
  canvas.height = logicalH * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.scale(dpr, dpr);

  // 2. Fritzing-style light dot-grid background
  ctx.fillStyle = '#F4F5F7';
  ctx.fillRect(0, 0, logicalW, logicalH);
  ctx.fillStyle = '#CBD5E1';
  for (let gx = 16; gx < logicalW; gx += 16) {
    for (let gy = 16; gy < logicalH; gy += 16) {
      ctx.beginPath();
      ctx.arc(gx, gy, 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.save();
  ctx.translate(-minX, -minY);

  // 3. Draw all placed parts in proper z-index order
  const sortedParts = [...parts].sort((a, b) => getLayerOrder(a.type) - getLayerOrder(b.type));

  // Preload FC-28 probe image if soil-moisture is present
  let fc28ProbeImg: HTMLImageElement | null = null;
  if (sortedParts.some((p) => p.type === 'soil-moisture')) {
    try {
      fc28ProbeImg = await loadImage('/fritzing/fc28-probe.svg');
    } catch {
      fc28ProbeImg = null;
    }
  }

  for (const part of sortedParts) {
    const def = getPartDefinition(part.type, customParts);
    if (!def) continue;

    let img: HTMLImageElement | null = null;
    try {
      if (def.customSvg) {
        const cleanSvg = sanitizeSvgMarkup(def.customSvg);
        const blobUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleanSvg)}`;
        img = await loadImage(blobUrl);
      } else if (PART_SVG_URLS[def.type]) {
        img = await loadImage(PART_SVG_URLS[def.type]);
      }
    } catch {
      img = null;
    }

    const scale = part.scale ?? 1;
    const rotation = part.rotation ?? 0;
    const flipX = Boolean(part.flipX);
    const cx = part.x + def.width / 2;
    const cy = part.y + def.height / 2;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipX ? -scale : scale, scale);
    ctx.translate(-def.width / 2, -def.height / 2);

    // If FC-28 Soil Moisture Sensor, draw the 2-wire cable + YL-69 fork probe alongside
    if (part.type === 'soil-moisture') {
      // Black & white 2-wire lead
      ctx.save();
      ctx.translate(10, -32);
      ctx.lineCap = 'round';
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = '#1E293B';
      ctx.beginPath();
      ctx.moveTo(12, 38);
      ctx.bezierCurveTo(12, 4, 88, 2, 92, 38);
      ctx.stroke();

      ctx.strokeStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(22, 38);
      ctx.bezierCurveTo(22, 10, 100, 8, 102, 38);
      ctx.stroke();
      ctx.restore();

      if (fc28ProbeImg) {
        ctx.drawImage(fc28ProbeImg, 74, 2, 58, 158);
      }
    }

    if (part.type === 'resistor-220') {
      // Draw dynamic 4-band color code resistor matching FritzingPartSvg
      const ohms = part.resistanceOhms ?? 220;
      const [b1, b2, b3, b4] = getResistor4BandColors(ohms);
      const sx = def.width / 100;
      const sy = def.height / 30;
      ctx.save();
      ctx.scale(sx, sy);

      // Metal Leads
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 15);
      ctx.lineTo(22, 15);
      ctx.moveTo(78, 15);
      ctx.lineTo(100, 15);
      ctx.stroke();

      // Ceramic Body (rounded rect x=20, y=5, w=60, h=20, r=6)
      ctx.fillStyle = '#E6C79C';
      ctx.strokeStyle = '#B08D57';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(26, 5);
      ctx.lineTo(74, 5);
      ctx.quadraticCurveTo(80, 5, 80, 11);
      ctx.lineTo(80, 19);
      ctx.quadraticCurveTo(80, 25, 74, 25);
      ctx.lineTo(26, 25);
      ctx.quadraticCurveTo(20, 25, 20, 19);
      ctx.lineTo(20, 11);
      ctx.quadraticCurveTo(20, 5, 26, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Top Gloss Highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(23, 7, 54, 4);

      // 4-Band Color Code
      ctx.fillStyle = b1;
      ctx.fillRect(29, 5.5, 5.5, 19);
      ctx.fillStyle = b2;
      ctx.fillRect(39.5, 5.5, 5.5, 19);
      ctx.fillStyle = b3;
      ctx.fillRect(50, 5.5, 5.5, 19);
      ctx.fillStyle = b4;
      ctx.fillRect(65, 5.5, 5, 19);

      ctx.restore();
    } else if (img) {
      if (LED_CANVAS_FILTER[def.type]) {
        ctx.filter = LED_CANVAS_FILTER[def.type];
      }
      ctx.drawImage(img, 0, 0, def.width, def.height);
      ctx.filter = 'none';
    } else {
      // Fallback box for non-SVG parts (e.g. LCD/Relay)
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, 0, def.width, def.height);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(part.label, def.width / 2, def.height / 2);
    }

    ctx.restore();
  }

  // 4. Draw all jumper wires on top
  ctx.lineCap = 'round';
  for (const wire of wires) {
    const p1 = pinMap.get(`${wire.fromPartId}::${wire.fromPinId}`);
    const p2 = pinMap.get(`${wire.toPartId}::${wire.toPinId}`);
    if (!p1 || !p2) continue;

    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const defaultSag = Math.min(55, Math.max(16, dist * 0.16));
    const hx = wire.midX !== undefined ? wire.midX : (p1.x + p2.x) / 2;
    const hy = wire.midY !== undefined ? wire.midY : (p1.y + p2.y) / 2 - defaultSag;
    const cx = 2 * hx - 0.5 * (p1.x + p2.x);
    const cy = 2 * hy - 0.5 * (p1.y + p2.y);

    // Subtle wire shadow
    ctx.save();
    ctx.translate(0, 2);
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
    ctx.stroke();
    ctx.restore();

    // Wire stroke
    ctx.strokeStyle = wire.color;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.quadraticCurveTo(cx, cy, p2.x, p2.y);
    ctx.stroke();

    // End plugs
    for (const pt of [p1, p2]) {
      ctx.fillStyle = wire.color;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();

  // 5. Trigger PNG file download
  const dataUrl = canvas.toDataURL('image/png');
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  a.click();
}
