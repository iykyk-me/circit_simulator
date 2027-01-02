import {
  CircuitCourse,
  CircuitModule,
  PartDefinition,
  PinGuideItem,
  PinHighlightRef,
  PlacedPart,
  Wire,
} from '../types/circuit';
import { buildDefaultCatalog } from '../data/defaultCourses';
import { getPartDefinition } from '../parts/catalog';
import { extractConnectionRulesFromCircuit } from './netlist';
import {
  ensureFreshTeacherAuth,
  getSupabaseConfig,
  TeacherAuthSession,
} from './supabaseClassroom';
import { isValidStoreId, sanitizePdfUrl, sanitizeSvgMarkup } from './security';

const PUBLIC_COURSE_SELECT = 'id,title,description,module_ids,is_published,updated_at';
const PUBLIC_MODULE_SELECT =
  'id,course_id,is_template,title,subtitle,parts_json,wires_json,pin_guides_json,test_code,guide_pdf_url,hex_filename,hex_content,custom_parts_json,updated_at';

export interface StoreMutationResult {
  ok: boolean;
  mode: 'supabase' | 'local';
  error?: string;
  authExpired?: boolean;
  refreshedSession?: TeacherAuthSession;
}

const COURSES_KEY = 'pico_v2_courses_v1';
const MODULES_KEY = 'pico_v2_modules_v1';

const GUIDE_COLORS = ['#EF4444', '#EAB308', '#3B82F6', '#10B981', '#A855F7', '#F97316', '#14B8A6', '#1E293B'];

function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function loadLocalStore(): { courses: CircuitCourse[]; modules: CircuitModule[] } {
  try {
    const rawCourses = localStorage.getItem(COURSES_KEY);
    const rawModules = localStorage.getItem(MODULES_KEY);
    if (rawCourses && rawModules) {
      const courses = JSON.parse(rawCourses) as CircuitCourse[];
      const modules = JSON.parse(rawModules) as CircuitModule[];
      if (Array.isArray(courses) && Array.isArray(modules) && courses.length > 0) {
        return { courses, modules };
      }
    }
  } catch {
    // fallback to default catalog
  }
  const seeded = buildDefaultCatalog();
  saveLocalStore(seeded.courses, seeded.modules);
  return seeded;
}

export function saveLocalStore(courses: CircuitCourse[], modules: CircuitModule[]) {
  try {
    localStorage.setItem(COURSES_KEY, JSON.stringify(courses));
    localStorage.setItem(MODULES_KEY, JSON.stringify(modules));
  } catch {
    // ignore storage quota errors
  }
}

function rowToCourse(row: Record<string, unknown>): CircuitCourse {
  return {
    id: String(row.id ?? ''),
    title: String(row.title ?? '제목 없음'),
    description: String(row.description ?? ''),
    moduleIds: Array.isArray(row.module_ids) ? row.module_ids.map(String) : [],
    isPublished: row.is_published !== false,
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : undefined,
  };
}

function sanitizeCustomParts(raw: unknown): PartDefinition[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is PartDefinition => Boolean(item && typeof item === 'object' && typeof (item as PartDefinition).type === 'string'))
    .map((part) => ({
      ...part,
      customSvg: part.customSvg ? sanitizeSvgMarkup(part.customSvg) : undefined,
    }));
}

function rowToModule(row: Record<string, unknown>): CircuitModule {
  return {
    id: String(row.id ?? ''),
    courseId: row.course_id ? String(row.course_id) : null,
    isTemplate: Boolean(row.is_template),
    title: String(row.title ?? '모듈'),
    subtitle: String(row.subtitle ?? ''),
    parts: Array.isArray(row.parts_json) ? (row.parts_json as PlacedPart[]) : [],
    wires: Array.isArray(row.wires_json) ? (row.wires_json as Wire[]) : [],
    pinGuides: Array.isArray(row.pin_guides_json) ? (row.pin_guides_json as PinGuideItem[]) : [],
    testCode: String(row.test_code ?? ''),
    guidePdfUrl: sanitizePdfUrl(row.guide_pdf_url ? String(row.guide_pdf_url) : undefined),
    hexFilename: row.hex_filename ? String(row.hex_filename) : undefined,
    hexContent: row.hex_content ? String(row.hex_content) : undefined,
    customParts: sanitizeCustomParts(row.custom_parts_json),
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : undefined,
  };
}

function courseToRow(course: CircuitCourse, ownerEmail: string) {
  return {
    id: course.id,
    title: course.title,
    description: course.description || '',
    module_ids: course.moduleIds,
    is_published: course.isPublished,
    owner_email: ownerEmail,
    updated_at: new Date().toISOString(),
  };
}

function moduleToRow(mod: CircuitModule, ownerEmail: string) {
  return {
    id: mod.id,
    course_id: mod.courseId,
    is_template: mod.isTemplate,
    title: mod.title,
    subtitle: mod.subtitle || '',
    parts_json: mod.parts,
    wires_json: mod.wires,
    pin_guides_json: mod.pinGuides,
    test_code: mod.testCode || '',
    guide_pdf_url: mod.guidePdfUrl || '',
    hex_filename: mod.hexFilename || '',
    hex_content: mod.hexContent || '',
    custom_parts_json: mod.customParts || [],
    owner_email: ownerEmail,
    updated_at: new Date().toISOString(),
  };
}

/**
 * Student catalog fetch: single stateless HTTP GET (no WebSocket, zero join handshake).
 * Falls back cleanly to localStorage / default Smart Farm catalog when Supabase is unset or empty.
 */
export async function fetchPublishedCatalog(): Promise<{
  courses: CircuitCourse[];
  modules: CircuitModule[];
  source: 'supabase' | 'local';
}> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    const local = loadLocalStore();
    return {
      courses: local.courses.filter((c) => c.isPublished),
      modules: local.modules,
      source: 'local',
    };
  }

  try {
    const coursesRes = await fetch(
      `${url}/rest/v1/circuit_courses?select=${PUBLIC_COURSE_SELECT}&is_published=eq.true&order=updated_at.asc`,
      { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } }
    );
    if (!coursesRes.ok) throw new Error(`courses ${coursesRes.status}`);
    const courseRows = (await coursesRes.json()) as Record<string, unknown>[];
    if (!Array.isArray(courseRows) || courseRows.length === 0) {
      const local = loadLocalStore();
      return {
        courses: local.courses.filter((c) => c.isPublished),
        modules: local.modules,
        source: 'local',
      };
    }
    const courses = courseRows.map(rowToCourse);
    const safeIds = courses.map((c) => c.id).filter(isValidStoreId);
    if (safeIds.length === 0) {
      return { courses, modules: [], source: 'supabase' };
    }
    const idList = safeIds.map((id) => encodeURIComponent(id)).join(',');
    const modsRes = await fetch(
      `${url}/rest/v1/circuit_modules?select=${PUBLIC_MODULE_SELECT}&course_id=in.(${idList})`,
      { headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` } }
    );
    if (!modsRes.ok) throw new Error(`modules ${modsRes.status}`);
    const modRows = (await modsRes.json()) as Record<string, unknown>[];
    return {
      courses,
      modules: modRows.map(rowToModule),
      source: 'supabase',
    };
  } catch {
    const local = loadLocalStore();
    return {
      courses: local.courses.filter((c) => c.isPublished),
      modules: local.modules,
      source: 'local',
    };
  }
}

export async function fetchTeacherCatalog(
  auth: TeacherAuthSession | null
): Promise<{
  courses: CircuitCourse[];
  modules: CircuitModule[];
  source: 'supabase' | 'local';
  authExpired?: boolean;
  refreshedSession?: TeacherAuthSession;
}> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured || !auth || auth.mode !== 'supabase' || !auth.accessToken) {
    const local = loadLocalStore();
    return { ...local, source: 'local' };
  }

  const { session: freshAuth, expired } = await ensureFreshTeacherAuth(auth);
  if (expired || !freshAuth?.accessToken) {
    const local = loadLocalStore();
    return { ...local, source: 'local', authExpired: true };
  }

  try {
    const headers = {
      apikey: anonKey,
      Authorization: `Bearer ${freshAuth.accessToken}`,
    };
    const ownerFilter = `owner_email=eq.${encodeURIComponent(freshAuth.email)}`;
    const [cRes, mRes] = await Promise.all([
      fetch(`${url}/rest/v1/circuit_courses?${ownerFilter}&order=updated_at.desc`, { headers }),
      fetch(`${url}/rest/v1/circuit_modules?${ownerFilter}&order=updated_at.asc`, { headers }),
    ]);
    if (cRes.status === 401 || mRes.status === 401) {
      const local = loadLocalStore();
      return { ...local, source: 'local', authExpired: true };
    }
    if (!cRes.ok || !mRes.ok) throw new Error('fetch failed');
    const cRows = (await cRes.json()) as Record<string, unknown>[];
    const mRows = (await mRes.json()) as Record<string, unknown>[];
    if (cRows.length === 0 && mRows.length === 0) {
      const local = loadLocalStore();
      return { ...local, source: 'local', refreshedSession: freshAuth };
    }
    const courses = cRows.map(rowToCourse);
    const modules = mRows.map(rowToModule);
    saveLocalStore(courses, modules);
    return { courses, modules, source: 'supabase', refreshedSession: freshAuth };
  } catch {
    const local = loadLocalStore();
    return { ...local, source: 'local' };
  }
}

export async function saveCourseToStore(
  auth: TeacherAuthSession | null,
  course: CircuitCourse
): Promise<StoreMutationResult> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured || !auth || auth.mode !== 'supabase' || !auth.accessToken) {
    return { ok: true, mode: 'local' };
  }
  const { session: freshAuth, expired } = await ensureFreshTeacherAuth(auth);
  if (expired || !freshAuth?.accessToken) {
    return {
      ok: false,
      mode: 'supabase',
      authExpired: true,
      error: '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.',
    };
  }
  try {
    const res = await fetch(`${url}/rest/v1/circuit_courses?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${freshAuth.accessToken}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(courseToRow(course, freshAuth.email)),
    });
    if (res.status === 401) {
      return {
        ok: false,
        mode: 'supabase',
        authExpired: true,
        error: '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.',
      };
    }
    if (!res.ok) return { ok: false, mode: 'supabase', error: `수업 저장 실패 (${res.status})` };
    return { ok: true, mode: 'supabase', refreshedSession: freshAuth };
  } catch (err) {
    return { ok: false, mode: 'supabase', error: err instanceof Error ? err.message : '네트워크 오류' };
  }
}

export async function deleteCourseFromStore(
  auth: TeacherAuthSession | null,
  courseId: string
): Promise<StoreMutationResult> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured || !auth || auth.mode !== 'supabase' || !auth.accessToken) {
    return { ok: true, mode: 'local' };
  }
  const { session: freshAuth, expired } = await ensureFreshTeacherAuth(auth);
  if (expired || !freshAuth?.accessToken) {
    return {
      ok: false,
      mode: 'supabase',
      authExpired: true,
      error: '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.',
    };
  }
  try {
    const headers = { apikey: anonKey, Authorization: `Bearer ${freshAuth.accessToken}` };
    const mRes = await fetch(
      `${url}/rest/v1/circuit_modules?course_id=eq.${encodeURIComponent(courseId)}`,
      {
        method: 'DELETE',
        headers,
      }
    );
    if (mRes.status === 401) {
      return {
        ok: false,
        mode: 'supabase',
        authExpired: true,
        error: '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.',
      };
    }
    if (!mRes.ok) return { ok: false, mode: 'supabase', error: `수업 모듈 삭제 실패 (${mRes.status})` };
    const res = await fetch(`${url}/rest/v1/circuit_courses?id=eq.${encodeURIComponent(courseId)}`, {
      method: 'DELETE',
      headers,
    });
    if (res.status === 401) {
      return {
        ok: false,
        mode: 'supabase',
        authExpired: true,
        error: '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.',
      };
    }
    if (!res.ok) return { ok: false, mode: 'supabase', error: `수업 삭제 실패 (${res.status})` };
    return { ok: true, mode: 'supabase', refreshedSession: freshAuth };
  } catch (err) {
    return { ok: false, mode: 'supabase', error: err instanceof Error ? err.message : '네트워크 오류' };
  }
}

export async function saveModuleToStore(
  auth: TeacherAuthSession | null,
  mod: CircuitModule
): Promise<StoreMutationResult> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured || !auth || auth.mode !== 'supabase' || !auth.accessToken) {
    return { ok: true, mode: 'local' };
  }
  const { session: freshAuth, expired } = await ensureFreshTeacherAuth(auth);
  if (expired || !freshAuth?.accessToken) {
    return {
      ok: false,
      mode: 'supabase',
      authExpired: true,
      error: '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.',
    };
  }
  const sanitizedMod: CircuitModule = {
    ...mod,
    guidePdfUrl: sanitizePdfUrl(mod.guidePdfUrl),
    customParts: sanitizeCustomParts(mod.customParts),
  };
  try {
    const res = await fetch(`${url}/rest/v1/circuit_modules?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${freshAuth.accessToken}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(moduleToRow(sanitizedMod, freshAuth.email)),
    });
    if (res.status === 401) {
      return {
        ok: false,
        mode: 'supabase',
        authExpired: true,
        error: '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.',
      };
    }
    if (!res.ok) return { ok: false, mode: 'supabase', error: `모듈 저장 실패 (${res.status})` };
    return { ok: true, mode: 'supabase', refreshedSession: freshAuth };
  } catch (err) {
    return { ok: false, mode: 'supabase', error: err instanceof Error ? err.message : '네트워크 오류' };
  }
}

export async function deleteModuleFromStore(
  auth: TeacherAuthSession | null,
  moduleId: string
): Promise<StoreMutationResult> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured || !auth || auth.mode !== 'supabase' || !auth.accessToken) {
    return { ok: true, mode: 'local' };
  }
  const { session: freshAuth, expired } = await ensureFreshTeacherAuth(auth);
  if (expired || !freshAuth?.accessToken) {
    return {
      ok: false,
      mode: 'supabase',
      authExpired: true,
      error: '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.',
    };
  }
  try {
    const res = await fetch(`${url}/rest/v1/circuit_modules?id=eq.${encodeURIComponent(moduleId)}`, {
      method: 'DELETE',
      headers: { apikey: anonKey, Authorization: `Bearer ${freshAuth.accessToken}` },
    });
    if (res.status === 401) {
      return {
        ok: false,
        mode: 'supabase',
        authExpired: true,
        error: '로그인 세션이 만료되었습니다. 다시 로그인해 주세요.',
      };
    }
    if (!res.ok) return { ok: false, mode: 'supabase', error: `모듈 삭제 실패 (${res.status})` };
    return { ok: true, mode: 'supabase', refreshedSession: freshAuth };
  } catch (err) {
    return { ok: false, mode: 'supabase', error: err instanceof Error ? err.message : '네트워크 오류' };
  }
}

/** Saves a course row and each of its owned module rows individually */
export async function saveCourseBundleToStore(
  auth: TeacherAuthSession | null,
  course: CircuitCourse,
  courseModules: CircuitModule[]
): Promise<StoreMutationResult> {
  const { isConfigured } = getSupabaseConfig();
  if (!isConfigured || !auth || auth.mode !== 'supabase' || !auth.accessToken) {
    return { ok: true, mode: 'local' };
  }
  const cRes = await saveCourseToStore(auth, course);
  if (!cRes.ok) return cRes;
  const currentAuth = cRes.refreshedSession || auth;
  for (const mod of courseModules) {
    const mRes = await saveModuleToStore(currentAuth, mod);
    if (!mRes.ok) return mRes;
  }
  return { ok: true, mode: 'supabase', refreshedSession: currentAuth };
}

/** Copy-on-Add: clones a template (or any module) as an independent copy owned by `targetCourseId` */
export function cloneModuleForCourse(source: CircuitModule, targetCourseId: string): CircuitModule {
  return {
    ...deepClone(source),
    id: generateId('mod'),
    courseId: targetCourseId,
    isTemplate: false,
    updatedAt: new Date().toISOString(),
  };
}

/** Saves a snapshot of a course module into the shared template library */
export function cloneModuleAsTemplate(source: CircuitModule, titleOverride?: string): CircuitModule {
  return {
    ...deepClone(source),
    id: generateId('tpl'),
    courseId: null,
    isTemplate: true,
    title: titleOverride?.trim() || source.title.replace(/^\d+\.\s*/, ''),
    updatedAt: new Date().toISOString(),
  };
}

export function cloneCourseWithModules(
  sourceCourse: CircuitCourse,
  sourceModules: CircuitModule[],
  newTitle?: string
): { course: CircuitCourse; modules: CircuitModule[] } {
  const newCourseId = generateId('course');
  const ordered = sourceCourse.moduleIds
    .map((id) => sourceModules.find((m) => m.id === id))
    .filter((m): m is CircuitModule => Boolean(m));
  const clonedModules = ordered.map((m) => cloneModuleForCourse(m, newCourseId));
  const clonedCourse: CircuitCourse = {
    id: newCourseId,
    title: newTitle || `${sourceCourse.title} (사본)`,
    description: sourceCourse.description,
    moduleIds: clonedModules.map((m) => m.id),
    isPublished: false,
    updatedAt: new Date().toISOString(),
  };
  return { course: clonedCourse, modules: clonedModules };
}

function shortPinTag(partType: string, pinId: string, fallback: string): string {
  if (partType === 'arduino-uno') {
    if (pinId.startsWith('GND')) return 'GND';
    return pinId;
  }
  if (partType === 'breadboard-half') {
    if (pinId.startsWith('T_POS')) return '+ 줄';
    if (pinId.startsWith('B_POS')) return '아래 +';
    if (pinId.startsWith('T_NEG')) return '− 줄';
    if (pinId.startsWith('B_NEG')) return '아래 −';
    return pinId;
  }
  if (pinId === 'ANODE') return '(+)';
  if (pinId === 'CATHODE') return '(−)';
  if (pinId === 'POS') return '(+)';
  if (pinId === 'NEG') return '(−)';
  if (pinId === 'AO') return 'A0';
  if (pinId === 'A_IA') return 'A-1A';
  if (pinId === 'A_IB') return 'A-1B';
  if (pinId === 'MA_1') return 'MOTOR A+';
  if (pinId === 'MA_2') return 'MOTOR A−';
  return fallback.replace(/\s*\(.*\)\s*/g, '').trim() || pinId;
}

function wireSignature(w: Wire): string {
  const a = `${w.fromPartId}:${w.fromPinId}`;
  const b = `${w.toPartId}:${w.toPinId}`;
  return a < b ? `${a}<->${b}` : `${b}<->${a}`;
}

/**
 * Automatically builds concise PinGuideItem[] from the current canvas wires & plugged parts.
 * Compares against `prevWires` (if provided) to mark newly added connections as `isNew: true`.
 */
export function extractPinGuidesFromCircuit(
  parts: PlacedPart[],
  wires: Wire[],
  customParts: PartDefinition[] = [],
  prevWires?: Wire[]
): PinGuideItem[] {
  const prevSigs = new Set((prevWires || []).map(wireSignature));
  const partMap = new Map(parts.map((p) => [p.id, p]));
  const guides: PinGuideItem[] = [];

  // 1. Direct wire-based guides (gives 100% accurate wireIds & pin badges for canvas focus!)
  wires.forEach((w, idx) => {
    const pA = partMap.get(w.fromPartId);
    const pB = partMap.get(w.toPartId);
    if (!pA || !pB) return;
    const dA = getPartDefinition(pA.type, customParts);
    const dB = getPartDefinition(pB.type, customParts);
    const pinA = dA?.pins.find((p) => p.id === w.fromPinId);
    const pinB = dB?.pins.find((p) => p.id === w.toPinId);
    const tagA = shortPinTag(pA.type, w.fromPinId, pinA?.label || w.fromPinId);
    const tagB = shortPinTag(pB.type, w.toPinId, pinB?.label || w.toPinId);
    const nameA = pA.label || dA?.name || pA.type;
    const nameB = pB.label || dB?.name || pB.type;
    const color = w.color || GUIDE_COLORS[idx % GUIDE_COLORS.length];
    const isNew = prevWires ? !prevSigs.has(wireSignature(w)) : true;

    const highlightPins: PinHighlightRef[] = [
      { partId: pA.id, pinId: w.fromPinId, tag: tagA, color },
      { partId: pB.id, pinId: w.toPinId, tag: tagB, color },
    ];

    guides.push({
      id: `pg-${idx + 1}-${w.id}`,
      fromLabel: `${nameA} ${tagA}`,
      toLabel: `${nameB} ${tagB}`,
      note: '',
      color,
      isNew,
      wireIds: [w.id],
      highlightPins,
      rule: {
        id: `rule-${w.id}`,
        description: `${nameA} ${tagA} → ${nameB} ${tagB}`,
        hint: `${nameA}의 ${tagA} 핀과 ${nameB}의 ${tagB} 핀을 연결하세요.`,
        endpoints: [
          { partType: pA.type, pinIds: pA.type === 'arduino-uno' && w.fromPinId.startsWith('GND') ? ['GND1', 'GND2', 'GND3'] : [w.fromPinId] },
          { partType: pB.type, pinIds: pB.type === 'arduino-uno' && w.toPinId.startsWith('GND') ? ['GND1', 'GND2', 'GND3'] : [w.toPinId] },
        ],
      },
    });
  });

  // Sort newly added connections first for immediate student visibility
  guides.sort((a, b) => Number(Boolean(b.isNew)) - Number(Boolean(a.isNew)));

  // Fallback if no wires directly matched: derive rules from netlist
  if (guides.length === 0) {
    const rules = extractConnectionRulesFromCircuit(parts, wires, customParts);
    return rules.map((r, i) => ({
      id: `pg-rule-${i + 1}`,
      fromLabel: r.description,
      toLabel: '연결 확인',
      note: r.hint,
      color: GUIDE_COLORS[i % GUIDE_COLORS.length],
      isNew: true,
      rule: r,
    }));
  }

  return guides;
}

export function exportCatalogJson(courses: CircuitCourse[], modules: CircuitModule[]) {
  const payload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    courses,
    modules,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `피코클래스_수업백업_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseCatalogJson(text: string): { courses: CircuitCourse[]; modules: CircuitModule[] } | null {
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.courses) || !Array.isArray(parsed.modules)) return null;

    const courses: CircuitCourse[] = [];
    for (const raw of parsed.courses) {
      if (!raw || typeof raw !== 'object') return null;
      const c = raw as Record<string, unknown>;
      if (
        typeof c.id !== 'string' ||
        !c.id.trim() ||
        typeof c.title !== 'string' ||
        !Array.isArray(c.moduleIds)
      ) {
        return null;
      }
      courses.push({
        id: c.id.trim(),
        title: c.title,
        description: typeof c.description === 'string' ? c.description : '',
        moduleIds: c.moduleIds.map(String),
        isPublished: c.isPublished !== false,
        updatedAt: typeof c.updatedAt === 'string' ? c.updatedAt : undefined,
      });
    }

    const modules: CircuitModule[] = [];
    for (const raw of parsed.modules) {
      if (!raw || typeof raw !== 'object') return null;
      const m = raw as Record<string, unknown>;
      if (
        typeof m.id !== 'string' ||
        !m.id.trim() ||
        typeof m.title !== 'string' ||
        !Array.isArray(m.parts) ||
        !Array.isArray(m.wires)
      ) {
        return null;
      }
      modules.push({
        id: m.id.trim(),
        courseId: typeof m.courseId === 'string' && m.courseId ? m.courseId : null,
        isTemplate: Boolean(m.isTemplate),
        title: m.title,
        subtitle: typeof m.subtitle === 'string' ? m.subtitle : '',
        parts: m.parts as PlacedPart[],
        wires: m.wires as Wire[],
        pinGuides: Array.isArray(m.pinGuides) ? (m.pinGuides as PinGuideItem[]) : [],
        testCode: typeof m.testCode === 'string' ? m.testCode : '',
        guidePdfUrl: sanitizePdfUrl(typeof m.guidePdfUrl === 'string' ? m.guidePdfUrl : undefined),
        hexFilename: typeof m.hexFilename === 'string' && m.hexFilename ? m.hexFilename : undefined,
        hexContent: typeof m.hexContent === 'string' && m.hexContent ? m.hexContent : undefined,
        customParts: sanitizeCustomParts(m.customParts),
        updatedAt: typeof m.updatedAt === 'string' ? m.updatedAt : undefined,
      });
    }

    return { courses, modules };
  } catch {
    return null;
  }
}
