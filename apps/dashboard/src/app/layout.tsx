import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'WA IGNITE Dashboard — WhatsApp Business Automation',
  description: 'WA IGNITE Workspace by Emperor Smart Solutions',
  icons: {
    icon: [
      { url: '/wa-ignite/images/wa-ignite-favicon-32.png', sizes: '32x32', type: 'image/png' },
      { url: '/wa-ignite/images/wa-ignite-favicon-64.png', sizes: '64x64', type: 'image/png' },
    ],
    apple: [
      { url: '/wa-ignite/images/wa-ignite-apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
    shortcut: '/wa-ignite/images/wa-ignite-favicon-32.png',
  },
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('convoza_theme');
    var theme = stored === 'dark' ? 'dark' : 'light';
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    document.documentElement.style.colorScheme = theme;
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased min-h-screen bg-[#f4fbf6] dark:bg-[#04190e] text-[#062415] dark:text-[#eef8f1] font-sans">
        {children}
      </body>
    </html>
  );
}
