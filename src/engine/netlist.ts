import {
  ConnectionRule,
  PartDefinition,
  PlacedPart,
  ValidationIssue,
  ValidationResult,
  Wire,
} from '../types/circuit';
import { getPartDefinition, LED_PART_TYPES } from '../parts/catalog';
import { findBreadboardPlugLinks } from './geometry';

export class UnionFind {
  private parent = new Map<string, string>();

  find(x: string): string {
    if (!this.parent.has(x)) {
      this.parent.set(x, x);
      return x;
    }
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let curr = x;
    while (curr !== root) {
      const next = this.parent.get(curr)!;
      this.parent.set(curr, root);
      curr = next;
    }
    return root;
  }

  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent.set(ra, rb);
    }
  }

  connected(a: string, b: string): boolean {
    return this.find(a) === this.find(b);
  }
}

export function pinKey(partId: string, pinId: string): string {
  return `${partId}::${pinId}`;
}

export interface NetlistContext {
  uf: UnionFind;
  parts: PlacedPart[];
  customParts: PartDefinition[];
  wires: Wire[];
}

export function buildNetlist(
  parts: PlacedPart[],
  wires: Wire[],
  customParts: PartDefinition[] = []
): NetlistContext {
  const uf = new UnionFind();

  // 1. Register all pins and connect internal buses (breadboard strips/rails, linked GND pins)
  for (const part of parts) {
    const def = getPartDefinition(part.type, customParts);
    if (!def) continue;

    const busFirstPin = new Map<string, string>();
    for (const pin of def.pins) {
      const k = pinKey(part.id, pin.id);
      uf.find(k);
      if (pin.busId) {
        const first = busFirstPin.get(pin.busId);
        if (first) {
          uf.union(first, k);
        } else {
          busFirstPin.set(pin.busId, k);
        }
      }
    }
  }

  // 2. Connect all jumper wires
  for (const wire of wires) {
    const a = pinKey(wire.fromPartId, wire.fromPinId);
    const b = pinKey(wire.toPartId, wire.toPinId);
    uf.union(a, b);
  }

  // 3. Auto-connect component pins physically plugged into breadboard holes (Fritzing-style!)
  const plugLinks = findBreadboardPlugLinks(parts, customParts);
  for (const link of plugLinks) {
    uf.union(pinKey(link.partId, link.pinId), pinKey(link.breadboardId, link.holePinId));
  }

  return { uf, parts, customParts, wires };
}

/**
 * Checks whether a power rail (5V, 3V3, Battery+) is directly shorted to GND.
 */
export function detectShortCircuits(ctx: NetlistContext): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const powerNodes: Array<{ label: string; key: string }> = [];
  const gndNodes: Array<{ label: string; key: string }> = [];

  for (const part of ctx.parts) {
    if (part.type === 'arduino-uno') {
      powerNodes.push({ label: '아두이노 5V', key: pinKey(part.id, '5V') });
      powerNodes.push({ label: '아두이노 3.3V', key: pinKey(part.id, '3V3') });
      gndNodes.push({ label: '아두이노 GND', key: pinKey(part.id, 'GND1') });
    } else if (part.type === 'battery-9v') {
      powerNodes.push({ label: '9V 건전지 +', key: pinKey(part.id, 'POS') });
      gndNodes.push({ label: '9V 건전지 -', key: pinKey(part.id, 'NEG') });
    }
  }

  for (const p of powerNodes) {
    for (const g of gndNodes) {
      if (ctx.uf.connected(p.key, g.key)) {
        issues.push({
          id: `short-${p.key}-${g.key}`,
          severity: 'error',
          title: '⚠️ 합선(단락) 위험 감지!',
          detail: `${p.label}과(와) ${g.label}이(가) 직접 연결되어 있습니다. 실제 회로에서는 보드가 손상될 수 있습니다!`,
        });
      }
    }
  }

  return issues;
}

/**
 * Builds a signal-continuity netlist that also bridges 220Ω series resistors
 * so circuits like `Arduino D13 -> 220Ω Resistor -> LED+` evaluate seamlessly.
 */
export function buildResistorBridgedNetlist(ctx: NetlistContext): UnionFind {
  const uf = new UnionFind();
  for (const part of ctx.parts) {
    const def = getPartDefinition(part.type, ctx.customParts);
    if (!def) continue;
    const busFirst = new Map<string, string>();
    for (const pin of def.pins) {
      const k = pinKey(part.id, pin.id);
      uf.find(k);
      if (pin.busId) {
        const f = busFirst.get(pin.busId);
        if (f) uf.union(f, k);
        else busFirst.set(pin.busId, k);
      }
    }
    if (part.type === 'resistor-220') {
      uf.union(pinKey(part.id, 'P1'), pinKey(part.id, 'P2'));
    }
  }
  for (const w of ctx.wires) {
    uf.union(pinKey(w.fromPartId, w.fromPinId), pinKey(w.toPartId, w.toPinId));
  }
  const plugLinks = findBreadboardPlugLinks(ctx.parts, ctx.customParts);
  for (const link of plugLinks) {
    uf.union(pinKey(link.partId, link.pinId), pinKey(link.breadboardId, link.holePinId));
  }
  return uf;
}

/**
 * Computes minimum series resistance (in Ohms) between two pins across resistor parts.
 * Returns 0 if directly connected without any resistor, or null if not connected at all.
 */
export function computeSeriesResistanceOhms(
  ctx: NetlistContext,
  pinA: string,
  pinB: string
): number | null {
  const startNet = ctx.uf.find(pinA);
  const targetNet = ctx.uf.find(pinB);
  if (startNet === targetNet) return 0;

  const adj = new Map<string, Array<{ next: string; ohms: number }>>();
  for (const part of ctx.parts) {
    if (part.type !== 'resistor-220') continue;
    const n1 = ctx.uf.find(pinKey(part.id, 'P1'));
    const n2 = ctx.uf.find(pinKey(part.id, 'P2'));
    if (n1 === n2) continue;
    const ohms = Math.max(1, part.resistanceOhms ?? 220);
    if (!adj.has(n1)) adj.set(n1, []);
    if (!adj.has(n2)) adj.set(n2, []);
    adj.get(n1)!.push({ next: n2, ohms });
    adj.get(n2)!.push({ next: n1, ohms });
  }

  // Small-graph Dijkstra
  const dist = new Map<string, number>([[startNet, 0]]);
  const visited = new Set<string>();

  while (true) {
    let curr: string | null = null;
    let best = Infinity;
    for (const [node, d] of dist.entries()) {
      if (!visited.has(node) && d < best) {
        best = d;
        curr = node;
      }
    }
    if (curr === null) return null;
    if (curr === targetNet) return best;
    visited.add(curr);

    for (const edge of adj.get(curr) || []) {
      const nd = best + edge.ohms;
      if (nd < (dist.get(edge.next) ?? Infinity)) {
        dist.set(edge.next, nd);
      }
    }
  }
}

/**
 * Detects 2-terminal polarized parts whose two legs are electrically shorted together
 * (e.g. an LED plugged with both legs into the same breadboard vertical strip).
 */
export function findSelfShortedParts(ctx: NetlistContext): Map<string, PlacedPart> {
  const shorted = new Map<string, PlacedPart>();
  for (const part of ctx.parts) {
    if (LED_PART_TYPES.includes(part.type)) {
      if (ctx.uf.connected(pinKey(part.id, 'ANODE'), pinKey(part.id, 'CATHODE'))) {
        shorted.set(part.id, part);
      }
    } else if (part.type === 'buzzer' || part.type === 'water-pump') {
      if (ctx.uf.connected(pinKey(part.id, 'POS'), pinKey(part.id, 'NEG'))) {
        shorted.set(part.id, part);
      }
    }
  }
  return shorted;
}

/**
 * Validates the student's circuit against the lesson's electrical ConnectionRules.
 */
export function validateCircuit(
  parts: PlacedPart[],
  wires: Wire[],
  rules: ConnectionRule[],
  customParts: PartDefinition[] = []
): ValidationResult {
  const ctx = buildNetlist(parts, wires, customParts);
  const bridgedUf = buildResistorBridgedNetlist(ctx);
  const shortIssues = detectShortCircuits(ctx);
  const selfShortedParts = findSelfShortedParts(ctx);
  const issues: ValidationIssue[] = [...shortIssues];

  for (const sp of selfShortedParts.values()) {
    issues.push({
      id: `part-self-short-${sp.id}`,
      severity: 'warning',
      title: `⚠️ 부품 다리 단락(같은 줄 연결): ${sp.label}`,
      detail: `${sp.label}의 두 다리(+ / -)가 브레드보드 같은 세로줄(같은 전기선)에 꽂혀 전류가 흐르지 못합니다. 두 다리를 서로 다른 세로줄에 꽂아 주세요.`,
    });
  }

  const uno = ctx.parts.find((p) => p.type === 'arduino-uno');

  const ruleStatuses = rules.map((rule) => {
    const [epA, epB] = rule.endpoints;
    const partsA = parts.filter((p) => p.type === epA.partType);
    const partsB = parts.filter((p) => p.type === epB.partType);
    const minOhms = rule.minSeriesResistanceOhms;

    let passed = false;
    let directShortWithoutResistor = false;
    let lowSeriesResistance: number | null = null;
    let shortedEndpointPart: PlacedPart | null = null;

    outer: for (const pA of partsA) {
      for (const pB of partsB) {
        if (selfShortedParts.has(pA.id)) {
          shortedEndpointPart = pA;
          continue;
        }
        if (selfShortedParts.has(pB.id)) {
          shortedEndpointPart = pB;
          continue;
        }
        for (const pinA of epA.pinIds) {
          for (const pinB of epB.pinIds) {
            const kA = pinKey(pA.id, pinA);
            const kB = pinKey(pB.id, pinB);
            if (!bridgedUf.connected(kA, kB)) continue;

            if (minOhms !== undefined && minOhms > 0) {
              const r = computeSeriesResistanceOhms(ctx, kA, kB);
              if (r !== null && r >= minOhms) {
                passed = true;
                break outer;
              }

              // LED rule: also allow series resistor placed on cathode -> GND leg
              const ledPart = LED_PART_TYPES.includes(pA.type)
                ? pA
                : LED_PART_TYPES.includes(pB.type)
                ? pB
                : null;
              if (ledPart && uno && r !== null) {
                const cathodeR = computeSeriesResistanceOhms(
                  ctx,
                  pinKey(ledPart.id, 'CATHODE'),
                  pinKey(uno.id, 'GND1')
                );
                if (cathodeR !== null && r + cathodeR >= minOhms) {
                  passed = true;
                  break outer;
                }
              }

              if (r === 0) {
                directShortWithoutResistor = true;
              } else if (r !== null && r < minOhms) {
                lowSeriesResistance =
                  lowSeriesResistance === null ? r : Math.max(lowSeriesResistance, r);
              }
            } else {
              passed = true;
              break outer;
            }
          }
        }
      }
    }

    if (!passed) {
      if (shortedEndpointPart) {
        issues.push({
          id: `rule-${rule.id}`,
          severity: 'warning',
          title: `단락(같은 줄 연결): ${rule.description}`,
          detail: `${shortedEndpointPart.label}의 두 다리가 같은 세로줄에 연결되어 있습니다. 서로 다른 세로줄에 꽂아 주세요.`,
        });
      } else if (directShortWithoutResistor) {
        issues.push({
          id: `rule-${rule.id}`,
          severity: 'warning',
          title: `저항 누락: ${rule.description}`,
          detail: '220Ω 보호 저항을 (+ 또는 - 다리 어느 쪽이든) 직렬로 거쳐 연결하세요.',
        });
      } else if (lowSeriesResistance !== null) {
        issues.push({
          id: `rule-${rule.id}`,
          severity: 'warning',
          title: `저항 부족: ${rule.description}`,
          detail: `현재 직렬 저항이 ${Math.round(lowSeriesResistance)}Ω입니다. 220Ω 보호 저항을 (+ 또는 - 다리 어느 쪽이든) 직렬로 거쳐 연결하세요.`,
        });
      } else {
        issues.push({
          id: `rule-${rule.id}`,
          severity: 'warning',
          title: `미연결: ${rule.description}`,
          detail: rule.hint,
        });
      }
    }

    return { rule, passed };
  });

  const passedRules = ruleStatuses.filter((r) => r.passed).length;
  const totalRules = rules.length;
  const hasShortCircuit = shortIssues.length > 0;
  const isValid = !hasShortCircuit && passedRules === totalRules;

  // Non-blocking educational warning when an LED is wired to Uno + GND with < 100Ω resistance
  const unoDef = getPartDefinition('arduino-uno');
  if (uno && unoDef && !hasShortCircuit) {
    const ledParts = parts.filter((p) => LED_PART_TYPES.includes(p.type));
    for (const ledPart of ledParts) {
      if (selfShortedParts.has(ledPart.id)) continue;
      const anodeKey = pinKey(ledPart.id, 'ANODE');
      const cathodeKey = pinKey(ledPart.id, 'CATHODE');
      const cathodeR = computeSeriesResistanceOhms(ctx, cathodeKey, pinKey(uno.id, 'GND1'));
      if (cathodeR === null) continue;
      let anodeR: number | null = null;
      for (const pin of unoDef.pins) {
        if (pin.role === 'digital' || pin.role === 'analog') {
          const r = computeSeriesResistanceOhms(ctx, pinKey(uno.id, pin.id), anodeKey);
          if (r !== null) {
            anodeR = r;
            break;
          }
        }
      }
      if (anodeR !== null && anodeR + cathodeR < 100) {
        issues.push({
          id: `led-overcurrent-${ledPart.id}`,
          severity: 'warning',
          title: `⚡ 과전류 주의: ${ledPart.label}`,
          detail:
            anodeR + cathodeR === 0
              ? 'LED에 보호 저항이 연결되지 않았습니다. 실물 회로에서는 220Ω 저항을 직렬 연결해야 LED가 타지 않습니다.'
              : `직렬 저항값이 ${Math.round(anodeR + cathodeR)}Ω으로 너무 작습니다. LED 보호를 위해 220Ω 이상을 권장합니다.`,
        });
      }
    }
  }

  if (isValid && totalRules > 0) {
    issues.unshift({
      id: 'all-passed',
      severity: 'success',
      title: '🎉 모든 회로 연결이 완벽합니다!',
      detail: '이제 상단의 [코드 실행] 버튼을 눌러 스마트팜이 작동하는지 확인해 보세요.',
    });
  }

  const score =
    totalRules === 0
      ? hasShortCircuit
        ? 0
        : 100
      : hasShortCircuit
      ? 0
      : Math.round((passedRules / totalRules) * 100);

  return {
    isValid,
    score,
    totalRules,
    passedRules,
    hasShortCircuit,
    issues,
    ruleStatuses,
  };
}

/**
 * Finds which Arduino pin (e.g. 'D7', 'A0', 'D13') is electrically connected to a given part's pin.
 */
export function findConnectedArduinoPin(
  ctx: NetlistContext,
  targetPartId: string,
  targetPinId: string
): string | null {
  const uno = ctx.parts.find((p) => p.type === 'arduino-uno');
  if (!uno) return null;
  const unoDef = getPartDefinition('arduino-uno');
  if (!unoDef) return null;

  const targetKey = pinKey(targetPartId, targetPinId);
  for (const pin of unoDef.pins) {
    if (pin.role === 'digital' || pin.role === 'analog' || pin.role === 'i2c_sda' || pin.role === 'i2c_scl') {
      if (ctx.uf.connected(pinKey(uno.id, pin.id), targetKey)) {
        return pin.id;
      }
    }
  }
  return null;
}

/**
 * Checks whether a module has valid VCC (5V/3V3/Battery+) and GND connections.
 */
export function isModulePowered(
  ctx: NetlistContext,
  partId: string,
  vccPinId = 'VCC',
  gndPinId = 'GND'
): boolean {
  const uno = ctx.parts.find((p) => p.type === 'arduino-uno');
  const battery = ctx.parts.find((p) => p.type === 'battery-9v');
  const vccKey = pinKey(partId, vccPinId);
  const gndKey = pinKey(partId, gndPinId);

  const hasPower =
    (uno && (ctx.uf.connected(vccKey, pinKey(uno.id, '5V')) || ctx.uf.connected(vccKey, pinKey(uno.id, '3V3')))) ||
    (battery && ctx.uf.connected(vccKey, pinKey(battery.id, 'POS')));

  const hasGnd =
    (uno && ctx.uf.connected(gndKey, pinKey(uno.id, 'GND1'))) ||
    (battery && ctx.uf.connected(gndKey, pinKey(battery.id, 'NEG')));

  return Boolean(hasPower && hasGnd);
}

/**
 * Evaluates live hardware outputs (Relay, Water Pump, LEDs, Buzzer, LCD)
 * based on the current electrical netlist and Arduino digital outputs.
 */
export function evaluateHardwareState(
  ctx: NetlistContext,
  digitalOutputs: Record<string, boolean>,
  hasShortCircuit: boolean
): {
  relayActive: boolean;
  pumpRunning: boolean;
  ledOn: boolean;
  ledStates: Record<string, boolean>;
  ledBrightness: Record<string, number>;
  ledOvercurrent: Record<string, boolean>;
  buzzerOn: boolean;
  lcdConnected: boolean;
  soilSensorPin: string | null;
  soilSensorPowered: boolean;
} {
  if (hasShortCircuit) {
    return {
      relayActive: false,
      pumpRunning: false,
      ledOn: false,
      ledStates: {},
      ledBrightness: {},
      ledOvercurrent: {},
      buzzerOn: false,
      lcdConnected: false,
      soilSensorPin: null,
      soilSensorPowered: false,
    };
  }

  const uno = ctx.parts.find((p) => p.type === 'arduino-uno');
  const bridgedUf = buildResistorBridgedNetlist(ctx);

  // 1. Soil Moisture Sensor
  const soilPart = ctx.parts.find((p) => p.type === 'soil-moisture');
  let soilSensorPin: string | null = null;
  let soilSensorPowered = false;
  if (soilPart) {
    soilSensorPowered = isModulePowered(ctx, soilPart.id, 'VCC', 'GND');
    soilSensorPin = findConnectedArduinoPin(ctx, soilPart.id, 'AO');
  }

  // 2. Relay Module (active HIGH for educational simplicity)
  const relayPart = ctx.parts.find((p) => p.type === 'relay-1ch');
  let relayActive = false;
  if (relayPart) {
    const powered = isModulePowered(ctx, relayPart.id, 'VCC', 'GND');
    const inPin = findConnectedArduinoPin(ctx, relayPart.id, 'IN');
    if (powered && inPin && digitalOutputs[inPin]) {
      relayActive = true;
    }
  }

  // 3. Water Pump (can be powered via L9110S Motor Driver, Relay COM-NO, or directly)
  const pumpPart = ctx.parts.find((p) => p.type === 'water-pump');
  const l9110sPart = ctx.parts.find((p) => p.type === 'l9110s-driver');
  let pumpRunning = false;
  if (pumpPart) {
    const pumpPos = pinKey(pumpPart.id, 'POS');
    const pumpNeg = pinKey(pumpPart.id, 'NEG');

    // Check L9110S Motor Driver Channel A or Channel B
    if (l9110sPart) {
      const driverPowered = isModulePowered(ctx, l9110sPart.id, 'VCC', 'GND');
      if (driverPowered) {
        const chAConnected =
          (ctx.uf.connected(pumpPos, pinKey(l9110sPart.id, 'MA_1')) &&
            ctx.uf.connected(pumpNeg, pinKey(l9110sPart.id, 'MA_2'))) ||
          (ctx.uf.connected(pumpPos, pinKey(l9110sPart.id, 'MA_2')) &&
            ctx.uf.connected(pumpNeg, pinKey(l9110sPart.id, 'MA_1')));

        if (chAConnected) {
          const pinA1 = findConnectedArduinoPin(ctx, l9110sPart.id, 'A_IA');
          const pinA2 = findConnectedArduinoPin(ctx, l9110sPart.id, 'A_IB');
          const v1 = pinA1 ? Boolean(digitalOutputs[pinA1]) : false;
          const v2 = pinA2 ? Boolean(digitalOutputs[pinA2]) : false;
          if (v1 !== v2) {
            pumpRunning = true;
          }
        }

        const chBConnected =
          (ctx.uf.connected(pumpPos, pinKey(l9110sPart.id, 'MB_1')) &&
            ctx.uf.connected(pumpNeg, pinKey(l9110sPart.id, 'MB_2'))) ||
          (ctx.uf.connected(pumpPos, pinKey(l9110sPart.id, 'MB_2')) &&
            ctx.uf.connected(pumpNeg, pinKey(l9110sPart.id, 'MB_1')));

        if (chBConnected) {
          const pinB1 = findConnectedArduinoPin(ctx, l9110sPart.id, 'B_IA');
          const pinB2 = findConnectedArduinoPin(ctx, l9110sPart.id, 'B_IB');
          const v1 = pinB1 ? Boolean(digitalOutputs[pinB1]) : false;
          const v2 = pinB2 ? Boolean(digitalOutputs[pinB2]) : false;
          if (v1 !== v2) {
            pumpRunning = true;
          }
        }
      }
    }

    // Also check Relay COM-NO or direct Battery/Uno power
    if (!pumpRunning) {
      const simUf = new UnionFind();
      for (const part of ctx.parts) {
        const def = getPartDefinition(part.type, ctx.customParts);
        if (!def) continue;
        const busFirst = new Map<string, string>();
        for (const pin of def.pins) {
          const k = pinKey(part.id, pin.id);
          simUf.find(k);
          if (pin.busId) {
            const f = busFirst.get(pin.busId);
            if (f) simUf.union(f, k);
            else busFirst.set(pin.busId, k);
          }
        }
      }
      for (const w of ctx.wires) {
        simUf.union(pinKey(w.fromPartId, w.fromPinId), pinKey(w.toPartId, w.toPinId));
      }
      if (relayPart && relayActive) {
        simUf.union(pinKey(relayPart.id, 'COM'), pinKey(relayPart.id, 'NO'));
      }

      const battery = ctx.parts.find((p) => p.type === 'battery-9v');
      const poweredByBattery =
        battery &&
        ((simUf.connected(pumpPos, pinKey(battery.id, 'POS')) &&
          simUf.connected(pumpNeg, pinKey(battery.id, 'NEG'))) ||
          (simUf.connected(pumpPos, pinKey(battery.id, 'NEG')) &&
            simUf.connected(pumpNeg, pinKey(battery.id, 'POS'))));

      const poweredByUno =
        uno &&
        simUf.connected(pumpPos, pinKey(uno.id, '5V')) &&
        simUf.connected(pumpNeg, pinKey(uno.id, 'GND1'));

      pumpRunning = Boolean(poweredByBattery || poweredByUno);
    }
  }

  // 4. All 5mm LEDs (supports variable series resistor on either leg!)
  const ledStates: Record<string, boolean> = {};
  const ledBrightness: Record<string, number> = {};
  const ledOvercurrent: Record<string, boolean> = {};
  let ledOn = false;
  const unoDef = getPartDefinition('arduino-uno');
  if (uno && unoDef) {
    const unoGndKey = pinKey(uno.id, 'GND1');
    const ledParts = ctx.parts.filter((p) => LED_PART_TYPES.includes(p.type));
    for (const ledPart of ledParts) {
      const anodeKey = pinKey(ledPart.id, 'ANODE');
      const cathodeKey = pinKey(ledPart.id, 'CATHODE');

      // Shorted across both LED legs or anode directly shorted to GND -> cannot light
      if (ctx.uf.find(anodeKey) === ctx.uf.find(cathodeKey) || ctx.uf.connected(anodeKey, unoGndKey)) {
        ledStates[ledPart.id] = false;
        continue;
      }

      const cathodeR = computeSeriesResistanceOhms(ctx, cathodeKey, unoGndKey);

      let activePin: string | null = null;
      let anodeR: number | null = null;
      if (cathodeR !== null) {
        for (const pin of unoDef.pins) {
          if (pin.role === 'digital' || pin.role === 'analog') {
            const r = computeSeriesResistanceOhms(ctx, pinKey(uno.id, pin.id), anodeKey);
            if (r !== null && digitalOutputs[pin.id] === true) {
              if (anodeR === null || r < anodeR) {
                activePin = pin.id;
                anodeR = r;
              }
            }
          }
        }
      }

      const lit = Boolean(activePin && cathodeR !== null && anodeR !== null);
      ledStates[ledPart.id] = lit;
      if (lit && cathodeR !== null && anodeR !== null) {
        ledOn = true;
        const totalOhms = anodeR + cathodeR;
        if (totalOhms < 100) {
          ledBrightness[ledPart.id] = 1.0;
          ledOvercurrent[ledPart.id] = true;
        } else if (totalOhms <= 1000) {
          ledBrightness[ledPart.id] = 1.0;
          ledOvercurrent[ledPart.id] = false;
        } else if (totalOhms <= 10000) {
          ledBrightness[ledPart.id] = 0.45;
          ledOvercurrent[ledPart.id] = false;
        } else {
          ledBrightness[ledPart.id] = 0.18;
          ledOvercurrent[ledPart.id] = false;
        }
      }
    }
  }

  // 5. Piezo Buzzer (active)
  const buzzerPart = ctx.parts.find((p) => p.type === 'buzzer');
  let buzzerOn = false;
  if (buzzerPart && uno) {
    const posPin = findConnectedArduinoPin(ctx, buzzerPart.id, 'POS');
    const negGnd = ctx.uf.connected(pinKey(buzzerPart.id, 'NEG'), pinKey(uno.id, 'GND1'));
    if (posPin && negGnd && digitalOutputs[posPin]) {
      buzzerOn = true;
    }
  }

  // 6. I2C LCD 1602
  const lcdPart = ctx.parts.find((p) => p.type === 'i2c-lcd');
  let lcdConnected = false;
  if (lcdPart && uno) {
    const powered = isModulePowered(ctx, lcdPart.id, 'VCC', 'GND');
    const sdaOk = ctx.uf.connected(pinKey(lcdPart.id, 'SDA'), pinKey(uno.id, 'A4'));
    const sclOk = ctx.uf.connected(pinKey(lcdPart.id, 'SCL'), pinKey(uno.id, 'A5'));
    lcdConnected = powered && sdaOk && sclOk;
  }

  return {
    relayActive,
    pumpRunning,
    ledOn,
    ledStates,
    ledBrightness,
    ledOvercurrent,
    buzzerOn,
    lcdConnected,
    soilSensorPin,
    soilSensorPowered,
  };
}

/**
 * Automatically extracts ConnectionRule[] from a teacher-built answer circuit,
 * tracing electrical continuity through breadboard strips/rails, plugged pins,
 * and series 220Ω resistors.
 */
export function extractConnectionRulesFromCircuit(
  parts: PlacedPart[],
  wires: Wire[],
  customParts: PartDefinition[] = []
): ConnectionRule[] {
  const ctx = buildNetlist(parts, wires, customParts);
  const bridgedUf = buildResistorBridgedNetlist(ctx);
  const PASSIVE_TYPES = new Set(['breadboard-half', 'resistor-220']);

  type PinEntry = {
    part: PlacedPart;
    partName: string;
    pinId: string;
    pinIds: string[];
    pinLabel: string;
  };

  const partPriority = (type: string): number => {
    if (type === 'arduino-uno') return 0;
    if (type === 'battery-9v') return 1;
    if (type === 'l9110s-driver' || type === 'relay-1ch') return 2;
    return 3;
  };

  const nets = new Map<string, PinEntry[]>();

  for (const part of parts) {
    if (PASSIVE_TYPES.has(part.type)) continue;
    const def = getPartDefinition(part.type, customParts);
    if (!def) continue;
    const seenBusOnPart = new Set<string>();

    for (const pin of def.pins) {
      // Collapse linked GND pins on Arduino Uno into a single logical entry
      const isUnoGnd =
        part.type === 'arduino-uno' &&
        (pin.id === 'GND1' || pin.id === 'GND2' || pin.id === 'GND3');
      if (isUnoGnd) {
        if (seenBusOnPart.has('uno-gnd')) continue;
        seenBusOnPart.add('uno-gnd');
      } else if (pin.busId) {
        if (seenBusOnPart.has(pin.busId)) continue;
        seenBusOnPart.add(pin.busId);
      }

      const root = bridgedUf.find(pinKey(part.id, pin.id));
      const list = nets.get(root) || [];
      list.push({
        part,
        partName: def.name.split('(')[0].trim() || part.label,
        pinId: pin.id,
        pinIds: isUnoGnd ? ['GND1', 'GND2', 'GND3'] : [pin.id],
        pinLabel: isUnoGnd ? 'GND' : pin.label || pin.id,
      });
      nets.set(root, list);
    }
  }

  const rules: ConnectionRule[] = [];
  const seenRuleKeys = new Set<string>();

  for (const entries of nets.values()) {
    const distinctParts = new Set(entries.map((e) => e.part.id));
    if (distinctParts.size < 2) continue;

    // Sort so power/controller anchors come first
    const sorted = [...entries].sort((a, b) => partPriority(a.part.type) - partPriority(b.part.type));
    const anchor = sorted[0];

    for (let i = 1; i < sorted.length; i++) {
      const other = sorted[i];
      if (other.part.id === anchor.part.id) continue;

      const sigA = `${anchor.part.type}:${anchor.pinIds.join(',')}`;
      const sigB = `${other.part.type}:${other.pinIds.join(',')}`;
      const ruleKey = sigA < sigB ? `${sigA}<->${sigB}` : `${sigB}<->${sigA}`;
      if (seenRuleKeys.has(ruleKey)) continue;
      seenRuleKeys.add(ruleKey);

      const isPower =
        anchor.pinLabel === '5V' ||
        anchor.pinLabel === '3.3V' ||
        anchor.pinLabel === 'GND' ||
        anchor.part.type === 'battery-9v';
      const tag = isPower ? '[전원]' : '[신호]';

      const isLedRule =
        LED_PART_TYPES.includes(anchor.part.type) ||
        LED_PART_TYPES.includes(other.part.type);
      const seriesOhms = computeSeriesResistanceOhms(
        ctx,
        pinKey(anchor.part.id, anchor.pinId),
        pinKey(other.part.id, other.pinId)
      );
      const requiresSeriesResistor =
        isLedRule && seriesOhms !== null && seriesOhms > 0;

      rules.push({
        id: `auto-${rules.length + 1}-${anchor.part.type}-${other.part.type}-${other.pinId}`,
        description: `${tag} ${other.partName}(${other.pinLabel}) ↔ ${anchor.partName}(${anchor.pinLabel})`,
        hint: `${other.partName}의 ${other.pinLabel} 핀을 ${anchor.partName}의 ${anchor.pinLabel} 핀과 연결하세요 (브레드보드·저항 경유 가능).`,
        endpoints: [
          { partType: anchor.part.type, pinIds: anchor.pinIds },
          { partType: other.part.type, pinIds: other.pinIds },
        ],
        ...(requiresSeriesResistor ? { minSeriesResistanceOhms: 100 } : {}),
      });
    }
  }

  // Fallback: if only Arduino Uno + Breadboard are wired (e.g. power rail practice)
  if (rules.length === 0) {
    const uno = parts.find((p) => p.type === 'arduino-uno');
    const bb = parts.find((p) => p.type === 'breadboard-half');
    if (uno && bb) {
      const railPins = ['T_POS_1', 'T_NEG_1', 'B_POS_1', 'B_NEG_1'];
      const has5v = railPins.some((rp) =>
        ctx.uf.connected(pinKey(uno.id, '5V'), pinKey(bb.id, rp))
      );
      const hasGnd = railPins.some((rp) =>
        ctx.uf.connected(pinKey(uno.id, 'GND1'), pinKey(bb.id, rp))
      );
      if (has5v) {
        rules.push({
          id: 'auto-bb-5v',
          description: '[전원] 아두이노 5V → 브레드보드 전원 줄',
          hint: '아두이노 5V 핀에서 브레드보드 가로 전원 줄(+/-)로 점퍼선을 연결하세요.',
          endpoints: [
            { partType: 'arduino-uno', pinIds: ['5V'] },
            { partType: 'breadboard-half', pinIds: railPins },
          ],
        });
      }
      if (hasGnd) {
        rules.push({
          id: 'auto-bb-gnd',
          description: '[전원] 아두이노 GND → 브레드보드 전원 줄',
          hint: '아두이노 GND 핀에서 브레드보드 가로 전원 줄(+/-)로 점퍼선을 연결하세요.',
          endpoints: [
            { partType: 'arduino-uno', pinIds: ['GND1', 'GND2', 'GND3'] },
            { partType: 'breadboard-half', pinIds: railPins },
          ],
        });
      }
    }
  }

  return rules;
}
