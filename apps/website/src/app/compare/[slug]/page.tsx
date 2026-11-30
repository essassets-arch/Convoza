import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { ArrowRight, CheckCircle2, XCircle } from 'lucide-react';
import {
  COMPETITOR_COMPARISONS,
  getComparisonBySlug,
} from '../../../data/comparisons';
import {
  buildPageMetadata,
  buildFaqJsonLd,
  buildBreadcrumbJsonLd,
} from '../../../lib/seo';

export function generateStaticParams() {
  return COMPETITOR_COMPARISONS.map((c) => ({ slug: c.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const comp = getComparisonBySlug(params.slug);
  if (!comp) {
    return buildPageMetadata({
      title: 'WhatsApp Platform Comparison | CONVOZA',
      description: 'Compare CONVOZA Official WhatsApp Cloud API.',
      path: `/compare/${params.slug}`,
    });
  }
  return buildPageMetadata({
    title: comp.seoTitle,
    description: comp.seoDescription,
    path: `/compare/${comp.slug}`,
    keywords: comp.keywords,
  });
}

export default function CompareDetailPage({ params }: { params: { slug: string } }) {
  const comp = getComparisonBySlug(params.slug);
  if (!comp) notFound();

  const faqJsonLd = buildFaqJsonLd(comp.faqs);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Compare', path: '/compare' },
    { name: `${comp.competitorName} Alternative`, path: `/compare/${comp.slug}` },
  ]);

  return (
    <div className="bg-[#021812] text-white">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <div className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto w-full space-y-16">
        {/* Hero */}
        <div className="space-y-4 max-w-3xl">
          <span className="inline-block text-xs font-bold uppercase tracking-wider text-emerald-300 bg-emerald-950 px-3 py-1 rounded-full border border-emerald-800">
            Estimated Savings: {comp.annualSavingsEstimateInr}
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
            CONVOZA vs {comp.competitorName}:{' '}
            <span className="text-emerald-400">The ₹0 Markup Alternative</span>
          </h1>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            {comp.summaryVerdict}
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              href="/register"
              className="px-6 py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-sm inline-flex items-center gap-2"
            >
              <span>Migrate in 5 Minutes</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/tools/whatsapp-pricing-calculator"
              className="px-5 py-3 rounded-xl bg-emerald-950 hover:bg-emerald-900 border border-emerald-700 text-emerald-300 font-bold text-sm"
            >
              Calculate Exact Savings →
            </Link>
          </div>
        </div>

        {/* Side-by-Side Comparison Matrix */}
        <section className="rounded-3xl bg-[#03221a] border border-emerald-800/70 overflow-hidden shadow-2xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-[#021812] border-b border-emerald-800/70 uppercase text-[11px] font-black tracking-wider">
                <tr>
                  <th className="py-4 px-6 text-slate-400">Capability / Pricing Dimension</th>
                  <th className="py-4 px-6 text-emerald-400">CONVOZA (Official Cloud API)</th>
                  <th className="py-4 px-6 text-slate-400">{comp.competitorName}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-emerald-900/50">
                {comp.matrixRows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-emerald-950/30">
                    <td className="py-4 px-6 font-bold text-white">{row.feature}</td>
                    <td className="py-4 px-6 font-bold text-emerald-300">
                      <span className="inline-flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{row.convoza}</span>
                      </span>
                    </td>
                    <td className="py-4 px-6 text-slate-300">
                      <span className="inline-flex items-center gap-2">
                        <XCircle className="w-4 h-4 text-rose-400/80 shrink-0" />
                        <span>{row.competitor}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Key Advantages */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {comp.painPointsSolved.map((p, i) => (
            <div
              key={i}
              className="p-6 rounded-2xl bg-[#03221a] border border-emerald-800/60 space-y-2"
            >
              <h2 className="text-base font-black text-emerald-300">{p.title}</h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{p.detail}</p>
            </div>
          ))}
        </section>

        {/* FAQs */}
        <section className="space-y-5">
          <h2 className="text-2xl font-black">
            Switching from {comp.competitorName} — Frequently Asked Questions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {comp.faqs.map((f, idx) => (
              <div
                key={idx}
                className="p-6 rounded-2xl bg-[#03221a] border border-emerald-900/70 space-y-2"
              >
                <h3 className="text-sm sm:text-base font-black text-emerald-300">{f.q}</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
