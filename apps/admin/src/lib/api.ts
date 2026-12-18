import { buildLoginRedirectWithNext } from '@convoza/shared-types';

export function getAdminApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname, port, origin } = window.location;
    if (port === '3000' || port === '3001' || port === '3002') {
      return `${protocol}//${hostname}:4000/api/v1`;
    }
    return `${origin}/api/v1`;
  }
  return 'http://localhost:4000/api/v1';
}

export function getUserDashboardUrl(): string {
  if (process.env.NEXT_PUBLIC_DASHBOARD_URL) {
    return process.env.NEXT_PUBLIC_DASHBOARD_URL.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname, port } = window.location;
    if (port === '3002') {
      return `${protocol}//${hostname}:3001/dashboard`;
    }
  }
  return '/dashboard';
}

export function readAdminCsrfToken(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)cvz_csrf=([^;]+)/);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }
  return sessionStorage.getItem('convoza_admin_csrf') || '';
}

async function ensureAdminCsrfToken(): Promise<string> {
  const cur = readAdminCsrfToken();
  if (cur) return cur;
  try {
    const res = await fetch(`${getAdminApiBaseUrl()}/auth/csrf`, {
      credentials: 'include',
    });
    const json = await res.json().catch(() => ({}));
    const token = json?.data?.csrfToken || json?.csrfToken || '';
    if (token && typeof window !== 'undefined') {
      sessionStorage.setItem('convoza_admin_csrf', token);
    }
    return token;
  } catch {
    return '';
  }
}

export function persistAdminSessionUiState(user: any, csrfToken?: string): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('convoza_admin_access_token');
  localStorage.removeItem('convoza_admin_refresh_token');
  localStorage.setItem('convoza_admin_session_active', '1');
  if (user) {
    localStorage.setItem('convoza_admin_user', JSON.stringify(user));
  }
  if (csrfToken) {
    sessionStorage.setItem('convoza_admin_csrf', csrfToken);
  }
}

export function clearAdminSessionUiState(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('convoza_admin_session_active');
  localStorage.removeItem('convoza_admin_access_token');
  localStorage.removeItem('convoza_admin_refresh_token');
  localStorage.removeItem('convoza_admin_user');
  sessionStorage.removeItem('convoza_admin_csrf');
}

async function sha256HexBrowser(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', bytes);
  const arr = Array.from(new Uint8Array(hashBuffer));
  return arr.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function resolveAdminBotShield(email?: string): Promise<Record<string, any>> {
  try {
    const qs = new URLSearchParams({ action: 'login' });
    if (email) qs.set('email', email.trim().toLowerCase());
    const res = await fetch(`${getAdminApiBaseUrl()}/auth/bot-challenge?${qs.toString()}`, {
      credentials: 'include',
    });
    const json = await res.json().catch(() => ({}));
    const data = json?.data || json;
    if (!data?.requiredForLogin) return {};

    if (data?.mode === 'POW' && data?.pow) {
      const pow = data.pow;
      const target = '0'.repeat(Math.max(1, Number(pow.difficulty) || 3));
      let nonce = 0;
      while (nonce < 2_000_000) {
        const candidate = String(nonce);
        const digest = await sha256HexBrowser(`${pow.prefix}:${candidate}`);
        if (digest.startsWith(target)) {
          return {
            powSolution: {
              challengeId: pow.challengeId,
              difficulty: pow.difficulty,
              expiresAtMs: pow.expiresAtMs,
              signature: pow.signature,
              nonce: candidate,
            },
          };
        }
        nonce++;
      }
    }
  } catch {}
  return {};
}

export async function adminLogout(): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const csrf = readAdminCsrfToken() || (await ensureAdminCsrfToken());
    await fetch(`${getAdminApiBaseUrl()}/auth/logout`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'x-auth-surface': 'admin',
        ...(csrf ? { 'x-csrf-token': csrf } : {}),
      },
      body: JSON.stringify({}),
    });
  } catch {
  } finally {
    clearAdminSessionUiState();
  }
}

export async function adminFetch<T = any>(path: string, init?: RequestInit): Promise<T> {
  const url = path.startsWith('http')
    ? path
    : `${getAdminApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  const method = (init?.method || 'GET').toUpperCase();

  let csrf = readAdminCsrfToken();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !csrf) {
    csrf = await ensureAdminCsrfToken();
  }

  const buildHeaders = () => ({
    'Content-Type': 'application/json',
    'x-auth-surface': 'admin',
    ...(csrf ? { 'x-csrf-token': csrf } : {}),
    ...((init?.headers as Record<string, string>) || {}),
  });

  let res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: buildHeaders(),
  });

  if (res.status === 401 && typeof window !== 'undefined' && !path.includes('/auth/login')) {
    const refreshCsrf = readAdminCsrfToken() || csrf;
    const refreshRes = await fetch(`${getAdminApiBaseUrl()}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'x-auth-surface': 'admin',
        ...(refreshCsrf ? { 'x-csrf-token': refreshCsrf } : {}),
      },
      body: JSON.stringify({}),
    }).catch(() => null);

    if (refreshRes && refreshRes.ok) {
      const rj = await refreshRes.json().catch(() => ({}));
      if (rj?.data?.csrfToken) {
        csrf = rj.data.csrfToken;
        sessionStorage.setItem('convoza_admin_csrf', csrf);
      }
      res = await fetch(url, {
        ...init,
        credentials: 'include',
        headers: buildHeaders(),
      });
    }
  }

  if (res.status === 429 && method === 'GET') {
    const retryAfterSec = Number(res.headers.get('Retry-After') || '1');
    if (Number.isFinite(retryAfterSec) && retryAfterSec <= 3) {
      await new Promise((resolve) => setTimeout(resolve, Math.max(400, retryAfterSec * 1000)));
      res = await fetch(url, {
        ...init,
        credentials: 'include',
        headers: buildHeaders(),
      });
    }
  }

  if (res.status === 401 || res.status === 403) {
    if (typeof window !== 'undefined' && !path.includes('/auth/login')) {
      clearAdminSessionUiState();
      const currentTarget = `${window.location.pathname}${window.location.search}`;
      window.location.replace(buildLoginRedirectWithNext(currentTarget, 'admin'));
    }
    const authErr: any = new Error('Super Admin authentication required');
    authErr.status = res.status;
    throw authErr;
  }

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    const apiErr: any = new Error(
      json.error?.message || json.message || `Admin Request Error (${res.status})`
    );
    apiErr.status = res.status;
    apiErr.code = json.error?.code;
    throw apiErr;
  }
  return json.data !== undefined ? json.data : json;
}
