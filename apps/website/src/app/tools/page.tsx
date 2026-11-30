import React from 'react';
import Link from 'next/link';
import { ArrowRight, Sparkles, Wrench } from 'lucide-react';
import { FREE_TOOLS } from '../../data/tools';
import { buildPageMetadata, buildBreadcrumbJsonLd } from '../../lib/seo';

export const metadata = buildPageMetadata({
  title: 'Free WhatsApp Business Marketing & API Tools (2026) | CONVOZA',
  description:
    '100% free WhatsApp Business tools: Meta API Pricing Calculator, Official wa.me Link Generator, Vector QR Code Poster Studio, and Website Floating Chat Widget.',
  path: '/tools',
  keywords: [
    'free whatsapp business tools',
    'whatsapp api pricing calculator',
    'whatsapp qr code generator',
    'whatsapp link generator',
    'free whatsapp website widget',
  ],
});

export default function FreeToolsHubPage() {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Free WhatsApp Tools', path: '/tools' },
  ]);

  return (
    <div className="bg-[#021812] text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <div className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full space-y-14">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-950/90 border border-emerald-700/60 text-emerald-300 text-xs font-bold">
            <Wrench className="w-3.5 h-3.5" />
            <span>100% Free Forever • Zero Login Required • Zero Ads</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
            Free WhatsApp Growth &amp;{' '}
            <span className="text-emerald-400">Cloud API Utilities</span>
          </h1>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Engineered by Emperor Smart Solutions to help D2C brands, agencies, and Indian SMEs estimate Meta Cloud API costs, launch trackable links &amp; QR posters, and capture website visitors on WhatsApp.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {FREE_TOOLS.map((tool) => (
            <Link
              key={tool.slug}
              href={`/tools/${tool.slug}`}
              className="group p-7 rounded-3xl bg-[#03221a] hover:bg-[#042c22] border border-emerald-800/60 hover:border-emerald-500/70 transition-all flex flex-col justify-between space-y-5 shadow-xl"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-950 px-3 py-1 rounded-full border border-emerald-800">
                    {tool.badge}
                  </span>
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                </div>
                <h2 className="text-xl font-black text-white group-hover:text-emerald-300 transition-colors">
                  {tool.name}
                </h2>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {tool.subtitle}
                </p>
              </div>

              <div className="inline-flex items-center gap-2 text-xs font-black text-emerald-400 group-hover:translate-x-1 transition-transform">
                <span>Launch Interactive Tool</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
