'use client';

import React, { useState, useMemo } from 'react';
import {
  Copy,
  Check,
  Download,
  ExternalLink,
  Calculator,
  QrCode,
  Link2,
  MessageSquare,
} from 'lucide-react';
import { encodeQrCode, qrMatrixToSvgPath, QrEccLevel } from '../lib/qr-encoder';
import { SITE_URL } from '../lib/seo';
import type { ToolSlug } from '../data/tools';

const COUNTRY_RATES_INR: Record<
  string,
  { label: string; marketing: number; utility: number; auth: number; service: number }
> = {
  IN: {
    label: 'India (+91) — INR Rates',
    marketing: 0.79,
    utility: 0.12,
    auth: 0.12,
    service: 0,
  },
  AE: {
    label: 'UAE (+971) — INR Equiv.',
    marketing: 3.15,
    utility: 1.35,
    auth: 1.35,
    service: 0,
  },
  US: {
    label: 'USA & Canada (+1) — INR Equiv.',
    marketing: 2.15,
    utility: 0.35,
    auth: 1.15,
    service: 0,
  },
  GB: {
    label: 'United Kingdom (+44) — INR Equiv.',
    marketing: 4.45,
    utility: 1.85,
    auth: 2.05,
    service: 0,
  },
};

export const InteractiveToolWidget: React.FC<{ slug: ToolSlug }> = ({ slug }) => {
  // 1. Pricing Calculator State
  const [region, setRegion] = useState<'IN' | 'AE' | 'US' | 'GB'>('IN');
  const [mktVol, setMktVol] = useState(25000);
  const [utilVol, setUtilVol] = useState(15000);
  const [authVol, setAuthVol] = useState(5000);
  const [srvVol, setSrvVol] = useState(20000);

  // 2 & 3. Link + QR Shared State
  const [dialCode, setDialCode] = useState('91');
  const [phoneDigits, setPhoneDigits] = useState('6354351080');
  const [prefillMsg, setPrefillMsg] = useState(
    'Hello! I visited your website and would like pricing & demo details.'
  );
  const [copiedLink, setCopiedLink] = useState(false);

  // 3. QR Customizer State
  const [qrHeadline, setQrHeadline] = useState('Scan to Chat on WhatsApp');
  const [qrColor, setQrColor] = useState('#021812');
  const [qrEcc, setQrEcc] = useState<QrEccLevel>('Q');

  // 4. Website Chat Widget State
  const [wBrand, setWBrand] = useState('Emperor Smart Solutions');
  const [wSubtitle, setWSubtitle] = useState('Replies within 2 minutes • Official API');
  const [wWelcome, setWWelcome] = useState('Hi there! 👋 How can our team help you grow today?');
  const [wCta, setWCta] = useState('Start WhatsApp Chat');
  const [wColor, setWColor] = useState('#25D366');
  const [wPosition, setWPosition] = useState<'right' | 'left'>('right');
  const [copiedWidget, setCopiedWidget] = useState(false);

  const cleanFullPhone = `${dialCode.replace(/\D/g, '')}${phoneDigits.replace(/\D/g, '')}` || '916354351080';
  const waLink = `https://wa.me/${cleanFullPhone}${
    prefillMsg.trim() ? `?text=${encodeURIComponent(prefillMsg.trim())}` : ''
  }`;

  const qrSvg = useMemo(() => {
    try {
      const matrix = encodeQrCode(waLink, qrEcc);
      return qrMatrixToSvgPath(matrix, 4);
    } catch {
      const fallback = encodeQrCode('https://wa.me/916354351080', 'M');
      return qrMatrixToSvgPath(fallback, 4);
    }
  }, [waLink, qrEcc]);

  const handleDownloadSvg = () => {
    const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${qrSvg.viewBoxSize} ${qrSvg.viewBoxSize}" width="1024" height="1024"><rect width="100%" height="100%" fill="#ffffff"/><path d="${qrSvg.pathData}" fill="${qrColor}"/></svg>`;
    const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `convoza-whatsapp-qr-${cleanFullPhone}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng = () => {
    const matrix = encodeQrCode(waLink, qrEcc);
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#021812';
    ctx.fillRect(0, 0, 1000, 1200);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(80, 160, 840, 840);

    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 38px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(qrHeadline, 500, 105);

    const scale = Math.floor(720 / matrix.size);
    const offset = Math.floor((1000 - matrix.size * scale) / 2);
    ctx.fillStyle = qrColor;
    for (let y = 0; y < matrix.size; y++) {
      for (let x = 0; x < matrix.size; x++) {
        if (matrix.modules[y][x]) {
          ctx.fillRect(offset + x * scale, 220 + y * scale, scale, scale);
        }
      }
    }

    ctx.fillStyle = '#a7f3d0';
    ctx.font = '600 24px monospace';
    ctx.fillText(`+${cleanFullPhone} • Powered by CONVOZA`, 500, 1095);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `convoza-whatsapp-poster-${cleanFullPhone}.png`;
    a.click();
  };

  if (slug === 'whatsapp-pricing-calculator') {
    const r = COUNTRY_RATES_INR[region];
    const metaOfficialCost = Math.round(
      mktVol * r.marketing + utilVol * r.utility + authVol * r.auth + srvVol * r.service
    );
    const convozaPlan = mktVol + utilVol > 40000 ? 4999 : 1999;
    const convozaTotalMonthly = metaOfficialCost + convozaPlan;

    const legacyBspMarkup = Math.round(metaOfficialCost * 0.22);
    const legacyBspPlan = mktVol + utilVol > 40000 ? 7999 : 2999;
    const legacyTotalMonthly = metaOfficialCost + legacyBspMarkup + legacyBspPlan;
    const annualSavings = Math.max(0, (legacyTotalMonthly - convozaTotalMonthly) * 12);

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 bg-[#03221a] border border-emerald-800/60 rounded-3xl p-6 sm:p-8 shadow-2xl">
        <div className="lg:col-span-7 space-y-5">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <Calculator className="w-4 h-4" />
            <span>Configure Monthly Message Volume</span>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
              Destination Country / Rate Card
            </label>
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value as any)}
              className="w-full px-4 py-3 rounded-xl bg-[#021812] border border-emerald-800/80 text-white text-sm font-semibold"
            >
              {Object.entries(COUNTRY_RATES_INR).map(([code, info]) => (
                <option key={code} value={code}>
                  {info.label}
                </option>
              ))}
            </select>
          </div>

          {[
            {
              label: `Marketing Broadcasts (₹${r.marketing.toFixed(2)}/msg)`,
              val: mktVol,
              set: setMktVol,
              max: 200000,
            },
            {
              label: `Utility Order / GST Alerts (₹${r.utility.toFixed(2)}/msg)`,
              val: utilVol,
              set: setUtilVol,
              max: 200000,
            },
            {
              label: `Authentication OTPs (₹${r.auth.toFixed(2)}/msg)`,
              val: authVol,
              set: setAuthVol,
              max: 100000,
            },
            {
              label: '24h Customer Service Replies (₹0.00 FREE)',
              val: srvVol,
              set: setSrvVol,
              max: 200000,
            },
          ].map((item, idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="flex justify-between text-xs font-bold text-slate-200">
                <span>{item.label}</span>
                <span className="font-mono text-emerald-300">
                  {item.val.toLocaleString('en-IN')} / mo
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={item.max}
                step={1000}
                value={item.val}
                onChange={(e) => item.set(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </div>
          ))}
        </div>

        <div className="lg:col-span-5 bg-[#021812] border border-emerald-700/60 rounded-2xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
              Monthly Cost Breakdown
            </div>

            <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-700/60 space-y-1">
              <div className="text-xs text-slate-300">CONVOZA Total (₹0.00 Meta Markup)</div>
              <div className="text-3xl font-black text-white font-mono">
                ₹{convozaTotalMonthly.toLocaleString('en-IN')}
                <span className="text-xs font-normal text-slate-400"> / mo</span>
              </div>
              <div className="text-[11px] text-emerald-300">
                ₹{metaOfficialCost.toLocaleString('en-IN')} Direct Meta + ₹
                {convozaPlan.toLocaleString('en-IN')} Flat SaaS Plan
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1">
              <div className="text-xs text-slate-400">Legacy Markup BSP (Wati / AiSensy ~22%)</div>
              <div className="text-xl font-bold text-rose-400 font-mono line-through">
                ₹{legacyTotalMonthly.toLocaleString('en-IN')} / mo
              </div>
              <div className="text-[11px] text-slate-400">
                Includes ~₹{legacyBspMarkup.toLocaleString('en-IN')}/mo hidden per-message markup
              </div>
            </div>

            <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-400/40">
              <div className="text-[11px] font-bold uppercase text-emerald-300">
                Estimated 12-Month Savings on CONVOZA
              </div>
              <div className="text-2xl font-black text-emerald-400 font-mono mt-0.5">
                ₹{annualSavings.toLocaleString('en-IN')} / year
              </div>
            </div>
          </div>

          <a
            href="/register"
            className="w-full py-3.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-sm text-center transition-colors"
          >
            Start With ₹0.00 Markup →
          </a>
        </div>
      </div>
    );
  }

  if (slug === 'whatsapp-link-generator') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 bg-[#03221a] border border-emerald-800/60 rounded-3xl p-6 sm:p-8 shadow-2xl">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <Link2 className="w-4 h-4" />
            <span>Build Your Official wa.me Click-to-Chat Link</span>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Country Code</label>
              <select
                value={dialCode}
                onChange={(e) => setDialCode(e.target.value)}
                className="w-full px-3 py-3 rounded-xl bg-[#021812] border border-emerald-800/80 text-white text-xs font-bold"
              >
                <option value="91">🇮🇳 +91 India</option>
                <option value="971">🇦🇪 +971 UAE</option>
                <option value="1">🇺🇸 +1 USA/CA</option>
                <option value="44">🇬🇧 +44 UK</option>
                <option value="65">🇸🇬 +65 SG</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-bold text-slate-300 mb-1">
                WhatsApp Business Number
              </label>
              <input
                type="text"
                value={phoneDigits}
                onChange={(e) => setPhoneDigits(e.target.value)}
                placeholder="9876543210"
                className="w-full px-4 py-3 rounded-xl bg-[#021812] border border-emerald-800/80 text-white font-mono text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Pre-Filled Customer Message
            </label>
            <textarea
              rows={3}
              value={prefillMsg}
              onChange={(e) => setPrefillMsg(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-[#021812] border border-emerald-800/80 text-white text-sm"
            />
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#021812] border border-emerald-700/60 rounded-2xl p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="text-xs font-bold uppercase text-emerald-400">
              Generated Official Link
            </div>
            <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-900 font-mono text-xs text-emerald-300 break-all">
              {waLink}
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(waLink);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2000);
              }}
              className="w-full py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedLink ? 'Copied Official wa.me Link!' : 'Copy wa.me Link'}</span>
            </button>

            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-3 rounded-xl bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700 text-emerald-300 font-bold text-xs flex items-center justify-center gap-2"
            >
              <span>Test Live in WhatsApp</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (slug === 'whatsapp-qr-code-generator') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 bg-[#03221a] border border-emerald-800/60 rounded-3xl p-6 sm:p-8 shadow-2xl">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <QrCode className="w-4 h-4" />
            <span>Zero-Expiry ISO Vector QR &amp; Poster Studio</span>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Dial Code</label>
              <input
                type="text"
                value={dialCode}
                onChange={(e) => setDialCode(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#021812] border border-emerald-800 text-white font-mono text-sm"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-bold text-slate-300 mb-1">WhatsApp Number</label>
              <input
                type="text"
                value={phoneDigits}
                onChange={(e) => setPhoneDigits(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#021812] border border-emerald-800 text-white font-mono text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Scan Pre-Filled Message
            </label>
            <input
              type="text"
              value={prefillMsg}
              onChange={(e) => setPrefillMsg(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#021812] border border-emerald-800 text-white text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Poster Headline</label>
              <input
                type="text"
                value={qrHeadline}
                onChange={(e) => setQrHeadline(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#021812] border border-emerald-800 text-white text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">QR Ink Color</label>
              <input
                type="text"
                value={qrColor}
                onChange={(e) => setQrColor(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#021812] border border-emerald-800 text-white font-mono text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">Print ECC</label>
              <select
                value={qrEcc}
                onChange={(e) => setQrEcc(e.target.value as QrEccLevel)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#021812] border border-emerald-800 text-white text-xs font-bold"
              >
                <option value="M">Level M (15%)</option>
                <option value="Q">Level Q (25% Print)</option>
                <option value="H">Level H (30% Max)</option>
              </select>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#021812] border border-emerald-700/60 rounded-2xl p-6 flex flex-col items-center justify-between space-y-4">
          <div className="text-xs font-black text-emerald-300 text-center">{qrHeadline}</div>
          <div className="bg-white p-4 rounded-2xl shadow-xl w-56 h-56 flex items-center justify-center">
            <svg
              viewBox={`0 0 ${qrSvg.viewBoxSize} ${qrSvg.viewBoxSize}`}
              className="w-full h-full"
              aria-label="Scannable WhatsApp QR Code"
            >
              <rect width="100%" height="100%" fill="#ffffff" />
              <path d={qrSvg.pathData} fill={qrColor} />
            </svg>
          </div>
          <div className="w-full grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="py-2.5 px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Vector SVG</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="py-2.5 px-3 rounded-xl bg-emerald-950 hover:bg-emerald-900 border border-emerald-700 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>HD Poster PNG</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. Website Chat Widget Generator
  const embedCode = `<script src="${SITE_URL}/widget/convoza-whatsapp.js" data-phone="${cleanFullPhone}" data-brand="${wBrand.replace(/"/g, '&quot;')}" data-subtitle="${wSubtitle.replace(/"/g, '&quot;')}" data-welcome="${wWelcome.replace(/"/g, '&quot;')}" data-prefill="${prefillMsg.replace(/"/g, '&quot;')}" data-cta="${wCta.replace(/"/g, '&quot;')}" data-color="${wColor}" data-position="${wPosition}" async></script>`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 bg-[#03221a] border border-emerald-800/60 rounded-3xl p-6 sm:p-8 shadow-2xl">
      <div className="lg:col-span-7 space-y-4">
        <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
          <MessageSquare className="w-4 h-4" />
          <span>Customize Your 1-Line Floating Website Widget</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">Brand / Desk Title</label>
            <input
              type="text"
              value={wBrand}
              onChange={(e) => setWBrand(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#021812] border border-emerald-800 text-white text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              WhatsApp Number (with country code)
            </label>
            <input
              type="text"
              value={phoneDigits}
              onChange={(e) => setPhoneDigits(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#021812] border border-emerald-800 text-white font-mono text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">CTA Button Text</label>
            <input
              type="text"
              value={wCta}
              onChange={(e) => setWCta(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#021812] border border-emerald-800 text-white text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">Accent Color</label>
            <input
              type="text"
              value={wColor}
              onChange={(e) => setWColor(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-[#021812] border border-emerald-800 text-white font-mono text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">Corner Position</label>
            <select
              value={wPosition}
              onChange={(e) => setWPosition(e.target.value as 'right' | 'left')}
              className="w-full px-3 py-2.5 rounded-xl bg-[#021812] border border-emerald-800 text-white text-xs font-bold"
            >
              <option value="right">Bottom Right</option>
              <option value="left">Bottom Left</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">
            Copy &amp; Paste Before &lt;/body&gt;
          </label>
          <pre className="p-3.5 rounded-xl bg-slate-950 border border-emerald-900 font-mono text-[11px] text-emerald-300 whitespace-pre-wrap break-all">
            {embedCode}
          </pre>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(embedCode);
              setCopiedWidget(true);
              setTimeout(() => setCopiedWidget(false), 2000);
            }}
            className="mt-3 py-2.5 px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs inline-flex items-center gap-2 cursor-pointer"
          >
            {copiedWidget ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copiedWidget ? 'Copied <script> Tag!' : 'Copy 1-Line Embed Code'}</span>
          </button>
        </div>
      </div>

      {/* Live Widget Mockup */}
      <div className="lg:col-span-5 bg-[#021812] border border-emerald-700/60 rounded-2xl p-5 flex flex-col items-center justify-center">
        <div className="w-full max-w-[310px] rounded-2xl overflow-hidden bg-white shadow-2xl text-slate-900">
          <div className="p-4 bg-gradient-to-r from-[#021812] to-[#075E54] text-white">
            <div className="font-bold text-sm">{wBrand}</div>
            <div className="text-[11px] text-emerald-200">{wSubtitle}</div>
          </div>
          <div className="p-4 bg-[#efeae2]">
            <div className="bg-white p-3 rounded-xl text-xs text-slate-800 shadow-xs">
              {wWelcome}
            </div>
          </div>
          <div className="p-3.5 bg-white">
            <a
              href={waLink}
              target="_blank"
              rel="noopener noreferrer"
              style={{ backgroundColor: wColor }}
              className="block w-full py-2.5 rounded-full text-center text-slate-950 font-black text-xs"
            >
              {wCta} →
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
