'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  ChevronRight,
  Menu,
  X,
  ArrowRight,
  Send,
  FileSpreadsheet,
  Inbox,
  SlidersHorizontal,
  LayoutDashboard,
  LogOut,
  Bot,
} from 'lucide-react';

export const Navbar = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [solutionsOpen, setSolutionsOpen] = useState(false);
  const [loggedUser, setLoggedUser] = useState<{ name?: string; email?: string; isSuperAdmin?: boolean } | null>(null);
  const [dashboardHref, setDashboardHref] = useState('/dashboard');
  const [adminHref, setAdminHref] = useState('/admin');
  const closeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    try {
      const hasSession =
        localStorage.getItem('convoza_session_active') === '1' ||
        Boolean(localStorage.getItem('convoza_user'));
      const rawUser = localStorage.getItem('convoza_user');
      if (hasSession && rawUser) {
        setLoggedUser(JSON.parse(rawUser));
      }
      if (window.location.port === '3000') {
        setDashboardHref(`${window.location.protocol}//${window.location.hostname}:3001/dashboard`);
        setAdminHref(`${window.location.protocol}//${window.location.hostname}:3002/admin`);
      }
    } catch {}
  }, []);

  const handleLogout = async () => {
    try {
      const base =
        window.location.port === '3000'
          ? `${window.location.protocol}//${window.location.hostname}:4000/api/v1`
          : `${window.location.origin}/api/v1`;
      await fetch(`${base}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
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
  };

  const handleMouseEnter = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
    setSolutionsOpen(true);
  };

  const handleMouseLeave = () => {
    closeTimeoutRef.current = setTimeout(() => {
      setSolutionsOpen(false);
    }, 180);
  };

  const solutions = [
    {
      title: 'WhatsApp Automation',
      desc: 'AI auto-replies, keyword triggers & bot workflows',
      href: '/whatsapp-automation',
      badge: '24/7 AI',
      icon: <Bot className="w-4 h-4 text-[#138a24]" />,
    },
    {
      title: 'Bulk Campaigns',
      desc: 'High-throughput personalized broadcasts & drips',
      href: '/bulk-messaging',
      badge: 'Broadcast',
      icon: <Send className="w-4 h-4 text-[#007d5f]" />,
    },
    {
      title: 'Template Builder',
      desc: 'Interactive buttons, OTPs & rich media templates',
      href: '/templates',
      badge: 'Official',
      icon: <FileSpreadsheet className="w-4 h-4 text-[#138a24]" />,
    },
    {
      title: 'Shared Team Inbox',
      desc: 'Multi-agent live chat, routing & private notes',
      href: '/shared-inbox',
      badge: 'Team CRM',
      icon: <Inbox className="w-4 h-4 text-[#0b4f24]" />,
    },
  ];

  return (
    <nav className="sticky top-0 z-50 bg-[#f4faf6]/95 backdrop-blur-md border-b border-[#062415]/10">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between py-3 gap-4">
          {/* WA IGNITE Logo -> full document nav to homepage */}
          <a href="/" className="inline-flex items-center shrink-0 group" aria-label="WA IGNITE Home">
            <img
              src="/wa-ignite/images/wa-ignite-logo.png"
              width={500}
              height={400}
              alt="WA IGNITE"
              className="h-[52px] sm:h-[56px] w-auto object-contain block group-hover:scale-[1.02] transition-transform"
            />
          </a>

          {/* Desktop Center Floating Pill Nav (Matching WA IGNITE Homepage) */}
          <div className="hidden lg:flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/95 border border-[#062415]/10 shadow-[0_4px_18px_rgba(4,25,14,0.05)]">
            <a
              href="/"
              className="px-3.5 py-1.5 rounded-full text-sm font-medium text-[#062415] hover:text-[#138a24] transition-colors"
            >
              Home
            </a>
            <Link
              href="/features"
              className="px-3.5 py-1.5 rounded-full text-sm font-medium text-[#062415] hover:text-[#138a24] transition-colors"
            >
              Features
            </Link>

            {/* Solutions Dropdown */}
            <div
              className="relative"
              onMouseEnter={handleMouseEnter}
              onMouseLeave={handleMouseLeave}
            >
              <button
                type="button"
                onClick={() => setSolutionsOpen(!solutionsOpen)}
                className="flex items-center gap-1 px-3.5 py-1.5 rounded-full text-sm font-medium text-[#062415] hover:text-[#138a24] transition-colors cursor-pointer"
              >
                <span>Solutions</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#4f6b5b] transition-transform duration-200 ${
                    solutionsOpen ? 'rotate-180 text-[#138a24]' : ''
                  }`}
                />
              </button>

              <div
                className={`absolute top-full left-0 pt-2.5 w-96 transition-all duration-200 transform ${
                  solutionsOpen
                    ? 'opacity-100 translate-y-0 pointer-events-auto visible'
                    : 'opacity-0 -translate-y-2 pointer-events-none invisible'
                }`}
              >
                <div className="bg-white border border-[#bfe8cb] rounded-3xl p-2.5 shadow-[0_24px_60px_rgba(4,25,14,0.14)] space-y-1">
                  {solutions.map((item, sIdx) => (
                    <Link
                      key={sIdx}
                      href={item.href}
                      onClick={() => setSolutionsOpen(false)}
                      className="group/item flex items-start gap-3 p-2.5 rounded-2xl border border-transparent hover:border-[#bfe8cb] hover:bg-[#f4fbf6] transition-all"
                    >
                      <div className="w-9 h-9 rounded-xl bg-[#ebf8ef] border border-[#bfe8cb] flex items-center justify-center shrink-0 mt-0.5">
                        {item.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#062415] text-xs group-hover/item:text-[#138a24] transition-colors">
                            {item.title}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#ebf8ef] text-[#0b4f24] border border-[#bfe8cb] shrink-0">
                            {item.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#4f6b5b] mt-0.5 leading-snug line-clamp-1">
                          {item.desc}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#7c9686] group-hover/item:text-[#138a24] shrink-0 mt-2.5 opacity-0 group-hover/item:opacity-100 transition-opacity" />
                    </Link>
                  ))}

                  <div className="pt-2 mt-1 border-t border-[#e4f0e8] px-2.5 py-1 flex items-center justify-between text-[11px]">
                    <Link
                      href="/features"
                      onClick={() => setSolutionsOpen(false)}
                      className="text-[#138a24] hover:text-[#0b4f24] font-bold inline-flex items-center gap-1.5"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Explore All Features</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                    <span className="text-[#7c9686] text-[10px] font-semibold">WA IGNITE</span>
                  </div>
                </div>
              </div>
            </div>

            <Link
              href="/pricing"
              className="px-3.5 py-1.5 rounded-full text-sm font-medium text-[#062415] hover:text-[#138a24] transition-colors"
            >
              Pricing
            </Link>
            <Link
              href="/integrations"
              className="px-3.5 py-1.5 rounded-full text-sm font-medium text-[#062415] hover:text-[#138a24] transition-colors"
            >
              Integrations
            </Link>
            <Link
              href="/tools"
              className="px-3.5 py-1.5 rounded-full text-sm font-medium text-[#062415] hover:text-[#138a24] transition-colors"
            >
              Free Tools
            </Link>
            <Link
              href="/api-docs"
              className="px-3.5 py-1.5 rounded-full text-sm font-medium text-[#062415] hover:text-[#138a24] transition-colors"
            >
              Docs
            </Link>
            <Link
              href="/contact"
              className="px-3.5 py-1.5 rounded-full text-sm font-medium text-[#062415] hover:text-[#138a24] transition-colors"
            >
              Contact
            </Link>
          </div>

          {/* Right Auth Action Buttons */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            {loggedUser ? (
              <>
                {loggedUser.isSuperAdmin && (
                  <a
                    href={adminHref}
                    className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 px-3 py-2 rounded-full hover:bg-rose-100 transition-colors"
                  >
                    Root Admin
                  </a>
                )}
                <a
                  href={dashboardHref}
                  className="wa-primary-pill-btn inline-flex items-center gap-2 text-sm font-semibold text-white px-4 py-2.5"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>Open Dashboard</span>
                </a>
                <button
                  type="button"
                  onClick={handleLogout}
                  title={`Sign out (${loggedUser.email || ''})`}
                  aria-label="Sign out"
                  className="p-2.5 rounded-full text-[#395244] hover:text-[#062415] bg-white hover:bg-[#ebf8ef] border border-[#d5e5db] transition-colors cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="text-sm font-semibold text-[#062415] hover:text-[#138a24] px-3.5 py-2 rounded-full hover:bg-[#ebf8ef] transition-colors"
                >
                  Login
                </Link>
                <Link
                  href="/register"
                  className="wa-primary-pill-btn inline-flex items-center gap-1.5 text-sm font-semibold text-white px-5 py-2.5"
                >
                  <span>Start Free Trial</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="lg:hidden flex items-center">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="w-11 h-11 rounded-xl border border-[#138a24]/30 bg-white text-[#062415] hover:bg-[#ebf8ef] flex items-center justify-center transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden px-4 pb-4">
          <div className="rounded-[22px] bg-white border border-[#bfe8cb] shadow-[0_24px_56px_rgba(4,25,14,0.16)] p-4 space-y-1.5">
            <a
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-semibold text-[#062415] hover:bg-[#f4fbf6] rounded-xl"
            >
              Home
            </a>
            <Link
              href="/features"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-semibold text-[#062415] hover:bg-[#f4fbf6] rounded-xl"
            >
              Features
            </Link>
            <div className="pl-2 space-y-1 border-l-2 border-[#bfe8cb] my-1.5">
              <div className="text-[10px] font-bold text-[#138a24] uppercase tracking-wider px-3 py-1">
                Solutions
              </div>
              {solutions.map((item, idx) => (
                <Link
                  key={idx}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-between px-3 py-1.5 text-xs font-medium text-[#395244] hover:bg-[#f4fbf6] rounded-xl"
                >
                  <span>{item.title}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#ebf8ef] text-[#0b4f24] border border-[#bfe8cb]">
                    {item.badge}
                  </span>
                </Link>
              ))}
            </div>
            <Link
              href="/pricing"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-semibold text-[#062415] hover:bg-[#f4fbf6] rounded-xl"
            >
              Pricing
            </Link>
            <Link
              href="/integrations"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-semibold text-[#062415] hover:bg-[#f4fbf6] rounded-xl"
            >
              Integrations
            </Link>
            <Link
              href="/tools"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-semibold text-[#062415] hover:bg-[#f4fbf6] rounded-xl"
            >
              Free Tools
            </Link>
            <Link
              href="/api-docs"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-semibold text-[#062415] hover:bg-[#f4fbf6] rounded-xl"
            >
              API Docs
            </Link>
            <Link
              href="/contact"
              onClick={() => setMobileMenuOpen(false)}
              className="block px-3 py-2 text-sm font-semibold text-[#062415] hover:bg-[#f4fbf6] rounded-xl"
            >
              Contact &amp; Support
            </Link>

            <div className="pt-3 mt-2 border-t border-[#e4f0e8] flex flex-col gap-2">
              {loggedUser ? (
                <>
                  <a
                    href={dashboardHref}
                    onClick={() => setMobileMenuOpen(false)}
                    className="wa-primary-pill-btn w-full text-center py-2.5 text-white font-semibold text-sm"
                  >
                    Open Dashboard →
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      handleLogout();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-center py-2.5 text-[#062415] font-semibold text-sm rounded-full bg-white border border-[#d5e5db]"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="text-center py-2.5 text-[#062415] font-semibold text-sm rounded-full bg-white border border-[#d5e5db]"
                  >
                    Login
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="wa-primary-pill-btn text-center py-2.5 text-white font-semibold text-sm"
                  >
                    Sign Up Free
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </nav>
  );
};
