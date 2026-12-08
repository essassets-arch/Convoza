import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { InteractiveToolWidget } from '../../../components/InteractiveToolWidget';
import { FREE_TOOLS, getToolBySlug } from '../../../data/tools';
import {
  buildPageMetadata,
  buildFaqJsonLd,
  buildBreadcrumbJsonLd,
} from '../../../lib/seo';

export function generateStaticParams() {
  return FREE_TOOLS.map((t) => ({ slug: t.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const tool = getToolBySlug(params.slug);
  if (!tool) {
    return buildPageMetadata({
      title: 'Free WhatsApp Tool | CONVOZA',
      description: 'Free WhatsApp Business utility by CONVOZA.',
      path: `/tools/${params.slug}`,
    });
  }
  return buildPageMetadata({
    title: tool.seoTitle,
    description: tool.seoDescription,
    path: `/tools/${tool.slug}`,
    keywords: tool.keywords,
  });
}

export default function FreeToolDetailPage({ params }: { params: { slug: string } }) {
  const tool = getToolBySlug(params.slug);
  if (!tool) notFound();

  const faqJsonLd = buildFaqJsonLd(tool.faqs);
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Free Tools', path: '/tools' },
    { name: tool.shortName, path: `/tools/${tool.slug}` },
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

      <div className="py-14 sm:py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full space-y-16">
        {/* Hero */}
        <div className="max-w-3xl space-y-4">
          <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">
            {tool.heroEyebrow}
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
            {tool.h1} <span className="text-emerald-400">{tool.h1Highlight}</span>
          </h1>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">{tool.subtitle}</p>
        </div>

        {/* Live Interactive Widget */}
        <InteractiveToolWidget slug={tool.slug} />

        {/* How It Works */}
        <section className="space-y-6">
          <h2 className="text-2xl font-black">How It Works in 3 Steps</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {tool.howItWorks.map((step) => (
              <div
                key={step.step}
                className="p-6 rounded-2xl bg-[#03221a] border border-emerald-900/70 space-y-2"
              >
                <span className="text-xs font-mono font-black text-emerald-400">
                  STEP {step.step}
                </span>
                <h3 className="text-base font-black text-white">{step.title}</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQs */}
        <section className="space-y-6">
          <h2 className="text-2xl font-black">Frequently Asked Questions</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {tool.faqs.map((f, idx) => (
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

        {/* Bottom Conversion Banner */}
        <section className="p-8 sm:p-10 rounded-3xl bg-gradient-to-r from-emerald-950 via-[#042c22] to-emerald-950 border border-emerald-600/40 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
              <CheckCircle2 className="w-4 h-4" />
              <span>Official Meta WhatsApp Business Platform • ₹0.00 Message Markup</span>
            </div>
            <h2 className="text-2xl font-black text-white">
              Ready to Automate Replies, Broadcasts &amp; Voice Calls?
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              Onboard your WhatsApp Business number onto CONVOZA in 2 minutes with Custom LLM AI, multi-agent Shared Inbox, and Miracle ERP / Shopify / IndiaMART sync.
            </p>
          </div>
          <Link
            href="/register"
            className="px-6 py-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-sm inline-flex items-center gap-2 shrink-0"
          >
            <span>Start Free Trial</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </section>
      </div>
    </div>
  );
}
