import React from 'react';
import Link from 'next/link';
import { ArrowRight, Scale } from 'lucide-react';
import { COMPETITOR_COMPARISONS } from '../../data/comparisons';
import { buildPageMetadata, buildBreadcrumbJsonLd } from '../../lib/seo';

export const metadata = buildPageMetadata({
  title: 'CONVOZA vs Wati, AiSensy, Interakt, Gallabox & Respond.io (2026)',
  description:
    'Honest side-by-side comparisons of CONVOZA vs Wati, AiSensy, Interakt, Gallabox, DoubleTick, Gupshup, Respond.io, and SleekFlow on ₹0 Meta markup, AI, and Voice Calling.',
  path: '/compare',
  keywords: [
    'whatsapp api provider comparison india',
    'wati vs aisensy vs interakt vs convoza',
    'zero markup whatsapp bsp india',
  ],
});

export default function CompareHubPage() {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Compare WhatsApp Platforms', path: '/compare' },
  ]);

  return (
    <div className="bg-[#021812] text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <div className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full space-y-14">
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-950 border border-emerald-700/60 text-emerald-300 text-xs font-bold">
            <Scale className="w-3.5 h-3.5" />
            <span>2026 Transparent Pricing &amp; Feature Battlecards</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
            Why High-Growth Brands Switch to <span className="text-emerald-400">CONVOZA</span>
          </h1>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Stop paying 15%–25% per-message markups, per-ticket AI chatbot surcharges, and USD seat inflation. Compare CONVOZA side by side against every major WhatsApp BSP.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {COMPETITOR_COMPARISONS.map((comp) => (
            <Link
              key={comp.slug}
              href={`/compare/${comp.slug}`}
              className="group p-6 rounded-3xl bg-[#03221a] hover:bg-[#042c22] border border-emerald-800/60 hover:border-emerald-500/70 transition-all flex flex-col justify-between space-y-4 shadow-xl"
            >
              <div className="space-y-2.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-950 px-2.5 py-1 rounded-full border border-emerald-800">
                  Save {comp.annualSavingsEstimateInr}
                </span>
                <h2 className="text-lg font-black text-white group-hover:text-emerald-300">
                  CONVOZA vs {comp.competitorName}
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed">{comp.tagline}</p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-400 group-hover:translate-x-1 transition-transform">
                <span>Read Comparison</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
