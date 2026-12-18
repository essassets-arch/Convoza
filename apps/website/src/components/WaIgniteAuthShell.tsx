'use client';

import React from 'react';
import Link from 'next/link';

interface WaIgniteAuthShellProps {
  mode: 'login' | 'register';
  children: React.ReactNode;
}

export const WaIgniteAuthShell: React.FC<WaIgniteAuthShellProps> = ({ children }) => {
  return (
    <div className="wa-auth-shell flex-1 flex flex-col justify-between bg-white text-[#062415] relative overflow-x-hidden">
      {/* Editorial Grid + Soft Radial Mint Glow (Matching WA IGNITE Homepage Hero) */}
      <div className="wa-auth-grid-bg pointer-events-none" aria-hidden="true" />
      <div className="wa-auth-ambient pointer-events-none" aria-hidden="true" />

      {/* Page Body */}
      <div className="relative z-10 flex-1 flex flex-col justify-center py-10 sm:py-14 lg:py-16 px-4 sm:px-6 lg:px-8">
        {children}
      </div>

      {/* Compact WA IGNITE Editorial Footer */}
      <footer className="relative z-10 border-t border-[#062415]/10 bg-[#f4fbf6]/85 backdrop-blur-sm">
        <div className="max-w-[1320px] mx-auto px-[clamp(20px,4vw,48px)] py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#4f6b5b]">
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
