import type { Metadata } from 'next';
import { buildPageMetadata } from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Sign In to Workspace | WA IGNITE by Emperor Smart Solutions',
  description:
    'Sign in to your WA IGNITE workspace to manage WhatsApp AI chatbots, bulk broadcasts, shared team inbox, CRM leads, and AI voice calling.',
  path: '/login',
  noIndex: true,
});

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
