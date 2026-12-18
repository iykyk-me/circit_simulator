import { PartDefinition, PlacedPart, Wire } from '../types/circuit';
import { getPartDefinition, LED_PART_TYPES } from '../parts/catalog';
import { buildNetlist, detectShortCircuits, pinKey } from './netlist';
import { normalizeArduinoPin } from './arduinoRuntime';

export interface CodePinDiagnostic {
  id: string;
  pin: string;
  varName?: string;
  usage: 'OUTPUT' | 'ANALOG_IN' | 'DIGITAL_IN';
  connectedTo: string | null;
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
  const shorts = detectShortCircuits(ctx);
  const hasShortCircuit = shorts.length > 0;

  // 1. Collect pin variable aliases: `const int ledPin = 13;`, `int soilPin = A0;`, `#define PIN 7`
  const aliases = new Map<string, string>();
  for (const m of code.matchAll(
    /\b(?:const\s+)?(?:int|byte|unsigned\s+int)\s+([A-Za-z_]\w*)\s*=\s*(A[0-5]|\d{1,2})\s*;/g
  )) {
    aliases.set(m[1], normalizeArduinoPin(m[2]));
  }
  for (const m of code.matchAll(/^\s*#define\s+([A-Za-z_]\w*)\s+(A[0-5]|\d{1,2})\b/gm)) {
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

  for (const m of code.matchAll(/\bpinMode\s*\(\s*([^,\s)]+)\s*,\s*(OUTPUT|INPUT|INPUT_PULLUP)\s*\)/g)) {
    const resolved = resolvePin(m[1]);
    if (resolved) {
      usedPins.set(resolved.pin, {
        ...resolved,
        usage: m[2] === 'OUTPUT' ? 'OUTPUT' : 'DIGITAL_IN',
      });
    }
  }

  for (const m of code.matchAll(/\b(?:digitalWrite|analogWrite)\s*\(\s*([^,\s)]+)\s*,/g)) {
    const resolved = resolvePin(m[1]);
    if (resolved && !usedPins.has(resolved.pin)) {
      usedPins.set(resolved.pin, { ...resolved, usage: 'OUTPUT' });
    }
  }

  for (const m of code.matchAll(/\banalogRead\s*\(\s*([^)\s]+)\s*\)/g)) {
    const resolved = resolvePin(m[1]);
    if (resolved) {
      usedPins.set(resolved.pin, { ...resolved, usage: 'ANALOG_IN' });
    }
  }

  // 3. Build resistor-bridged UF so `D13 -> 220Ω -> LED` resolves cleanly to the LED!
  const bridgedUf = ctx.uf;
  // Also bridge 220Ω resistors into a copy-like lookup by checking direct & 1-hop resistor connections
  const findConnectedComponentLabel = (arduinoPinId: string): string | null => {
    const unoKey = pinKey(uno.id, arduinoPinId);

    // Helper: check if a part's pin is connected directly OR through any 220Ω resistor
    const isConnectedThroughResistors = (targetKey: string): boolean => {
      if (bridgedUf.connected(unoKey, targetKey)) return true;
      for (const res of parts) {
        if (res.type !== 'resistor-220') continue;
        const p1 = pinKey(res.id, 'P1');
        const p2 = pinKey(res.id, 'P2');
        if (
          (bridgedUf.connected(unoKey, p1) && bridgedUf.connected(p2, targetKey)) ||
          (bridgedUf.connected(unoKey, p2) && bridgedUf.connected(p1, targetKey))
        ) {
          return true;
        }
      }
      return false;
    };

    for (const part of parts) {
      if (part.type === 'arduino-uno' || part.type === 'breadboard-half' || part.type === 'resistor-220') {
        continue;
      }
      const def = getPartDefinition(part.type, customParts);
      if (!def) continue;
      for (const pin of def.pins) {
        if (isConnectedThroughResistors(pinKey(part.id, pin.id))) {
          return `${part.label} (${pin.label})`;
        }
      }
    }
    return null;
  };

  // 4. Produce per-pin diagnostics
  const diagnostics: CodePinDiagnostic[] = [];
  for (const { pin, varName, usage } of usedPins.values()) {
    const connectedLabel = findConnectedComponentLabel(pin);
    const pinDisplay = varName ? `${pin} (${varName})` : pin;

    if (!connectedLabel) {
      diagnostics.push({
        id: `code-pin-${pin}`,
        pin,
        varName,
        usage,
        connectedTo: null,
        status: 'missing',
        message: '미연결',
        detail: `코드에서 ${pinDisplay} 핀을 사용하지만 연결된 부품이 없습니다. 점퍼선으로 연결하거나 코드의 핀 번호를 맞춰 주세요.`,
      });
    } else if (usage === 'ANALOG_IN' && !connectedLabel.includes('수분') && !connectedLabel.includes('센서')) {
      diagnostics.push({
        id: `code-pin-${pin}`,
        pin,
        varName,
        usage,
        connectedTo: connectedLabel,
        status: 'warning',
        message: '핀 확인',
        detail: `${pinDisplay} 핀에 ${connectedLabel}이(가) 연결되어 있습니다. 센서 신호(AO) 핀이 맞는지 확인하세요.`,
      });
    } else {
      // Extra check: if connected to LED, verify LED cathode is also grounded
      const ledPart = parts.find(
        (p) =>
          LED_PART_TYPES.includes(p.type) &&
          connectedLabel.startsWith(p.label)
      );
      if (ledPart && !bridgedUf.connected(pinKey(ledPart.id, 'CATHODE'), pinKey(uno.id, 'GND1'))) {
        diagnostics.push({
          id: `code-pin-${pin}`,
          pin,
          varName,
          usage,
          connectedTo: connectedLabel,
          status: 'warning',
          message: 'GND 필요',
          detail: `${pinDisplay} ↔ ${connectedLabel} 연결됨. LED의 짧은 다리(-)를 아두이노 GND에 연결해야 불이 켜집니다.`,
        });
      } else {
        diagnostics.push({
          id: `code-pin-${pin}`,
          pin,
          varName,
          usage,
          connectedTo: connectedLabel,
          status: 'ok',
          message: '연결됨',
          detail: `${pinDisplay} ↔ ${connectedLabel} 정상 연결됨`,
        });
      }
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
