'use client';

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { buildLoginRedirectWithNext } from '@convoza/shared-types';
import { AdminSidebar } from '../../components/AdminSidebar';
import { ThemeToggle } from '../../components/ThemeToggle';
import { ExternalLink, Menu, LogOut, Loader2 } from 'lucide-react';
import { adminFetch, adminLogout, getUserDashboardUrl } from '../../lib/api';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [verifiedAdmin, setVerifiedAdmin] = useState<{ email: string; name: string } | null>(null);
  const [sessionRetryError, setSessionRetryError] = useState<string | null>(null);
  const [dashboardUrl, setDashboardUrl] = useState('/dashboard');
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    setDashboardUrl(getUserDashboardUrl());

    if (pathname === '/admin/login') {
      setVerifiedAdmin(null);
      setSessionRetryError(null);
      return;
    }

    if (verifiedAdmin) {
      return;
    }

    let cancelled = false;
    adminFetch('/auth/me')
      .then((me) => {
        if (cancelled) return;
        if (!me?.isSuperAdmin) {
          localStorage.removeItem('convoza_admin_session_active');
          localStorage.removeItem('convoza_admin_user');
          const currentTarget = `${window.location.pathname}${window.location.search}`;
          window.location.replace(buildLoginRedirectWithNext(currentTarget, 'admin'));
          return;
        }
        localStorage.setItem('convoza_admin_session_active', '1');
        setSessionRetryError(null);
        setVerifiedAdmin({ email: me.email, name: me.name });
      })
      .catch((err: any) => {
        if (cancelled) return;
        const status = Number(err?.status || 0);
        if (status === 401 || status === 403) {
          const currentTarget = `${window.location.pathname}${window.location.search}`;
          window.location.replace(buildLoginRedirectWithNext(currentTarget, 'admin'));
          return;
        }
        setSessionRetryError(err?.message || 'Unable to verify administrator session right now.');
      });

    return () => {
      cancelled = true;
    };
  }, [pathname, verifiedAdmin]);

  if (pathname === '/admin/login') {
    return <>{children}</>;
  }

  if (!verifiedAdmin && sessionRetryError) {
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

  if (!verifiedAdmin) {
    return (
      <div className="min-h-screen bg-[#f4fbf6] dark:bg-[#04190e] flex items-center justify-center text-[#4f6b5b] dark:text-[#b7cebf] text-xs gap-2 font-semibold">
        <Loader2 className="w-4 h-4 animate-spin text-[#138a24] dark:text-[#6ce000]" />
        <span>Verifying Super Administrator session...</span>
      </div>
    );
  }

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    await adminLogout();
    window.location.href = '/admin/login';
  };

  return (
    <div className="flex h-screen bg-[#f4fbf6] dark:bg-[#04190e] overflow-hidden font-sans">
      <AdminSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top App Header */}
        <header className="h-16 bg-[#f4faf6]/95 dark:bg-[#062415]/95 backdrop-blur-md border-b border-[#d5e5db] dark:border-[#bfe8cb]/15 px-3 sm:px-6 flex items-center justify-between shrink-0 shadow-xs z-20">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="lg:hidden p-2 rounded-xl text-[#062415] dark:text-[#d5e5db] hover:bg-[#ebf8ef] dark:hover:bg-[#0b331d] transition-colors focus:outline-none"
              aria-label="Toggle admin navigation drawer"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#138a24] dark:bg-[#6ce000] animate-pulse shrink-0" />
              <span className="text-xs font-extrabold text-[#062415] dark:text-white uppercase tracking-wider truncate max-w-[140px] sm:max-w-none">
                WA IGNITE Control Plane
              </span>
            </div>

            <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-bold text-[#0b4f24] dark:text-[#b7f578] bg-[#ebf8ef] dark:bg-[#138a24]/25 px-3 py-0.5 rounded-full border border-[#bfe8cb] dark:border-[#6ce000]/30">
              <span className="w-1.5 h-1.5 rounded-full bg-[#138a24] dark:bg-[#6ce000]" />
              Emperor Smart Solutions • Root Control
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <ThemeToggle />

            <a
              href={dashboardUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden sm:flex items-center gap-1.5 text-xs text-[#062415] dark:text-[#d5e5db] hover:text-[#138a24] dark:hover:text-[#6ce000] font-bold px-3 py-1.5 rounded-full border border-[#bfe8cb] dark:border-[#bfe8cb]/20 bg-white dark:bg-[#0b331d]/70 hover:bg-[#ebf8ef] dark:hover:bg-[#0b331d] transition-colors shadow-xs"
            >
              <span>Open User Dashboard</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#7c9686]" />
            </a>

            <div className="flex items-center gap-2 sm:gap-2.5 bg-[#04190e] dark:bg-[#0b331d] text-white px-2.5 sm:px-3.5 py-1.5 rounded-full border border-[#6ce000]/25 shadow-xs">
              <div className="w-6 h-6 rounded-full bg-[#138a24] flex items-center justify-center font-bold text-[10px] text-white shrink-0">
                SA
              </div>
              <div className="text-left hidden md:block">
                <div className="text-xs font-extrabold leading-tight text-white">
                  {verifiedAdmin.email}
                </div>
                <div className="text-[9px] text-[#b7f578] font-bold uppercase tracking-wider">
                  Super Admin
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              title="Sign out of Root Console"
              className="p-2 rounded-full border border-[#d5e5db] dark:border-[#bfe8cb]/20 text-[#395244] dark:text-[#b7cebf] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors disabled:opacity-50"
            >
              {loggingOut ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogOut className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-5 md:p-8 bg-[#f4fbf6] dark:bg-[#04190e]">
          <div className="max-w-7xl mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
