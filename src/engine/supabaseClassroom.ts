export function getSupabaseConfig(): { url: string; anonKey: string; isConfigured: boolean } {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
  const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

  const url = envUrl.replace(/\/+$/, '');
  const anonKey = envKey;
  const isConfigured = Boolean(url.startsWith('http') && anonKey.length > 20);
  return { url, anonKey, isConfigured };
}

export interface TeacherAuthSession {
  email: string;
  mode: 'supabase' | 'pin';
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
}

const TEACHER_AUTH_KEY = 'pico_teacher_auth_v1';

export function getSavedTeacherAuth(): TeacherAuthSession | null {
  try {
    const raw = sessionStorage.getItem(TEACHER_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TeacherAuthSession;
    return parsed?.email ? parsed : null;
  } catch {
    return null;
  }
}

export function saveTeacherAuth(session: TeacherAuthSession | null) {
  if (!session) {
    sessionStorage.removeItem(TEACHER_AUTH_KEY);
  } else {
    sessionStorage.setItem(TEACHER_AUTH_KEY, JSON.stringify(session));
  }
}

/**
 * Authenticates an instructor against Supabase Auth (email + password)
 * using zero-dependency REST API (`/auth/v1/token?grant_type=password`).
 */
export async function signInTeacherWithSupabase(
  email: string,
  password: string
): Promise<{ ok: boolean; session?: TeacherAuthSession; error?: string }> {
  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured) {
    return {
      ok: false,
      error: 'Supabase가 아직 연결되지 않았습니다. 아래 [강사 PIN 로그인]을 이용해 주세요.',
    };
  }

  try {
    const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim(), password }),
    });
    const data = await res.json();
    if (!res.ok || !data?.access_token) {
      return {
        ok: false,
        error:
          data?.error_description ||
          data?.msg ||
          '이메일 또는 비밀번호가 올바르지 않습니다. (Supabase Authentication → Users에 등록된 강사 계정으로 로그인하세요)',
      };
    }
    const expiresInSec = Number(data.expires_in);
    const session: TeacherAuthSession = {
      email: data.user?.email || email.trim(),
      mode: 'supabase',
      accessToken: data.access_token,
      refreshToken: typeof data.refresh_token === 'string' ? data.refresh_token : undefined,
      expiresAt:
        Number.isFinite(expiresInSec) && expiresInSec > 0
          ? Date.now() + expiresInSec * 1000
          : undefined,
    };
    saveTeacherAuth(session);
    return { ok: true, session };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '로그인 네트워크 오류',
    };
  }
}

/**
 * Verifies a quick instructor PIN (`VITE_TEACHER_PIN` env var, defaults to "1234" when unset).
 * Used only in local/offline mode when Supabase is not configured.
 */
export function signInTeacherWithPin(
  pin: string
): { ok: boolean; session?: TeacherAuthSession; error?: string } {
  const expected =
    (import.meta.env.VITE_TEACHER_PIN as string | undefined)?.trim() || '1234';
  if (pin.trim() !== expected) {
    return { ok: false, error: '강사 접속 코드(PIN)가 일치하지 않습니다.' };
  }
  const session: TeacherAuthSession = {
    email: '강사님 (PIN 인증)',
    mode: 'pin',
  };
  saveTeacherAuth(session);
  return { ok: true, session };
}

/**
 * Refreshes a Supabase teacher access token automatically when it is within 60s of expiring.
 */
export async function ensureFreshTeacherAuth(
  auth: TeacherAuthSession | null
): Promise<{ session: TeacherAuthSession | null; expired: boolean }> {
  if (!auth) return { session: null, expired: false };
  if (auth.mode !== 'supabase') return { session: auth, expired: false };

  const { url, anonKey, isConfigured } = getSupabaseConfig();
  if (!isConfigured || !auth.accessToken) {
    return { session: auth, expired: false };
  }

  const nearExpiry =
    typeof auth.expiresAt === 'number' && Date.now() + 60_000 >= auth.expiresAt;
  if (!nearExpiry) {
    return { session: auth, expired: false };
  }

  if (!auth.refreshToken) {
    saveTeacherAuth(null);
    return { session: null, expired: true };
  }

  try {
    const res = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ refresh_token: auth.refreshToken }),
    });
    if (!res.ok) {
      saveTeacherAuth(null);
      return { session: null, expired: true };
    }
    const data = await res.json();
    if (!data?.access_token) {
      saveTeacherAuth(null);
      return { session: null, expired: true };
    }
    const expiresInSec = Number(data.expires_in);
    const refreshed: TeacherAuthSession = {
      email: data.user?.email || auth.email,
      mode: 'supabase',
      accessToken: data.access_token,
      refreshToken:
        typeof data.refresh_token === 'string' ? data.refresh_token : auth.refreshToken,
      expiresAt:
        Number.isFinite(expiresInSec) && expiresInSec > 0
          ? Date.now() + expiresInSec * 1000
          : Date.now() + 3600 * 1000,
    };
    saveTeacherAuth(refreshed);
    return { session: refreshed, expired: false };
  } catch {
    return { session: auth, expired: false };
  }
}
