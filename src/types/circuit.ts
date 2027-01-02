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
  /** Optional resistance value in Ohms for resistor parts (default 220) */
  resistanceOhms?: number;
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
  /** Optional minimum series resistance (in Ohms) required between the two endpoints */
  minSeriesResistanceOhms?: number;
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

export interface TheorySection {
  id: string;
  title: string;
  body: string;
  tip?: string;
  links?: Array<{ label: string; url: string }>;
}

export interface TheoryMedia {
  id: string;
  title: string;
  kind: 'google-slides' | 'pdf' | 'pptx' | 'youtube' | 'video';
  url: string;
}

export interface RubricCriterion {
  id: string;
  domain: string;
  high: string;
  mid: string;
  low: string;
}

export interface QuizQuestion {
  id: string;
  rubricDomain: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export type ModuleType = 'lesson' | 'mission' | 'free-lab' | 'project';

export interface LessonEnabledBlocks {
  theory?: boolean;
  circuit?: boolean;
  code?: boolean;
  mission?: boolean;
  quiz?: boolean;
}

export interface Lesson {
  id: string;
  courseName?: string;
  /** Whether this lesson is included in today's active student learning flow (default true) */
  enabledInFlow?: boolean;
  /** Semantic category of the module (default: 'lesson') */
  moduleType?: ModuleType;
  /** Per-module visibility toggles for activity blocks (defaults to all enabled unless free-lab) */
  enabledBlocks?: LessonEnabledBlocks;
  /** Optional source lesson ID when derived/forked from an existing module */
  basedOnLessonId?: string;
  /** Optional prompt / design criteria shown in Project modules */
  projectPrompt?: string;
  title: string;
  subtitle: string;
  description: string;
  theory?: TheorySection[];
  theoryMedia?: TheoryMedia[];
  rubricCriteria?: RubricCriterion[];
  quiz?: QuizQuestion[];
  availablePartTypes: string[];
  initialParts: PlacedPart[];
  /** Pre-wired starter circuit given to students at the beginning of the lesson */
  initialWires?: Wire[];
  /** Optional schema version for migrating built-in answer circuits safely */
  answerVersion?: number;
  /** Optional part placements for the answer circuit (e.g. LED/resistor/buzzer plugged into breadboard) */
  answerParts?: PlacedPart[];
  answerWires: Wire[];
  rules: ConnectionRule[];
  exampleCode: string;
}

export type StudioModuleKey = 'theory' | 'check' | 'code' | 'crop' | 'quiz' | 'serial';

/** A specific class session organized by school and date, assembling lessons & activity modules */
export interface ClassSchedule {
  id: string;
  schoolName: string;
  classGroup: string;
  date: string; // YYYY-MM-DD
  roomCode: string;
  memo?: string;
  /** Ordered list of Lesson IDs from the Content Library */
  lessonIds: string[];
  /** Modular activity blocks enabled for this specific class session */
  enabledModules?: StudioModuleKey[];
}

export interface CropResearch {
  cropName: string;
  cropSource: string;
  moistureMin: string;
  moistureMax: string;
}

export interface ProjectReflection {
  learned: string;      // 1. 배운 점 / 알게 된 점
  difficulty: string;   // 2. 어려웠거나 힘들었던 점 / 어떻게 극복했나?
  furtherStudy: string; // 3. 관련해서 더 알아보고 싶은 것
}

/** Extensible crop cultivation environment profile (ready for future temp/humidity/light sensors) */
export interface CropProfile {
  id: string;
  name: string;
  emoji: string;
  soilMoistureMin: number; // %
  soilMoistureMax: number; // %
  tempMinC: number;        // °C (future DHT11 expansion)
  tempMaxC: number;        // °C
  lightPreference: '양지(강광)' | '반양지(중광)' | '반음지(약광)'; // future CdS/Grow-LED expansion
  researchNotes: string;
}

export interface CodeDiagnosticError {
  line: number;
  message: string;
}

export type StepCompletionStatus = 'completed' | 'partial' | 'skipped';

export interface StepRecord {
  lessonId: string;
  lessonTitle: string;
  isMission: boolean;
  status: StepCompletionStatus;
  circuitScore: number;
  passedRules: number;
  totalRules: number;
  hasShortCircuit: boolean;
  codeModified: boolean;
  codePassed: boolean;
  codeNote: string;
  codeSnapshot: string;
  recordedAt: number;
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
  /** Per-part LED relative brightness (0.18 ~ 1.0) derived from series resistance */
  ledBrightness?: Record<string, number>;
  /** Per-part LED overcurrent warning flag (no resistor or < 100Ω in series) */
  ledOvercurrent?: Record<string, boolean>;
  buzzerOn: boolean;
  lcdLines: [string, string];
  serialLogs: Array<{ time: string; text: string }>;
  runtimeError: string | null;
  codeErrors?: CodeDiagnosticError[];
}

// =========================================================================
// 피코 클래스 v2 데이터 모델 (모듈별 독립 DB 저장 + 핵심 핀 연결 가이드)
// =========================================================================

export interface PinHighlightRef {
  partId: string;
  pinId: string;
  /** Short badge label shown right on the canvas (e.g. "D11", "빨강(+)", "5V") */
  tag: string;
  /** Optional hex badge color override */
  color?: string;
}

export interface PinGuideItem {
  id: string;
  fromLabel: string;
  toLabel: string;
  note?: string;
  color: string;
  /** Highlights connections newly added in this step */
  isNew?: boolean;
  /** Wire IDs belonging to this logical connection (for focus highlight/dimming) */
  wireIds?: string[];
  /** Physical pins to emphasize with big colored badges & pulse rings */
  highlightPins?: PinHighlightRef[];
  /** Optional electrical validation rule used in live checks & Practice Mode */
  rule?: ConnectionRule;
}

export interface CircuitModule {
  id: string;
  /** null when stored in the shared template library; set to course id when owned by a course */
  courseId: string | null;
  isTemplate: boolean;
  title: string;
  subtitle: string;
  parts: PlacedPart[];
  wires: Wire[];
  pinGuides: PinGuideItem[];
  testCode: string;
  guidePdfUrl?: string;
  hexFilename?: string;
  hexContent?: string;
  customParts?: PartDefinition[];
  updatedAt?: string;
}

export interface CircuitCourse {
  id: string;
  title: string;
  description: string;
  moduleIds: string[];
  isPublished: boolean;
  updatedAt?: string;
}
