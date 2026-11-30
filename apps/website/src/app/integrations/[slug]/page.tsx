import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { ArrowRight, Zap, Code2 } from 'lucide-react';
import {
  INTEGRATION_GUIDES,
  getIntegrationBySlug,
} from '../../../data/integrations';
import {
  buildPageMetadata,
  buildFaqJsonLd,
  buildBreadcrumbJsonLd,
} from '../../../lib/seo';

export function generateStaticParams() {
  return INTEGRATION_GUIDES.map((i) => ({ slug: i.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const integ = getIntegrationBySlug(params.slug);
  if (!integ) {
    return buildPageMetadata({
      title: 'WhatsApp Integration | CONVOZA',
      description: 'Official Meta WhatsApp Cloud API integration by CONVOZA.',
      path: `/integrations/${params.slug}`,
    });
  }
  return buildPageMetadata({
    title: integ.seoTitle,
    description: integ.seoDescription,
    path: `/integrations/${integ.slug}`,
    keywords: integ.keywords,
  });
}

export default function IntegrationDetailPage({ params }: { params: { slug: string } }) {
  const integ = getIntegrationBySlug(params.slug);
  if (!integ) notFound();

  const faqJsonLd = buildFaqJsonLd(integ.faqs);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Integrations', path: '/integrations' },
    { name: integ.name, path: `/integrations/${integ.slug}` },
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
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-300 bg-emerald-950 px-3 py-1 rounded-full border border-emerald-800">
              {integ.badge}
            </span>
            <span className="text-xs font-mono text-slate-400">
              Setup time: {integ.setupMinutes}
            </span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
            {integ.name} + <span className="text-emerald-400">WhatsApp Cloud API</span>
          </h1>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            {integ.heroSummary}
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              href="/register"
              className="px-6 py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-sm inline-flex items-center gap-2"
            >
              <span>Connect {integ.name} Now</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/api-docs"
              className="px-5 py-3 rounded-xl bg-emerald-950 hover:bg-emerald-900 border border-emerald-700 text-emerald-300 font-bold text-sm"
            >
              Read Webhook Docs →
            </Link>
          </div>
        </div>

        {/* Automated Trigger -> Action Recipes */}
        <section className="space-y-5">
          <h2 className="text-2xl font-black">Automated Trigger → WhatsApp Workflows</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {integ.useCases.map((u, idx) => (
              <div
                key={idx}
                className="p-6 rounded-3xl bg-[#03221a] border border-emerald-800/70 space-y-3"
              >
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
                  <Zap className="w-3.5 h-3.5" />
                  <span>WHEN: {u.trigger}</span>
                </div>
                <h3 className="text-base font-black text-white">{u.whatsappAction}</h3>
                <p className="text-xs text-emerald-300 font-semibold">
                  Impact: {u.businessImpact}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Sample Webhook Payload */}
        <section className="p-6 sm:p-8 rounded-3xl bg-[#03221a] border border-emerald-800/70 space-y-3">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <Code2 className="w-4 h-4" />
            <span>Sample {integ.name} Webhook Payload Accepted by CONVOZA</span>
          </div>
          <pre className="p-4 rounded-2xl bg-slate-950 border border-emerald-900 font-mono text-xs text-emerald-300 overflow-x-auto">
            {integ.sampleWebhookJson}
          </pre>
        </section>

        {/* FAQs */}
        <section className="space-y-5">
          <h2 className="text-2xl font-black">Frequently Asked Questions</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {integ.faqs.map((f, idx) => (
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
