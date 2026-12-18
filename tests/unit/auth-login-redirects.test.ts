import {
  resolveSafePostLoginPath,
  buildLoginRedirectWithNext,
} from '../../packages/shared-types/src';

describe('CONVOZA Portal Login Redirect Security (CWE-601)', () => {
  const validDashboardShortcuts = [
    '/dashboard',
    '/dashboard/inbox',
    '/dashboard/inbox?phoneNumberId=ph_123&filter=unread',
    '/dashboard/automations',
    '/dashboard/calls',
    '/dashboard/whatsapp',
    '/dashboard/campaigns',
    '/dashboard/sequences',
    '/dashboard/settings?tab=security',
  ];

  test.each(validDashboardShortcuts)(
    'allows valid Customer Workspace shortcut %s on dashboard surface',
    (shortcut) => {
      expect(resolveSafePostLoginPath(shortcut, 'dashboard')).toBe(shortcut);
    }
  );

  const validAdminShortcuts = [
    '/admin',
    '/admin/organizations',
    '/admin/organizations?search=emperor',
    '/admin/users',
    '/admin/whatsapp',
    '/admin/templates',
    '/admin/billing',
    '/admin/system',
    '/admin/audit-logs',
  ];

  test.each(validAdminShortcuts)(
    'allows valid Super Admin shortcut %s on admin surface',
    (shortcut) => {
      expect(resolveSafePostLoginPath(shortcut, 'admin')).toBe(shortcut);
    }
  );

  test('enforces strict surface isolation between dashboard and admin', () => {
    expect(resolveSafePostLoginPath('/admin/organizations', 'dashboard')).toBe('/dashboard');
    expect(resolveSafePostLoginPath('/dashboard/inbox', 'admin')).toBe('/admin');
    expect(resolveSafePostLoginPath('/dashboard-evil', 'dashboard')).toBe('/dashboard');
    expect(resolveSafePostLoginPath('/admin-evil', 'admin')).toBe('/admin');
  });

  test('prevents login redirect loops', () => {
    expect(resolveSafePostLoginPath('/dashboard/login', 'dashboard')).toBe('/dashboard');
    expect(resolveSafePostLoginPath('/dashboard/login?next=/dashboard/inbox', 'dashboard')).toBe(
      '/dashboard'
    );
    expect(resolveSafePostLoginPath('/admin/login', 'admin')).toBe('/admin');
    expect(resolveSafePostLoginPath('/admin/login?next=/admin/users', 'admin')).toBe('/admin');
  });

  const maliciousPayloads = [
    'https://evil.com/dashboard/inbox',
    'http://evil.com',
    '//evil.com/dashboard/inbox',
    '/\\evil.com/dashboard/inbox',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    '/dashboard/../../admin/users',
    '/dashboard/inbox\r\nSet-Cookie: hacked=1',
    '/dashboard/inbox\0',
    'dashboard/inbox',
    `/${'dashboard/'.repeat(60)}`,
    '',
    '   ',
    null,
    undefined,
  ];

  test.each(maliciousPayloads)(
    'rejects malicious or malformed open-redirect payload %p on both surfaces',
    (payload) => {
      expect(resolveSafePostLoginPath(payload as any, 'dashboard')).toBe('/dashboard');
      expect(resolveSafePostLoginPath(payload as any, 'admin')).toBe('/admin');
    }
  );

  test('buildLoginRedirectWithNext preserves deep-link shortcuts and omits root default', () => {
    expect(buildLoginRedirectWithNext('/dashboard', 'dashboard')).toBe('/dashboard/login');
    expect(buildLoginRedirectWithNext('/dashboard/login', 'dashboard')).toBe('/dashboard/login');
    expect(buildLoginRedirectWithNext('/dashboard/inbox', 'dashboard')).toBe(
      '/dashboard/login?next=%2Fdashboard%2Finbox'
    );
    expect(
      buildLoginRedirectWithNext('/dashboard/automations?tab=ai', 'dashboard')
    ).toBe('/dashboard/login?next=%2Fdashboard%2Fautomations%3Ftab%3Dai');
    expect(buildLoginRedirectWithNext('https://evil.com', 'dashboard')).toBe('/dashboard/login');

    expect(buildLoginRedirectWithNext('/admin', 'admin')).toBe('/admin/login');
    expect(buildLoginRedirectWithNext('/admin/audit-logs', 'admin')).toBe(
      '/admin/login?next=%2Fadmin%2Faudit-logs'
    );
    expect(buildLoginRedirectWithNext('/dashboard/inbox', 'admin')).toBe('/admin/login');
  });
});
