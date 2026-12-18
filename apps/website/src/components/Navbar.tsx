'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { getApiBaseUrl, getDashboardUrl, readCsrfToken } from '../lib/api';

export const Navbar = () => {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggedUser, setLoggedUser] = useState<{
    name?: string;
    email?: string;
    isSuperAdmin?: boolean;
  } | null>(null);
  const [dashboardHref, setDashboardHref] = useState('/dashboard');
  const [adminHref, setAdminHref] = useState('/admin');

  useEffect(() => {
    try {
      const hasSession =
        localStorage.getItem('convoza_session_active') === '1' ||
        Boolean(localStorage.getItem('convoza_user'));
      const rawUser = localStorage.getItem('convoza_user');
      if (hasSession && rawUser) {
        setLoggedUser(JSON.parse(rawUser));
      }
      setDashboardHref(getDashboardUrl());
      if (window.location.port === '3000') {
        setAdminHref(`${window.location.protocol}//${window.location.hostname}:3002/admin`);
      }
    } catch {}
  }, []);

  const handleLogout = async () => {
    try {
      const csrf = readCsrfToken();
      await fetch(`${getApiBaseUrl()}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...(csrf ? { 'x-csrf-token': csrf } : {}),
        },
        body: JSON.stringify({}),
      }).catch(() => {});
    } catch {}
    localStorage.removeItem('convoza_session_active');
    localStorage.removeItem('convoza_access_token');
    localStorage.removeItem('convoza_refresh_token');
    localStorage.removeItem('convoza_user');
    localStorage.removeItem('convoza_org_id');
    localStorage.removeItem('convoza_org_name');
    setLoggedUser(null);
    setMobileMenuOpen(false);
  };

  const navItems = [
    { label: 'About Us', href: '/#about', activePaths: ['/about'] },
    { label: 'Features', href: '/#features', activePaths: ['/features'] },
    {
      label: 'Solutions',
      href: '/#solutions',
      activePaths: ['/whatsapp-automation', '/bulk-messaging', '/shared-inbox', '/templates'],
    },
    { label: 'Pricing', href: '/#pricing', activePaths: ['/pricing'] },
  ];

  const isLoginPage = pathname === '/login';
  const isRegisterPage = pathname === '/register';

  return (
    <header role="banner" className="wa-unified-navbar">
      <div className="wa-unified-navbar-container">
        {/* Left: WA IGNITE Brand Logo (Exact 60px height & position matching /) */}
        <a
          href="/"
          className="inline-flex items-center shrink-0"
          aria-label="WA IGNITE Home"
        >
          <img
            src="/wa-ignite/images/wa-ignite-logo.png"
            width={500}
            height={400}
            alt="WA IGNITE"
            className="wa-unified-brand-logo"
          />
        </a>

        {/* Center: Floating White Pill Nav (Exact 4 links & spacing matching /) */}
        <nav role="navigation" aria-label="Primary navigation" className="wa-unified-nav-pill">
          {navItems.map((item) => {
            const isActive = pathname ? item.activePaths.includes(pathname) : false;
            return (
              <a
                key={item.label}
                href={item.href}
                className={`wa-unified-nav-link${isActive ? ' is-active' : ''}`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Right: Exact Same Auth & CTA Cluster (Never hides or shifts on /login or /register) */}
        <div className="wa-unified-actions">
          {loggedUser ? (
            <>
              {loggedUser.isSuperAdmin && (
                <a href={adminHref} className="wa-unified-admin-btn">
                  Root Admin
                </a>
              )}
              <a href={dashboardHref} className="wa-unified-primary-btn">
                Open Dashboard
              </a>
              <button
                type="button"
                onClick={handleLogout}
                className="wa-unified-signup-btn"
              >
                Sign Out
              </button>
            </>
          ) : (
            <>
              <Link
                href="/login"
                aria-current={isLoginPage ? 'page' : undefined}
                className={`wa-unified-login-link${isLoginPage ? ' is-active' : ''}`}
              >
                Login
              </Link>
              <Link
                href="/register"
                aria-current={isRegisterPage ? 'page' : undefined}
                className={`wa-unified-signup-btn${isRegisterPage ? ' is-active' : ''}`}
              >
                Sign Up
              </Link>
              <a href="/#demo" className="wa-unified-primary-btn">
                Book a Free Demo
              </a>
            </>
          )}
        </div>

        {/* Mobile Hamburger Toggle (<= 991px) */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Toggle Menu'}
          aria-expanded={mobileMenuOpen}
          className="wa-unified-mobile-toggle"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer (Matching Homepage Mobile Menu) */}
      {mobileMenuOpen && (
        <div className="mt-3 max-w-[1320px] mx-auto">
          <div className="rounded-[22px] bg-white border border-[#bfe8cb] shadow-[0_24px_56px_rgba(4,25,14,0.14)] p-4 space-y-1.5">
            {navItems.map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-[15px] font-medium text-[#062415] hover:bg-[#f4fbf6]"
              >
                {item.label}
              </a>
            ))}

            <div className="pt-3 mt-2 border-t border-[#e4f0e8] space-y-2.5">
              {loggedUser ? (
                <>
                  {loggedUser.isSuperAdmin && (
                    <a
                      href={adminHref}
                      onClick={() => setMobileMenuOpen(false)}
                      className="block w-full text-center py-2.5 px-4 rounded-full border border-rose-200 bg-rose-50 text-rose-700 text-sm font-bold"
                    >
                      Root Admin
                    </a>
                  )}
                  <a
                    href={dashboardHref}
                    onClick={() => setMobileMenuOpen(false)}
                    className="wa-unified-primary-btn w-full"
                  >
                    Open Dashboard →
                  </a>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="wa-unified-signup-btn w-full"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`inline-flex items-center justify-center py-2.5 px-3 rounded-full text-sm font-semibold border transition-colors ${
                        isLoginPage
                          ? 'border-[#138a24]/40 bg-[#ebf8ef] text-[#138a24]'
                          : 'border-[#062415]/15 bg-white text-[#062415]'
                      }`}
                    >
                      Login
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setMobileMenuOpen(false)}
                      className={`inline-flex items-center justify-center py-2.5 px-3 rounded-full text-sm font-semibold border transition-colors ${
                        isRegisterPage
                          ? 'border-[#138a24] bg-[#ebf8ef] text-[#138a24]'
                          : 'border-[#138a24]/35 bg-[#ebf8ef]/60 text-[#138a24]'
                      }`}
                    >
                      Sign Up Free
                    </Link>
                  </div>
                  <a
                    href="/#demo"
                    onClick={() => setMobileMenuOpen(false)}
                    className="wa-unified-primary-btn w-full"
                  >
                    Book a Free Demo
                  </a>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
