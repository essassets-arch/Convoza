import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export function GET() {
  const runtime: Record<string, string> = {};
  const apiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  const dashboardUrl = process.env.NEXT_PUBLIC_DASHBOARD_URL?.trim();
  const adminUrl = process.env.NEXT_PUBLIC_ADMIN_URL?.trim();

  if (apiUrl) runtime.apiBaseUrl = apiUrl.replace(/\/$/, '');
  if (dashboardUrl) runtime.dashboardUrl = dashboardUrl.replace(/\/$/, '');
  if (adminUrl) runtime.adminUrl = adminUrl.replace(/\/$/, '');

  const body = `window.__WA_IGNITE_RUNTIME__ = ${JSON.stringify(runtime)};`;

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'application/javascript; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}
