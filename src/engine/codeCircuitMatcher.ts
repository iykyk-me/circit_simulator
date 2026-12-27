import { PartDefinition, PlacedPart, Wire } from '../types/circuit';
import { getPartDefinition, LED_PART_TYPES } from '../parts/catalog';
import {
  buildNetlist,
  buildResistorBridgedNetlist,
  computeSeriesResistanceOhms,
  detectShortCircuits,
  pinKey,
} from './netlist';
import { normalizeArduinoPin } from './arduinoRuntime';

export interface CodePinDiagnostic {
  id: string;
  pin: string;
  varName?: string;
  usage: 'OUTPUT' | 'ANALOG_IN' | 'DIGITAL_IN';
  connectedTo: string | null;
  connectedPartLabel: string | null;
  connectedPinLabel: string | null;
  status: 'ok' | 'missing' | 'warning';
  message: string;
  detail: string;
}

export interface CodeCircuitMatchResult {
  hasArduino: boolean;
  hasShortCircuit: boolean;
  diagnostics: CodePinDiagnostic[];
  allMatched: boolean;
}

type ConnectedPinMatch =
  | {
      kind: 'signal';
      part: PlacedPart;
      pinId: string;
      pinLabel: string;
    }
  | {
      kind: 'power-rail';
      railLabel: string;
    }
  | {
      kind: 'led-cathode';
      part: PlacedPart;
      pinId: string;
      pinLabel: string;
    };

/**
 * Parses the live Arduino C++ code in the web editor to extract which pins
 * the code actually reads/writes (resolving `const int` / `int` / `#define` aliases),
 * then checks the live Fritzing breadboard netlist to confirm whether each pin
 * is properly wired to a real component!
 */
export function analyzeCodeVsCircuit(
  code: string,
  parts: PlacedPart[],
  wires: Wire[],
  customParts: PartDefinition[] = []
): CodeCircuitMatchResult {
  const uno = parts.find((p) => p.type === 'arduino-uno');
  if (!uno) {
    return {
      hasArduino: false,
      hasShortCircuit: false,
      diagnostics: [],
      allMatched: false,
    };
  }

  const ctx = buildNetlist(parts, wires, customParts);
  const bridgedUf = buildResistorBridgedNetlist(ctx);
  const shorts = detectShortCircuits(ctx);
  const hasShortCircuit = shorts.length > 0;

  // Strip block & line comments so commented-out challenge code isn't treated as active pins
  const strippedCode = code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');

  // 1. Collect pin variable aliases: `const int ledPin = 13;`, `int soilPin = A0;`, `#define PIN 7`
  const aliases = new Map<string, string>();
  for (const m of strippedCode.matchAll(
    /\b(?:const\s+)?(?:int|byte|unsigned\s+int)\s+([A-Za-z_]\w*)\s*=\s*(A[0-5]|\d{1,2})\s*;/g
  )) {
    aliases.set(m[1], normalizeArduinoPin(m[2]));
  }
  for (const m of strippedCode.matchAll(/^\s*#define\s+([A-Za-z_]\w*)\s+(A[0-5]|\d{1,2})\b/gm)) {
    aliases.set(m[1], normalizeArduinoPin(m[2]));
  }

  const resolvePin = (token: string): { pin: string; varName?: string } | null => {
    const clean = token.trim();
    if (/^(A[0-5]|\d{1,2})$/i.test(clean)) {
      return { pin: normalizeArduinoPin(clean) };
    }
    const mapped = aliases.get(clean);
    if (mapped) {
      return { pin: mapped, varName: clean };
    }
    return null;
  };

  // 2. Find pins actually used by pinMode / digitalWrite / analogWrite / analogRead / digitalRead
  const usedPins = new Map<string, { pin: string; varName?: string; usage: CodePinDiagnostic['usage'] }>();

  for (const m of strippedCode.matchAll(
    /\bpinMode\s*\(\s*([^,\s)]+)\s*,\s*(OUTPUT|INPUT|INPUT_PULLUP)\s*\)/g
  )) {
    const resolved = resolvePin(m[1]);
    if (resolved) {
      usedPins.set(resolved.pin, {
        ...resolved,
        usage: m[2] === 'OUTPUT' ? 'OUTPUT' : 'DIGITAL_IN',
      });
    }
  }

  for (const m of strippedCode.matchAll(/\b(?:digitalWrite|analogWrite)\s*\(\s*([^,\s)]+)\s*,/g)) {
    const resolved = resolvePin(m[1]);
    if (resolved && !usedPins.has(resolved.pin)) {
      usedPins.set(resolved.pin, { ...resolved, usage: 'OUTPUT' });
    }
  }

  for (const m of strippedCode.matchAll(/\banalogRead\s*\(\s*([^)\s]+)\s*\)/g)) {
    const resolved = resolvePin(m[1]);
    if (resolved) {
      usedPins.set(resolved.pin, { ...resolved, usage: 'ANALOG_IN' });
    }
  }

  for (const m of strippedCode.matchAll(/\bdigitalRead\s*\(\s*([^)\s]+)\s*\)/g)) {
    const resolved = resolvePin(m[1]);
    if (resolved && !usedPins.has(resolved.pin)) {
      usedPins.set(resolved.pin, { ...resolved, usage: 'DIGITAL_IN' });
    }
  }

  // 3. Staged component lookup using resistor-bridged netlist
  //    Priority 1: Signal/actuator pins (role !== 'power' && role !== 'gnd'; LED ANODE prioritized)
  //    Priority 2: Power/GND rails (5V / 3V3 / GND) — never mis-map to unrelated parts
  //    Priority 3: LED CATHODE connected to an output pin — polarity reversal warning
  const powerRailKeys = [
    pinKey(uno.id, 'GND1'),
    pinKey(uno.id, '5V'),
    pinKey(uno.id, '3V3'),
    ...parts
      .filter((p) => p.type === 'battery-9v')
      .flatMap((bat) => [pinKey(bat.id, 'POS'), pinKey(bat.id, 'NEG')]),
  ];

  const findConnectedComponent = (arduinoPinId: string): ConnectedPinMatch | null => {
    const unoKey = pinKey(uno.id, arduinoPinId);

    // Priority 1: Non-power, non-gnd signal/drive pins (LED ANODE first on LED parts)
    for (const part of parts) {
      if (
        part.type === 'arduino-uno' ||
        part.type === 'breadboard-half' ||
        part.type === 'resistor-220'
      ) {
        continue;
      }
      const def = getPartDefinition(part.type, customParts);
      if (!def) continue;

      if (LED_PART_TYPES.includes(part.type)) {
        const anodePin = def.pins.find((p) => p.id === 'ANODE');
        if (anodePin && bridgedUf.connected(unoKey, pinKey(part.id, anodePin.id))) {
          return {
            kind: 'signal',
            part,
            pinId: anodePin.id,
            pinLabel: anodePin.label,
          };
        }
        continue;
      }

      for (const pin of def.pins) {
        if (pin.role === 'power' || pin.role === 'gnd') continue;
        if (bridgedUf.connected(unoKey, pinKey(part.id, pin.id))) {
          return {
            kind: 'signal',
            part,
            pinId: pin.id,
            pinLabel: pin.label,
          };
        }
      }
    }

    // Priority 2: Connected only to power/GND rail (5V, 3V3, GND)
    const connectedToPowerRail = powerRailKeys.some((railKey) =>
      bridgedUf.connected(unoKey, railKey)
    );
    if (connectedToPowerRail) {
      return {
        kind: 'power-rail',
        railLabel: '전원/GND 레일',
      };
    }

    // Priority 3: Connected to an LED's CATHODE (polarity reversed)
    for (const part of parts) {
      if (!LED_PART_TYPES.includes(part.type)) continue;
      const def = getPartDefinition(part.type, customParts);
      if (!def) continue;
      const cathodePin = def.pins.find((p) => p.id === 'CATHODE');
      if (cathodePin && bridgedUf.connected(unoKey, pinKey(part.id, cathodePin.id))) {
        return {
          kind: 'led-cathode',
          part,
          pinId: cathodePin.id,
          pinLabel: cathodePin.label,
        };
      }
    }

    // Fallback: connected only to another component's power/gnd pin (not a signal pin)
    for (const part of parts) {
      if (
        part.type === 'arduino-uno' ||
        part.type === 'breadboard-half' ||
        part.type === 'resistor-220' ||
        LED_PART_TYPES.includes(part.type)
      ) {
        continue;
      }
      const def = getPartDefinition(part.type, customParts);
      if (!def) continue;
      for (const pin of def.pins) {
        if (pin.role !== 'power' && pin.role !== 'gnd') continue;
        if (bridgedUf.connected(unoKey, pinKey(part.id, pin.id))) {
          return {
            kind: 'power-rail',
            railLabel: '전원/GND 레일',
          };
        }
      }
    }

    return null;
  };

  // 4. Produce per-pin diagnostics
  const diagnostics: CodePinDiagnostic[] = [];
  for (const { pin, varName, usage } of usedPins.values()) {
    const match = findConnectedComponent(pin);
    const pinDisplay = varName ? `${pin} (${varName})` : pin;

    if (!match) {
      diagnostics.push({
        id: `code-pin-${pin}`,
        pin,
        varName,
        usage,
        connectedTo: null,
        connectedPartLabel: null,
        connectedPinLabel: null,
        status: 'missing',
        message: '미연결',
        detail: `코드에서 ${pinDisplay} 핀을 사용하지만 연결된 부품이 없습니다. 점퍼선으로 연결하거나 코드의 핀 번호를 맞춰 주세요.`,
      });
      continue;
    }

    if (match.kind === 'power-rail') {
      diagnostics.push({
        id: `code-pin-${pin}`,
        pin,
        varName,
        usage,
        connectedTo: match.railLabel,
        connectedPartLabel: match.railLabel,
        connectedPinLabel: null,
        status: 'warning',
        message: '전원 레일 연결',
        detail: `${pinDisplay} 핀이 ${match.railLabel}에 연결되어 있습니다. 부품의 신호 핀(LED +, 센서 AO, 부저 + 등)에 올바르게 연결되어 있는지 확인해 주세요.`,
      });
      continue;
    }

    if (match.kind === 'led-cathode') {
      diagnostics.push({
        id: `code-pin-${pin}`,
        pin,
        varName,
        usage,
        connectedTo: `${match.part.label} · ${match.pinLabel}`,
        connectedPartLabel: match.part.label,
        connectedPinLabel: match.pinLabel,
        status: 'warning',
        message: '극성 반전',
        detail: `${pinDisplay} 핀이 ${match.part.label}의 짧은 다리(-, 캐소드)에 연결되어 있습니다. 긴 다리(+, 애노드)가 신호 핀으로, 짧은 다리(-)가 GND로 가도록 방향을 확인해 주세요.`,
      });
      continue;
    }

    // match.kind === 'signal'
    const partLabel = match.part.label;
    const pinLabel = match.pinLabel;
    const connectedDisplay = `${partLabel} · ${pinLabel}`;

    if (
      usage === 'ANALOG_IN' &&
      match.part.type !== 'soil-moisture' &&
      !partLabel.includes('수분') &&
      !partLabel.includes('센서')
    ) {
      diagnostics.push({
        id: `code-pin-${pin}`,
        pin,
        varName,
        usage,
        connectedTo: connectedDisplay,
        connectedPartLabel: partLabel,
        connectedPinLabel: pinLabel,
        status: 'warning',
        message: '핀 확인',
        detail: `${pinDisplay} 핀에 ${connectedDisplay}이(가) 연결되어 있습니다. 센서 신호(AO) 핀이 맞는지 확인하세요.`,
      });
    } else if (LED_PART_TYPES.includes(match.part.type)) {
      if (
        ctx.uf.connected(
          pinKey(match.part.id, 'ANODE'),
          pinKey(match.part.id, 'CATHODE')
        )
      ) {
        diagnostics.push({
          id: `code-pin-${pin}`,
          pin,
          varName,
          usage,
          connectedTo: connectedDisplay,
          connectedPartLabel: partLabel,
          connectedPinLabel: pinLabel,
          status: 'warning',
          message: '다리 단락',
          detail: `${pinDisplay} ↔ ${connectedDisplay}: LED 두 다리(+ / -)가 같은 세로줄에 꽂혀 단락되었습니다. 서로 다른 세로줄에 꽂아 주세요.`,
        });
        continue;
      }

      // Verify LED cathode is grounded (directly or via cathode-side series resistor)
      const cathodeR = computeSeriesResistanceOhms(
        ctx,
        pinKey(match.part.id, 'CATHODE'),
        pinKey(uno.id, 'GND1')
      );
      if (cathodeR === null) {
        diagnostics.push({
          id: `code-pin-${pin}`,
          pin,
          varName,
          usage,
          connectedTo: connectedDisplay,
          connectedPartLabel: partLabel,
          connectedPinLabel: pinLabel,
          status: 'warning',
          message: 'GND 필요',
          detail: `${pinDisplay} ↔ ${connectedDisplay} 연결됨. LED의 짧은 다리(-)를 아두이노 GND에 연결해야 불이 켜집니다.`,
        });
      } else {
        diagnostics.push({
          id: `code-pin-${pin}`,
          pin,
          varName,
          usage,
          connectedTo: connectedDisplay,
          connectedPartLabel: partLabel,
          connectedPinLabel: pinLabel,
          status: 'ok',
          message: '연결됨',
          detail: `${pinDisplay} ↔ ${connectedDisplay} 정상 연결됨`,
        });
      }
    } else {
      diagnostics.push({
        id: `code-pin-${pin}`,
        pin,
        varName,
        usage,
        connectedTo: connectedDisplay,
        connectedPartLabel: partLabel,
        connectedPinLabel: pinLabel,
        status: 'ok',
        message: '연결됨',
        detail: `${pinDisplay} ↔ ${connectedDisplay} 정상 연결됨`,
      });
    }
  }

  const allMatched =
    !hasShortCircuit &&
    diagnostics.length > 0 &&
    diagnostics.every((d) => d.status === 'ok');

  return {
    hasArduino: true,
    hasShortCircuit,
    diagnostics,
    allMatched,
  };
}
