'use client';

import React, { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { buildLoginRedirectWithNext } from '@convoza/shared-types';
import { Sidebar } from '../../components/Sidebar';
import { TopNav } from '../../components/TopNav';
import {
  apiFetch,
  clearWorkspaceSessionUiState,
  consumeAuthHandoffFromHash,
  persistWorkspaceSessionUiState,
} from '../../lib/api';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [sessionRetryError, setSessionRetryError] = useState<string | null>(null);
  const authVerifiedRef = useRef(false);

  useEffect(() => {
    consumeAuthHandoffFromHash();
    if (pathname === '/dashboard/login') {
      authVerifiedRef.current = false;
      setSessionRetryError(null);
      setAuthChecked(true);
      return;
    }

    if (authVerifiedRef.current) {
      setAuthChecked(true);
      return;
    }

    let cancelled = false;
    apiFetch<any>('/auth/me')
      .then((me) => {
        if (cancelled) return;
        if (!me?.id) {
          authVerifiedRef.current = false;
          clearWorkspaceSessionUiState();
          const currentTarget = `${window.location.pathname}${window.location.search}`;
          window.location.replace(buildLoginRedirectWithNext(currentTarget, 'dashboard'));
          return;
        }
        const storedOrgId = localStorage.getItem('convoza_org_id') || '';
        const memberships: any[] = Array.isArray(me.memberships) ? me.memberships : [];
        const activeMem =
          memberships.find((m) => m.organization?.id === storedOrgId) || memberships[0];

        persistWorkspaceSessionUiState({
          user: {
            id: me.id,
            name: me.name,
            email: me.email,
            isSuperAdmin: me.isSuperAdmin,
            twoFactorEnabled: me.twoFactorEnabled,
          },
          orgId: activeMem?.organization?.id,
          orgName: activeMem?.organization?.name,
        });
        authVerifiedRef.current = true;
        setSessionRetryError(null);
        setAuthChecked(true);
      })
      .catch((err: any) => {
        if (cancelled) return;
        const status = Number(err?.status || 0);
        if (status === 401 || status === 403) {
          authVerifiedRef.current = false;
          clearWorkspaceSessionUiState();
          const currentTarget = `${window.location.pathname}${window.location.search}`;
          window.location.replace(buildLoginRedirectWithNext(currentTarget, 'dashboard'));
          return;
        }
        // Transient 429 / 5xx / network hiccup — do NOT clear session or auto-logout
        if (typeof window !== 'undefined' && localStorage.getItem('convoza_session_active') === '1') {
          setAuthChecked(true);
          return;
        }
        setSessionRetryError(err?.message || 'Unable to verify your session right now.');
      });

    return () => {
      cancelled = true;
    };
  }, [pathname]);

  if (pathname === '/dashboard/login') {
    return <>{children}</>;
  }

  if (sessionRetryError && !authChecked) {
    return (
      <div className="min-h-screen bg-[#f4fbf6] dark:bg-[#04190e] flex flex-col items-center justify-center p-6 text-center gap-4">
        <p className="text-sm font-semibold text-[#395244] dark:text-[#d5e5db] max-w-md">
          {sessionRetryError}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="wa-primary-pill-btn px-5 py-2.5 text-white text-xs font-semibold cursor-pointer"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  if (!authChecked) {
    return <div className="min-h-screen bg-[#f4fbf6] dark:bg-[#04190e]" />;
  }

  return (
    <div className="flex h-screen bg-[#f4fbf6] dark:bg-[#04190e] text-[#062415] dark:text-[#eef8f1] overflow-hidden font-sans">
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <TopNav onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />
        <main className="flex-1 overflow-y-auto p-3 sm:p-5 md:p-8">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
