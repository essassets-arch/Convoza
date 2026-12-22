import { buildLoginRedirectWithNext } from '@convoza/shared-types';

export function getApiOrigin(): string {
  if (process.env.NEXT_PUBLIC_API_ORIGIN) {
    return process.env.NEXT_PUBLIC_API_ORIGIN.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname, port, origin } = window.location;
    if (port === '3000' || port === '3001' || port === '3002') {
      return `${protocol}//${hostname}:4000`;
    }
    return origin;
  }
  return 'http://localhost:4000';
}

export function getApiBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, '');
  }
  return `${getApiOrigin()}/api/v1`;
}

export function getWebsiteUrl(): string {
  if (process.env.NEXT_PUBLIC_WEBSITE_URL) {
    return process.env.NEXT_PUBLIC_WEBSITE_URL.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname, port, origin } = window.location;
    if (port === '3001' || port === '3002') {
      return `${protocol}//${hostname}:3000`;
    }
    return origin;
  }
  return process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000';
}

export function buildWebsiteLoginRedirectUrl(currentPathWithSearch?: string | null): string {
  const relPath = buildLoginRedirectWithNext(currentPathWithSearch, 'dashboard');
  const websiteOrigin = getWebsiteUrl();
  return websiteOrigin ? `${websiteOrigin}${relPath}` : relPath;
}

export function readCsrfToken(): string {
  if (typeof document === 'undefined') return '';
  const match = document.cookie.match(/(?:^|;\s*)cvz_csrf=([^;]+)/);
  if (match && match[1]) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }
  return sessionStorage.getItem('convoza_csrf') || '';
}

export async function ensureCsrfToken(): Promise<string> {
  const existing = readCsrfToken();
  if (existing) return existing;
  try {
    const res = await fetch(`${getApiBaseUrl()}/auth/csrf`, {
      credentials: 'include',
    });
    const json = await res.json().catch(() => ({}));
    const token = json?.data?.csrfToken || json?.csrfToken || '';
    if (token && typeof window !== 'undefined') {
      sessionStorage.setItem('convoza_csrf', token);
    }
    return token;
  } catch {
    return '';
  }
}

export function persistWorkspaceSessionUiState(params: {
  user: any;
  orgId?: string;
  orgName?: string;
  csrfToken?: string;
}): void {
  if (typeof window === 'undefined') return;
  // Purge any legacy raw JWTs from localStorage
  localStorage.removeItem('convoza_access_token');
  localStorage.removeItem('convoza_refresh_token');
  localStorage.setItem('convoza_session_active', '1');
  if (params.user) {
    localStorage.setItem('convoza_user', JSON.stringify(params.user));
  }
  if (params.orgId) {
    localStorage.setItem('convoza_org_id', params.orgId);
  }
  if (params.orgName) {
    localStorage.setItem('convoza_org_name', params.orgName);
  }
  if (params.csrfToken) {
    sessionStorage.setItem('convoza_csrf', params.csrfToken);
  }
}

export function clearWorkspaceSessionUiState(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem('convoza_session_active');
  localStorage.removeItem('convoza_access_token');
  localStorage.removeItem('convoza_refresh_token');
  localStorage.removeItem('convoza_user');
  sessionStorage.removeItem('convoza_csrf');
}

/**
 * Consumes non-secret orgId/orgName query handoff (and scrubs any legacy URL hash without storing raw tokens).
 */
export function consumeAuthHandoffFromHash(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    localStorage.removeItem('convoza_access_token');
    localStorage.removeItem('convoza_refresh_token');

    const params = new URLSearchParams(window.location.search);
    const orgId = params.get('orgId');
    const orgName = params.get('orgName');
    if (orgId) {
      localStorage.setItem('convoza_org_id', orgId);
      localStorage.setItem('convoza_session_active', '1');
      if (orgName) localStorage.setItem('convoza_org_name', orgName);
      params.delete('orgId');
      params.delete('orgName');
      const nextQs = params.toString();
      window.history.replaceState(
        null,
        '',
        window.location.pathname + (nextQs ? `?${nextQs}` : '')
      );
      return true;
    }

    if (window.location.hash.startsWith('#convoza_auth=')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  } catch {}
  return false;
}

export function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const orgId = typeof window !== 'undefined' ? localStorage.getItem('convoza_org_id') || '' : '';
  const csrf = readCsrfToken();
  return {
    'Content-Type': 'application/json',
    ...(orgId ? { 'x-organization-id': orgId } : {}),
    ...(csrf ? { 'x-csrf-token': csrf } : {}),
    ...(extra || {}),
  };
}

async function sha256HexBrowser(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', bytes);
  const arr = Array.from(new Uint8Array(hashBuffer));
  return arr.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function resolveBotShieldPayload(
  action: 'login' | 'register' | 'forgot_password',
  email?: string,
  turnstileToken?: string
): Promise<Record<string, any>> {
  if (turnstileToken) {
    return { cfTurnstileResponse: turnstileToken };
  }
  try {
    const qs = new URLSearchParams({ action });
    if (email) qs.set('email', email.trim().toLowerCase());
    const res = await fetch(`${getApiBaseUrl()}/auth/bot-challenge?${qs.toString()}`, {
      credentials: 'include',
    });
    const json = await res.json().catch(() => ({}));
    const data = json?.data || json;

    if (action === 'login' && !data?.requiredForLogin) {
      return {};
    }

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

export async function apiFetch<T = any>(path: string, init?: RequestInit): Promise<T> {
  const url = path.startsWith('http')
    ? path
    : `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
  const method = (init?.method || 'GET').toUpperCase();

  let csrf = readCsrfToken();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && !csrf) {
    csrf = await ensureCsrfToken();
  }

  const buildHeaders = () => ({
    ...getAuthHeaders(csrf ? { 'x-csrf-token': csrf } : undefined),
    ...((init?.headers as Record<string, string>) || {}),
  });

  let res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: buildHeaders(),
  });

  // Transparently rotate HttpOnly session cookie via /auth/refresh on 401
  if (res.status === 401 && typeof window !== 'undefined' && !path.includes('/auth/login')) {
    const refreshCsrf = readCsrfToken() || csrf;
    const refreshRes = await fetch(`${getApiBaseUrl()}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(refreshCsrf ? { 'x-csrf-token': refreshCsrf } : {}),
      },
      body: JSON.stringify({}),
    }).catch(() => null);

    if (refreshRes && refreshRes.ok) {
      const refreshJson = await refreshRes.json().catch(() => ({}));
      const nextCsrf = refreshJson?.data?.csrfToken || readCsrfToken();
      if (nextCsrf) {
        csrf = nextCsrf;
        sessionStorage.setItem('convoza_csrf', nextCsrf);
      }
      localStorage.setItem('convoza_session_active', '1');
      res = await fetch(url, {
        ...init,
        credentials: 'include',
        headers: buildHeaders(),
      });
    }

    if (res.status === 401 && !path.includes('/auth/me')) {
      clearWorkspaceSessionUiState();
      const currentTarget = `${window.location.pathname}${window.location.search}`;
      window.location.href = buildWebsiteLoginRedirectUrl(currentTarget);
      const authErr: any = new Error('Your session has ended. Please sign in again.');
      authErr.status = 401;
      throw authErr;
    }
  }

  // Graceful single retry on transient 429 for idempotent GET requests with short Retry-After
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

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    const apiErr: any = new Error(
      json.error?.message || json.message || `Request Error (${res.status})`
    );
    apiErr.status = res.status;
    apiErr.code = json.error?.code;
    throw apiErr;
  }
  return json.data !== undefined ? json.data : json;
}
