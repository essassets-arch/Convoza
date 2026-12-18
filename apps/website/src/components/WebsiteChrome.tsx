'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { CookieConsentBanner } from './CookieConsentBanner';

const COMPACT_FOOTER_PATHS = new Set(['/login', '/register']);

export const WebsiteChrome: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname();
  const useCompactFooter = pathname ? COMPACT_FOOTER_PATHS.has(pathname) : false;

  if (useCompactFooter) {
    return (
      <>
        <Navbar />
        <main className="flex-1 flex flex-col">{children}</main>
        <CookieConsentBanner />
      </>
    );
  }

  return (
    <>
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
      <CookieConsentBanner />
    </>
  );
};
