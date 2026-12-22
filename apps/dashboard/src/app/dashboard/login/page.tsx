'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { buildWebsiteLoginRedirectUrl } from '../../../lib/api';

/**
 * Legacy `/dashboard/login` route redirects cleanly to the single canonical
 * WA IGNITE customer login page (`/login`), preserving any safe `?next=` shortcut.
 */
export default function DashboardLoginRedirectPage() {
  const [targetHref, setTargetHref] = useState('/login');

  useEffect(() => {
    const rawNext =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('next')
        : null;
    const destination = buildWebsiteLoginRedirectUrl(rawNext);
    setTargetHref(destination);
    window.location.replace(destination);
  }, []);

  return (
    <div className="min-h-screen bg-[#f4fbf6] dark:bg-[#04190e] flex flex-col items-center justify-center p-6 text-center gap-3">
      <Loader2 className="w-6 h-6 animate-spin text-[#138a24]" />
      <p className="text-sm font-medium text-[#395244] dark:text-[#d5e5db]">
        Redirecting to WA IGNITE sign in...
      </p>
      <a
        href={targetHref}
        className="text-xs font-semibold text-[#138a24] hover:underline"
      >
        Continue to sign in
      </a>
    </div>
  );
}
