'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Menu, X } from 'lucide-react';

interface WaIgniteAuthShellProps {
  mode: 'login' | 'register';
  children: React.ReactNode;
}

export const WaIgniteAuthShell: React.FC<WaIgniteAuthShellProps> = ({ mode, children }) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="wa-auth-shell min-h-screen flex flex-col justify-between bg-white text-[#062415] relative overflow-x-hidden">
      {/* Editorial Grid + Soft Radial Mint Glow (Matching WA IGNITE Homepage Hero) */}
      <div className="wa-auth-grid-bg pointer-events-none" aria-hidden="true" />
      <div className="wa-auth-ambient pointer-events-none" aria-hidden="true" />

      {/* Frosted WA IGNITE Sticky Header */}
      <header className="sticky top-0 z-40 w-full bg-[#f4faf6]/95 backdrop-blur-md border-b border-[#062415]/10">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between py-3.5 gap-4">
            {/* Brand Logo -> Full document nav to WA IGNITE homepage */}
            <a
              href="/"
              className="inline-flex items-center shrink-0 transition-transform hover:scale-[1.02]"
              aria-label="WA IGNITE Home"
            >
              <img
                src="/wa-ignite/images/wa-ignite-logo.png"
                width={500}
                height={400}
                alt="WA IGNITE"
                className="h-[52px] sm:h-[58px] w-auto object-contain block"
              />
            </a>

            {/* Center Floating Pill Nav (Desktop) */}
            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-1 px-3 py-2 rounded-full bg-white/95 border border-[#062415]/10 shadow-[0_4px_18px_rgba(4,25,14,0.05)]"
            >
              <a
                href="/#about"
                className="px-4 py-1.5 rounded-full text-[14.5px] font-medium text-[#062415] hover:text-[#138a24] transition-colors"
              >
                About Us
              </a>
              <a
                href="/#features"
                className="px-4 py-1.5 rounded-full text-[14.5px] font-medium text-[#062415] hover:text-[#138a24] transition-colors"
              >
                Features
              </a>
              <a
                href="/#solutions"
                className="px-4 py-1.5 rounded-full text-[14.5px] font-medium text-[#062415] hover:text-[#138a24] transition-colors"
              >
                Solutions
              </a>
              <a
                href="/#pricing"
                className="px-4 py-1.5 rounded-full text-[14.5px] font-medium text-[#062415] hover:text-[#138a24] transition-colors"
              >
                Pricing
              </a>
            </nav>

            {/* Right Auth Switcher Actions (Desktop) */}
            <div className="hidden lg:flex items-center gap-2.5 shrink-0">
              {mode === 'login' ? (
                <>
                  <a
                    href="/"
                    className="px-3.5 py-2.5 rounded-full text-sm font-semibold text-[#395244] hover:text-[#138a24] hover:bg-[#ebf8ef] transition-colors"
                  >
                    Website
                  </a>
                  <Link
                    href="/register"
                    className="wa-primary-pill-btn px-5 py-2.5 text-sm font-semibold text-white inline-flex items-center gap-1.5"
                  >
                    Start Free Trial
                  </Link>
                </>
              ) : (
                <>
                  <a
                    href="/"
                    className="px-3.5 py-2.5 rounded-full text-sm font-semibold text-[#395244] hover:text-[#138a24] hover:bg-[#ebf8ef] transition-colors"
                  >
                    Website
                  </a>
                  <Link
                    href="/login"
                    className="px-4 py-2.5 rounded-full border border-[#138a24]/30 bg-white text-sm font-semibold text-[#062415] hover:border-[#138a24] hover:bg-[#ebf8ef] hover:text-[#138a24] transition-colors"
                  >
                    Sign In
                  </Link>
                </>
              )}
            </div>

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileOpen(!mobileOpen)}
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border border-[#138a24]/30 bg-white text-[#062415] hover:bg-[#ebf8ef] transition-colors cursor-pointer"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden px-4 pb-4">
            <div className="rounded-[22px] bg-white border border-[#bfe8cb] shadow-[0_24px_56px_rgba(4,25,14,0.14)] p-4 space-y-1.5">
              <a
                href="/#about"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-[15px] font-medium text-[#062415] hover:bg-[#f4fbf6]"
              >
                About Us
              </a>
              <a
                href="/#features"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-[15px] font-medium text-[#062415] hover:bg-[#f4fbf6]"
              >
                Features
              </a>
              <a
                href="/#solutions"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-[15px] font-medium text-[#062415] hover:bg-[#f4fbf6]"
              >
                Solutions
              </a>
              <a
                href="/#pricing"
                onClick={() => setMobileOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-[15px] font-medium text-[#062415] hover:bg-[#f4fbf6]"
              >
                Pricing
              </a>
              <div className="pt-3 mt-2 border-t border-[#e4f0e8] grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className={`inline-flex items-center justify-center py-2.5 px-3 rounded-full text-sm font-semibold border transition-colors ${
                    mode === 'login'
                      ? 'border-[#138a24]/40 bg-[#ebf8ef] text-[#138a24]'
                      : 'border-[#062415]/15 bg-white text-[#062415]'
                  }`}
                >
                  Login
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="wa-primary-pill-btn inline-flex items-center justify-center py-2.5 px-3 text-sm font-semibold text-white"
                >
                  Sign Up Free
                </Link>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Page Body */}
      <div className="relative z-10 flex-1 flex flex-col justify-center py-10 sm:py-14 lg:py-16 px-4 sm:px-6 lg:px-8">
        {children}
      </div>

      {/* Compact WA IGNITE Editorial Footer */}
      <footer className="relative z-10 border-t border-[#062415]/10 bg-[#f4fbf6]/85 backdrop-blur-sm">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#4f6b5b]">
          <div className="text-center sm:text-left">
            <span className="font-semibold text-[#062415]">WA IGNITE</span> by Emperor Smart Solutions · © 2026 All Rights Reserved.
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 font-medium">
            <a href="/" className="hover:text-[#138a24] transition-colors">
              Home
            </a>
            <Link href="/privacy" className="hover:text-[#138a24] transition-colors">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-[#138a24] transition-colors">
              Terms
            </Link>
            <Link href="/acceptable-use" className="hover:text-[#138a24] transition-colors">
              Acceptable Use
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
