import React from 'react';
import Link from 'next/link';
import { ArrowRight, Plug } from 'lucide-react';
import { INTEGRATION_GUIDES } from '../../data/integrations';
import { buildPageMetadata, buildBreadcrumbJsonLd } from '../../lib/seo';

export const metadata = buildPageMetadata({
  title: 'WhatsApp API Integrations — Miracle ERP, Shopify, IndiaMART & CRM | CONVOZA',
  description:
    'Connect CONVOZA Official Meta WhatsApp Cloud API in minutes to Miracle Accounting ERP, IndiaMART, Shopify, WooCommerce, Razorpay, TallyPrime, Zoho, LeadSquared & HubSpot.',
  path: '/integrations',
  keywords: [
    'whatsapp api integrations india',
    'miracle erp whatsapp integration',
    'indiamart whatsapp crm integration',
    'shopify cod whatsapp integration',
  ],
});

export default function IntegrationsHubPage() {
  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Integrations', path: '/integrations' },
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
            <Plug className="w-3.5 h-3.5" />
            <span>1-Click Native Connectors + HMAC REST Webhooks</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
            Connect Your ERP, Store &amp; CRM to <span className="text-emerald-400">WhatsApp</span>
          </h1>
          <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
            Automate GST tax invoices, Cash-on-Delivery confirmations, abandoned cart recovery, and instant B2B lead responses across India&apos;s most popular business software.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {INTEGRATION_GUIDES.map((integ) => (
            <Link
              key={integ.slug}
              href={`/integrations/${integ.slug}`}
              className="group p-6 rounded-3xl bg-[#03221a] hover:bg-[#042c22] border border-emerald-800/60 hover:border-emerald-500/70 transition-all flex flex-col justify-between space-y-4 shadow-xl"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-950 px-2.5 py-1 rounded-full border border-emerald-800">
                    {integ.badge}
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">
                    {integ.setupMinutes}
                  </span>
                </div>
                <h2 className="text-xl font-black text-white group-hover:text-emerald-300">
                  {integ.name}
                </h2>
                <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                  {integ.heroSummary}
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-400 group-hover:translate-x-1 transition-transform">
                <span>View Setup &amp; Recipes</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
