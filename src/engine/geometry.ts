import { PartDefinition, PlacedPart } from '../types/circuit';
import { getPartDefinition } from '../parts/catalog';

/** Computes exact canvas coordinates of a pin after per-part center rotation & scale */
export function getTransformedPinPos(
  part: PlacedPart,
  def: PartDefinition,
  pinX: number,
  pinY: number
): { x: number; y: number } {
  const scale = part.scale ?? 1;
  const flipSign = part.flipX ? -1 : 1;
  const rotation = part.rotation ?? 0;
  const cx = part.x + def.width / 2;
  const cy = part.y + def.height / 2;
  const dx = (pinX - def.width / 2) * scale * flipSign;
  const dy = (pinY - def.height / 2) * scale;
  const rad = (rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
}

export interface BreadboardPlugLink {
  partId: string;
  pinId: string;
  breadboardId: string;
  holePinId: string;
  x: number;
  y: number;
}

/** Part types that should never auto-plug or magnetically snap onto breadboard holes */
export const NON_PLUGGABLE_PART_TYPES = new Set([
  'breadboard-half',
  'arduino-uno',
  'battery-9v',
  'water-pump',
  'relay-1ch',
  'i2c-lcd',
]);

/**
 * Finds all component pins that are physically seated over a breadboard hole
 * (within `thresholdPx`, default 4.6px — safely smaller than the 10.05px hole pitch).
 */
export function findBreadboardPlugLinks(
  parts: PlacedPart[],
  customParts: PartDefinition[] = [],
  thresholdPx = 4.6
): BreadboardPlugLink[] {
  const breadboards = parts.filter((p) => p.type === 'breadboard-half');
  if (breadboards.length === 0) return [];

  // Precompute all breadboard hole positions
  const holes: Array<{ bbId: string; pinId: string; x: number; y: number }> = [];
  for (const bb of breadboards) {
    const def = getPartDefinition(bb.type, customParts);
    if (!def) continue;
    for (const pin of def.pins) {
      const pos = getTransformedPinPos(bb, def, pin.x, pin.y);
      holes.push({ bbId: bb.id, pinId: pin.id, x: pos.x, y: pos.y });
    }
  }

  const links: BreadboardPlugLink[] = [];
  for (const part of parts) {
    if (NON_PLUGGABLE_PART_TYPES.has(part.type)) continue;
    const def = getPartDefinition(part.type, customParts);
    if (!def) continue;

    for (const pin of def.pins) {
      const pos = getTransformedPinPos(part, def, pin.x, pin.y);
      let bestDist = thresholdPx;
      let bestHole: (typeof holes)[number] | null = null;

      for (const h of holes) {
        const d = Math.hypot(pos.x - h.x, pos.y - h.y);
        if (d <= bestDist) {
          bestDist = d;
          bestHole = h;
        }
      }

      if (bestHole) {
        links.push({
          partId: part.id,
          pinId: pin.id,
          breadboardId: bestHole.bbId,
          holePinId: bestHole.pinId,
          x: bestHole.x,
          y: bestHole.y,
        });
      }
    }
  }

  return links;
}

/**
 * Computes a magnetic snap delta (dx, dy) to align a dragged part's pin
 * cleanly onto the nearest breadboard hole when dropped over the breadboard.
 */
export function computeBreadboardSnapDelta(
  part: PlacedPart,
  allParts: PlacedPart[],
  customParts: PartDefinition[] = [],
  snapRadiusPx = 14
): { dx: number; dy: number } | null {
  if (NON_PLUGGABLE_PART_TYPES.has(part.type)) return null;
  const def = getPartDefinition(part.type, customParts);
  if (!def || def.pins.length === 0) return null;

  const breadboards = allParts.filter((p) => p.type === 'breadboard-half');
  if (breadboards.length === 0) return null;

  const holes: Array<{ x: number; y: number }> = [];
  for (const bb of breadboards) {
    const bbDef = getPartDefinition(bb.type, customParts);
    if (!bbDef) continue;
    for (const hPin of bbDef.pins) {
      holes.push(getTransformedPinPos(bb, bbDef, hPin.x, hPin.y));
    }
  }

  let bestDist = snapRadiusPx;
  let bestDelta: { dx: number; dy: number } | null = null;

  for (const pin of def.pins) {
    const pos = getTransformedPinPos(part, def, pin.x, pin.y);
    for (const h of holes) {
      const d = Math.hypot(pos.x - h.x, pos.y - h.y);
      if (d < bestDist) {
        bestDist = d;
        bestDelta = { dx: h.x - pos.x, dy: h.y - pos.y };
      }
    }
  }

  return bestDelta;
}
