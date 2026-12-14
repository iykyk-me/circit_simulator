export type PinRole =
  | 'power'
  | 'gnd'
  | 'digital'
  | 'analog'
  | 'signal'
  | 'relay_com'
  | 'relay_no'
  | 'relay_nc'
  | 'motor'
  | 'i2c_sda'
  | 'i2c_scl'
  | 'breadboard'
  | 'generic';

export interface PartPin {
  id: string;
  label: string;
  x: number;
  y: number;
  role: PinRole;
  /** Internal electrical bus ID within the same part (e.g. breadboard strips, linked GND pins) */
  busId?: string;
}

export type PartCategory = 'board' | 'sensor' | 'actuator' | 'power' | 'basic' | 'fritzing';

export interface PartDefinition {
  type: string;
  name: string;
  englishName: string;
  category: PartCategory;
  description: string;
  width: number;
  height: number;
  pins: PartPin[];
  /** Raw SVG string when imported from a real Fritzing .fzpz file */
  customSvg?: string;
  isFritzingImported?: boolean;
  /** Quantity included in the Funkit Smart Farm Kit */
  kitQty?: number;
}

export interface PlacedPart {
  id: string;
  type: string;
  label: string;
  x: number;
  y: number;
  /** Clockwise rotation in degrees (0, 90, 180, 270) */
  rotation?: number;
  /** Horizontal mirror flip to swap left/right pins */
  flipX?: boolean;
  /** Per-part visual scale (default 1.0, range 0.6 ~ 2.0) */
  scale?: number;
}

export interface Wire {
  id: string;
  fromPartId: string;
  fromPinId: string;
  toPartId: string;
  toPinId: string;
  color: string;
  /** Optional custom midpoint coordinate when the user drags the wire */
  midX?: number;
  midY?: number;
}

export interface RuleEndpoint {
  partType: string;
  /** Any of these pin IDs on the part satisfy the endpoint (e.g. ['GND1', 'GND2', 'GND3']) */
  pinIds: string[];
}

export interface ConnectionRule {
  id: string;
  description: string;
  hint: string;
  endpoints: [RuleEndpoint, RuleEndpoint];
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning' | 'success';
  title: string;
  detail: string;
}

export interface ValidationResult {
  isValid: boolean;
  score: number;
  totalRules: number;
  passedRules: number;
  hasShortCircuit: boolean;
  issues: ValidationIssue[];
  ruleStatuses: Array<{
    rule: ConnectionRule;
    passed: boolean;
  }>;
}

export interface Lesson {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  availablePartTypes: string[];
  initialParts: PlacedPart[];
  /** Pre-wired starter circuit given to students at the beginning of the lesson */
  initialWires?: Wire[];
  answerWires: Wire[];
  rules: ConnectionRule[];
  exampleCode: string;
}

export interface SimulationState {
  isRunning: boolean;
  /** 0 (완전 건조) ~ 100 (완전 습함) */
  soilMoisturePercent: number;
  /** 0 ~ 1023 analog value derived from moisture (typical YL-69: dry ~950, wet ~250) */
  soilAnalogRaw: number;
  /** Temperature in Celsius for DHT11 */
  temperatureC: number;
  /** Air humidity % for DHT11 */
  airHumidityPercent: number;
  /** Digital pin output values from Arduino (D0..D13) */
  digitalOutputs: Record<string, boolean>;
  /** Pin modes set by pinMode() */
  pinModes: Record<string, 'INPUT' | 'OUTPUT' | 'INPUT_PULLUP'>;
  /** Computed live hardware states from netlist + Arduino outputs */
  relayActive: boolean;
  pumpRunning: boolean;
  ledOn: boolean;
  /** Per-part LED on/off state keyed by PlacedPart.id */
  ledStates: Record<string, boolean>;
  buzzerOn: boolean;
  lcdLines: [string, string];
  serialLogs: Array<{ time: string; text: string }>;
  runtimeError: string | null;
}
