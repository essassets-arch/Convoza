import type { Metadata } from 'next';
import { buildPageMetadata } from '../../lib/seo';

export const metadata: Metadata = buildPageMetadata({
  title: 'Sign In to Workspace | CONVOZA',
  description:
    'Sign in to your CONVOZA workspace to manage WhatsApp Cloud API campaigns, automated journeys, templates, and your multi-agent shared team inbox.',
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
