'use client';

import React, { useState, useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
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
          window.location.replace('/dashboard/login');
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
          window.location.replace('/dashboard/login');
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
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center p-6 text-center gap-4">
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 max-w-md">
          {sessionRetryError}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  if (!authChecked) {
    return <div className="min-h-screen bg-slate-50 dark:bg-slate-950" />;
  }

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden font-sans">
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
