'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { CookieConsentBanner } from './CookieConsentBanner';

const STANDALONE_WA_IGNITE_PATHS = new Set(['/login', '/register']);

export const WebsiteChrome: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const pathname = usePathname();
  const isWaIgniteStandalone = pathname ? STANDALONE_WA_IGNITE_PATHS.has(pathname) : false;

  if (isWaIgniteStandalone) {
    return (
      <>
        <main className="flex-1 flex flex-col">{children}</main>
        <CookieConsentBanner />
      </>
    );
  }

  return (
    <>
      <div>
        <Navbar />
        <main>{children}</main>
      </div>
      <Footer />
      <CookieConsentBanner />
    </>
  );
};
