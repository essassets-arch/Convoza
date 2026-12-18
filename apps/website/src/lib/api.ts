import { resolveSafePostLoginPath } from '@convoza/shared-types';

export function getApiBaseUrl(): string {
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

export function getDashboardUrl(): string {
  if (process.env.NEXT_PUBLIC_DASHBOARD_URL) {
    return process.env.NEXT_PUBLIC_DASHBOARD_URL.replace(/\/$/, '');
  }
  if (typeof window !== 'undefined') {
    const { protocol, hostname, port, origin } = window.location;
    if (port === '3000') {
      return `${protocol}//${hostname}:3001/dashboard`;
    }
    return `${origin}/dashboard`;
  }
  return '/dashboard';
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

export function buildDashboardRedirectUrl(meta?: {
  orgId?: string;
  orgName?: string;
  nextPath?: string | null;
}): string {
  const safePath = resolveSafePostLoginPath(meta?.nextPath, 'dashboard');
  const base = getDashboardUrl();
  const baseOrigin = base.endsWith('/dashboard')
    ? base.slice(0, -'/dashboard'.length)
    : '';
  const targetUrl = new URL(`${baseOrigin}${safePath}`, 'https://convoza.local');
  if (meta?.orgId) {
    targetUrl.searchParams.set('orgId', meta.orgId);
    if (meta.orgName) targetUrl.searchParams.set('orgName', meta.orgName);
  }
  return baseOrigin
    ? `${baseOrigin}${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`
    : `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`;
}

async function sha256HexBrowser(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const hashBuffer = await window.crypto.subtle.digest('SHA-256', bytes);
  const arr = Array.from(new Uint8Array(hashBuffer));
  return arr.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function resolveBotShieldPayload(
  action: 'login' | 'register' | 'forgot_password' | 'contact',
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
  } catch {
    // Server will enforce appropriate error if required
  }
  return {};
}
