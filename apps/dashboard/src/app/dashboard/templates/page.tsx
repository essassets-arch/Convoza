'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  FileCode2,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  CheckCircle2,
  Clock,
  XCircle,
  Loader2,
  ArrowLeft,
  Search,
  AlertCircle,
  KeyRound,
  Sparkles,
  Layers,
  Timer,
  X,
  Image as ImageIcon,
  Pencil,
} from 'lucide-react';
import { validateMetaTemplateBody } from '@convoza/validation';
import { WhatsAppChatMockup } from '../../../components/WhatsAppChatMockup';
import { apiFetch } from '../../../lib/api';

export interface TemplateItem {
  id: string;
  name: string;
  category: string;
  language: string;
  status: string;
  metaTemplateId?: string;
  rejectionReason?: string;
  header: { type: 'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT'; text: string };
  body: string;
  footer?: string;
  buttons?: Array<{
    type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'OTP';
    text: string;
    url?: string;
  }>;
  hasCarousel?: boolean;
  carouselCardsCount?: number;
  ltoText?: string;
  updatedAt: string;
}

interface MetaLibraryItem {
  id?: string;
  name: string;
  topic: string;
  category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION' | string;
  language: string;
  header?: string;
  body: string;
  bodyParams?: string[];
  buttons?: Array<{ type: string; text: string; url?: string; phone_number?: string }>;
  useCase?: string;
  source?: 'META_API' | 'CURATED_PRESET';
}

interface CarouselCardDraft {
  headerFormat: 'IMAGE' | 'VIDEO';
  bodyText: string;
  buttonType: 'QUICK_REPLY' | 'URL';
  buttonText: string;
  buttonUrl: string;
}

function mapApiTemplateToUi(tpl: any): TemplateItem {
  const comps: any[] = Array.isArray(tpl.components) ? tpl.components : [];
  const headerComp = comps.find((c) => (c.type || '').toUpperCase() === 'HEADER');
  const bodyComp = comps.find((c) => (c.type || '').toUpperCase() === 'BODY');
  const footerComp = comps.find((c) => (c.type || '').toUpperCase() === 'FOOTER');
  const buttonsComp = comps.find((c) => (c.type || '').toUpperCase() === 'BUTTONS');
  const carouselComp = comps.find((c) => (c.type || '').toUpperCase() === 'CAROUSEL');
  const ltoComp = comps.find((c) => (c.type || '').toUpperCase() === 'LIMITED_TIME_OFFER');

  const isAuth = (tpl.category || '').toUpperCase() === 'AUTHENTICATION';

  return {
    id: tpl.id,
    name: tpl.name,
    category: tpl.category,
    language: tpl.language || 'en_US',
    status: tpl.status,
    metaTemplateId: tpl.metaTemplateId || undefined,
    rejectionReason: tpl.rejectionReason || undefined,
    header: headerComp
      ? { type: (headerComp.format || 'TEXT').toUpperCase(), text: headerComp.text || '' }
      : { type: 'NONE', text: '' },
    body:
      bodyComp?.text ||
      (isAuth ? '*{{1}}* is your verification code. For your security, do not share this code.' : ''),
    footer:
      footerComp?.text ||
      (footerComp?.code_expiration_minutes
        ? `This code expires in ${footerComp.code_expiration_minutes} minutes.`
        : undefined),
    buttons: Array.isArray(buttonsComp?.buttons)
      ? buttonsComp.buttons.map((b: any) => ({
          type: (b.type || 'QUICK_REPLY').toUpperCase(),
          text: b.text || 'Copy code',
          url: b.url,
        }))
      : [],
    hasCarousel: Boolean(carouselComp),
    carouselCardsCount: Array.isArray(carouselComp?.cards) ? carouselComp.cards.length : 0,
    ltoText: ltoComp?.limited_time_offer?.text || ltoComp?.text || undefined,
    updatedAt: tpl.updatedAt ? new Date(tpl.updatedAt).toLocaleString() : 'Recently',
  };
}

export default function TemplatesPage() {
  const [studioTab, setStudioTab] = useState<'my-templates' | 'meta-library'>('my-templates');
  const [viewMode, setViewMode] = useState<'list' | 'builder'>('list');
  const [filterCategory, setFilterCategory] = useState<
    'ALL' | 'MARKETING' | 'UTILITY' | 'AUTHENTICATION'
  >('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const [accounts, setAccounts] = useState<any[]>([]);
  const [selectedWabaId, setSelectedWabaId] = useState<string>('');
  const [orgName, setOrgName] = useState('Emperor Smart Solutions');
  const [templates, setTemplates] = useState<TemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [submittingTplId, setSubmittingTplId] = useState<string | null>(null);

  // Meta Pre-Approved Library State
  const [libraryItems, setLibraryItems] = useState<MetaLibraryItem[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);
  const [libraryError, setLibraryError] = useState<string | null>(null);
  const [libSearch, setLibSearch] = useState('');
  const [libTopic, setLibTopic] = useState('');
  const [libLanguage, setLibLanguage] = useState('en_US');
  const [selectedLibPreset, setSelectedLibPreset] = useState<MetaLibraryItem | null>(null);
  const [customLibName, setCustomLibName] = useState('');
  const [customLibLang, setCustomLibLang] = useState('en_US');
  const [customLibCategory, setCustomLibCategory] = useState<'UTILITY' | 'AUTHENTICATION' | 'MARKETING'>(
    'UTILITY'
  );
  const [libButtonInputs, setLibButtonInputs] = useState<
    Array<{ type: 'URL' | 'PHONE_NUMBER' | 'QUICK_REPLY'; text: string; url?: string; phoneNumber?: string }>
  >([]);
  const [libModalError, setLibModalError] = useState<string | null>(null);
  const [creatingFromLib, setCreatingFromLib] = useState(false);

  // Template Builder Form State
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editingRejectionReason, setEditingRejectionReason] = useState<string | null>(null);
  const [templateFormat, setTemplateFormat] = useState<
    'STANDARD' | 'CAROUSEL' | 'LIMITED_TIME_OFFER'
  >('STANDARD');
  const [name, setName] = useState('order_status_update_v1');
  const [category, setCategory] = useState<'MARKETING' | 'UTILITY' | 'AUTHENTICATION'>('UTILITY');
  const [language, setLanguage] = useState('en_US');
  const [headerType, setHeaderType] = useState<'NONE' | 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT'>(
    'TEXT'
  );
  const [headerText, setHeaderText] = useState('Order Update #{{1}}');
  const [bodyText, setBodyText] = useState(
    'Hello {{1}}, your order #{{2}} has been confirmed and is scheduled for dispatch.'
  );
  const [footerText, setFooterText] = useState('Thank you for choosing us');
  const [buttons, setButtons] = useState<
    Array<{ type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER'; text: string; url?: string }>
  >([{ type: 'QUICK_REPLY', text: 'Track Shipment' }]);

  // Carousel Builder State
  const [carouselCards, setCarouselCards] = useState<CarouselCardDraft[]>([
    {
      headerFormat: 'IMAGE',
      bodyText: 'Premium Starter Pack — Free Express Shipping across India.',
      buttonType: 'QUICK_REPLY',
      buttonText: 'Order Starter',
      buttonUrl: 'https://emperorsmartsolutions.com',
    },
    {
      headerFormat: 'IMAGE',
      bodyText: 'Enterprise Growth Bundle — Dedicated Manager & Priority SLA.',
      buttonType: 'QUICK_REPLY',
      buttonText: 'View Bundle',
      buttonUrl: 'https://emperorsmartsolutions.com',
    },
  ]);

  // Limited-Time Offer (LTO) State
  const [ltoHeadline, setLtoHeadline] = useState('Festive Flash Offer Ends Soon!');
  const [ltoHasExpiration, setLtoHasExpiration] = useState(true);
  const [ltoCouponCode, setLtoCouponCode] = useState('FESTIVE25');
  const [ltoShopUrl, setLtoShopUrl] = useState('https://emperorsmartsolutions.com');

  const [sampleVariables, setSampleVariables] = useState<Record<string, string>>({
    '1': 'Customer',
    '2': 'ORD-4912',
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      if (typeof window !== 'undefined') {
        const storedOrg = localStorage.getItem('convoza_org_name');
        if (storedOrg) setOrgName(storedOrg);
      }
      const [accRes, tplRes] = await Promise.all([
        apiFetch<any[]>('/whatsapp/accounts').catch(() => []),
        apiFetch<{ items: any[] }>('/templates?limit=100'),
      ]);

      if (Array.isArray(accRes) && accRes.length > 0) {
        setAccounts(accRes);
        setSelectedWabaId((prev) => prev || accRes[0].id);
      }

      const items = tplRes?.items || (Array.isArray(tplRes) ? tplRes : []);
      setTemplates(items.map(mapApiTemplateToUi));
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load templates catalog');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMetaLibrary = useCallback(async () => {
    setLoadingLibrary(true);
    setLibraryError(null);
    try {
      const qs = new URLSearchParams({
        search: libSearch.trim(),
        topic: libTopic,
        language: libLanguage,
      });
      const res = await apiFetch<any>(`/templates/meta-library?${qs.toString()}`);
      const items: MetaLibraryItem[] = Array.isArray(res)
        ? res
        : Array.isArray(res?.items)
        ? res.items
        : Array.isArray(res?.templates)
        ? res.templates
        : [];
      setLibraryItems(items);
    } catch (err: any) {
      setLibraryError(err?.message || 'Unable to load Pre-Approved Meta Template Library');
    } finally {
      setLoadingLibrary(false);
    }
  }, [libSearch, libTopic, libLanguage]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (studioTab === 'meta-library') {
      const t = setTimeout(() => {
        loadMetaLibrary();
      }, 250);
      return () => clearTimeout(t);
    }
  }, [studioTab, loadMetaLibrary]);

  const handleSyncFromMeta = async () => {
    setIsSyncing(true);
    setMessage(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/templates/sync', {
        method: 'POST',
        body: JSON.stringify(selectedWabaId ? { whatsappAccountId: selectedWabaId } : {}),
      });
      await loadData();
      const count = Number(res?.syncedCount ?? 0);
      setMessage(
        count > 0
          ? `Synced ${count} template(s) from Meta!`
          : 'Connected to Meta — 0 templates exist on this WhatsApp Business Account yet. Pick one from Pre-Approved Meta Library or create a new template.'
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to sync templates from Meta');
    } finally {
      setIsSyncing(false);
    }
  };

  const openUseLibraryModal = (item: MetaLibraryItem) => {
    setSelectedLibPreset(item);
    setLibModalError(null);
    setCustomLibName(`${item.name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}_v1`);
    setCustomLibLang(item.language || 'en_US');
    setCustomLibCategory(
      (['UTILITY', 'AUTHENTICATION', 'MARKETING'].includes(String(item.category).toUpperCase())
        ? String(item.category).toUpperCase()
        : 'UTILITY') as 'UTILITY' | 'AUTHENTICATION' | 'MARKETING'
    );
    const defaultOrigin =
      typeof window !== 'undefined' && window.location.origin.startsWith('https://')
        ? window.location.origin
        : 'https://waignite.com';
    const mappedButtons = Array.isArray(item.buttons)
      ? item.buttons.map((b) => {
          const bType = String(b.type || 'QUICK_REPLY').toUpperCase() as
            | 'URL'
            | 'PHONE_NUMBER'
            | 'QUICK_REPLY';
          let url = b.url || '';
          if (bType === 'URL' && (!url || /example\.com/i.test(url))) {
            url = url ? url.replace(/https?:\/\/(www\.)?example\.com/i, defaultOrigin) : defaultOrigin;
          }
          return {
            type: bType,
            text: b.text || (bType === 'URL' ? 'View Details' : 'Action'),
            url: bType === 'URL' ? url : undefined,
            phoneNumber: bType === 'PHONE_NUMBER' ? b.phone_number || '' : undefined,
          };
        })
      : [];
    setLibButtonInputs(mappedButtons);
  };

  const handleCreateFromLibrary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLibPreset) return;
    setCreatingFromLib(true);
    setLibModalError(null);
    setErrorMsg(null);
    setMessage(null);

    try {
      const created = await apiFetch<any>('/templates/create-from-library', {
        method: 'POST',
        body: JSON.stringify({
          libraryTemplateName: selectedLibPreset.name,
          source: selectedLibPreset.source || 'META_API',
          customName: customLibName.trim().toLowerCase(),
          language: customLibLang,
          category: customLibCategory,
          whatsappAccountId: selectedWabaId || undefined,
          headerText: selectedLibPreset.header || undefined,
          bodyText: selectedLibPreset.body || undefined,
          bodyParams: selectedLibPreset.bodyParams || undefined,
          buttons: selectedLibPreset.buttons || undefined,
          buttonInputs: libButtonInputs.length > 0 ? libButtonInputs : undefined,
          submitImmediately: true,
        }),
      });

      setSelectedLibPreset(null);
      await loadData();
      setStudioTab('my-templates');
      setMessage(
        `Created "${created?.name || customLibName}" from Meta Pre-Approved Library! Status: ${
          created?.status || 'APPROVED'
        }${created?.metaTemplateId ? ` (Ref: ${created.metaTemplateId})` : ''}`
      );
    } catch (err: any) {
      const msg = err?.message || 'Failed to instantiate template from Meta Library';
      setLibModalError(msg);
      setErrorMsg(msg);
      await loadData().catch(() => {});
    } finally {
      setCreatingFromLib(false);
    }
  };

  const openEditTemplate = (tpl: TemplateItem) => {
    setErrorMsg(null);
    setMessage(null);
    setEditingTemplateId(tpl.id);
    setEditingRejectionReason(tpl.rejectionReason || null);
    setTemplateFormat('STANDARD');
    setName(tpl.name);
    setCategory(
      (['UTILITY', 'AUTHENTICATION', 'MARKETING'].includes(tpl.category.toUpperCase())
        ? tpl.category.toUpperCase()
        : 'UTILITY') as 'MARKETING' | 'UTILITY' | 'AUTHENTICATION'
    );
    setLanguage(tpl.language || 'en_US');
    setHeaderType(tpl.header?.type || 'NONE');
    setHeaderText(tpl.header?.text || '');
    setBodyText(tpl.body || '');
    setFooterText(tpl.footer || '');
    setButtons(
      (tpl.buttons || [])
        .filter((b) => b.type !== 'OTP')
        .map((b) => ({
          type: b.type as 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER',
          text: b.text,
          url: b.url,
        }))
    );
    const vars = Array.from(new Set((tpl.body || '').match(/\{\{(\d+)\}\}/g) || []));
    const nextSamples: Record<string, string> = {};
    vars.forEach((tok, idx) => {
      const num = tok.replace(/\D/g, '');
      nextSamples[num] = idx === 0 ? 'Aarav' : idx === 1 ? 'ORD-4820' : `Sample_${num}`;
    });
    setSampleVariables(nextSamples);
    setStudioTab('my-templates');
    setViewMode('builder');
  };

  const resetBuilderForNew = () => {
    setErrorMsg(null);
    setMessage(null);
    setEditingTemplateId(null);
    setEditingRejectionReason(null);
    setTemplateFormat('STANDARD');
    setName('order_status_update_v1');
    setCategory('UTILITY');
    setLanguage('en_US');
    setHeaderType('TEXT');
    setHeaderText('Order Update #{{1}}');
    setBodyText(
      'Hello {{1}}, your order #{{2}} has been confirmed and is scheduled for dispatch.'
    );
    setFooterText('Thank you for choosing us');
    setButtons([{ type: 'QUICK_REPLY', text: 'Track Shipment' }]);
    setSampleVariables({ '1': 'Aarav', '2': 'ORD-4912' });
    setStudioTab('my-templates');
    setViewMode('builder');
  };

  const insertVariable = () => {
    const matches = Array.from(new Set(bodyText.match(/\{\{(\d+)\}\}/g) || []));
    const nextIdx = matches.length + 1;
    // Insert safely with trailing closing text so Meta never rejects a trailing variable
    const trimmed = bodyText.trimEnd();
    if (!trimmed) {
      setBodyText(`Hello {{${nextIdx}}}, thank you for reaching out to us.`);
    } else if (/[.!?]$/.test(trimmed)) {
      const punct = trimmed.slice(-1);
      setBodyText(`${trimmed.slice(0, -1)} {{${nextIdx}}} for your reference${punct}`);
    } else {
      setBodyText(`${trimmed} {{${nextIdx}}} — please reply if you need assistance.`);
    }
    setSampleVariables((prev) => ({ ...prev, [String(nextIdx)]: `Sample_${nextIdx}` }));
  };

  const handleCreateTemplate = async (submitImmediately: boolean) => {
    setIsSubmitting(true);
    setMessage(null);
    setErrorMsg(null);

    const effectiveCategory =
      templateFormat === 'CAROUSEL' || templateFormat === 'LIMITED_TIME_OFFER'
        ? 'MARKETING'
        : category;

    const components: any[] = [];

    if (templateFormat === 'STANDARD' && effectiveCategory === 'AUTHENTICATION') {
      components.push({
        type: 'BODY',
        add_security_recommendation: true,
      });
      components.push({
        type: 'FOOTER',
        code_expiration_minutes: 10,
      });
      components.push({
        type: 'BUTTONS',
        buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: 'Copy code' }],
      });
    } else if (templateFormat === 'CAROUSEL') {
      const bodyVars = Array.from(new Set(bodyText.match(/\{\{(\d+)\}\}/g) || []));
      components.push({
        type: 'BODY',
        text: bodyText,
        ...(bodyVars.length > 0
          ? {
              example: {
                body_text: [
                  bodyVars.map((tok, i) => {
                    const num = tok.replace(/\D/g, '');
                    return sampleVariables[num] || `Sample${i + 1}`;
                  }),
                ],
              },
            }
          : {}),
      });
      components.push({
        type: 'CAROUSEL',
        cards: carouselCards.map((card) => ({
          components: [
            { type: 'HEADER', format: card.headerFormat },
            { type: 'BODY', text: card.bodyText.trim() },
            {
              type: 'BUTTONS',
              buttons: [
                card.buttonType === 'URL'
                  ? {
                      type: 'URL',
                      text: card.buttonText.trim() || 'View Now',
                      url: card.buttonUrl.trim() || 'https://emperorsmartsolutions.com',
                    }
                  : {
                      type: 'QUICK_REPLY',
                      text: card.buttonText.trim() || 'Interested',
                    },
              ],
            },
          ],
        })),
      });
    } else if (templateFormat === 'LIMITED_TIME_OFFER') {
      components.push({
        type: 'HEADER',
        format: 'IMAGE',
      });
      components.push({
        type: 'LIMITED_TIME_OFFER',
        limited_time_offer: {
          text: ltoHeadline.trim().slice(0, 16) || 'Limited Offer!',
          has_expiration: ltoHasExpiration,
        },
      });
      const bodyVars = Array.from(new Set(bodyText.match(/\{\{(\d+)\}\}/g) || []));
      components.push({
        type: 'BODY',
        text: bodyText,
        ...(bodyVars.length > 0
          ? {
              example: {
                body_text: [
                  bodyVars.map((tok, i) => {
                    const num = tok.replace(/\D/g, '');
                    return sampleVariables[num] || `Sample${i + 1}`;
                  }),
                ],
              },
            }
          : {}),
      });
      components.push({
        type: 'BUTTONS',
        buttons: [
          {
            type: 'COPY_CODE',
            example: ltoCouponCode.trim() || 'FESTIVE25',
          },
          {
            type: 'URL',
            text: 'Shop Offer',
            url: ltoShopUrl.trim() || 'https://emperorsmartsolutions.com',
          },
        ],
      });
    } else {
      if (headerType !== 'NONE') {
        const headerHasVar = headerType === 'TEXT' && headerText.includes('{{');
        components.push({
          type: 'HEADER',
          format: headerType,
          ...(headerType === 'TEXT' && {
            text: headerText,
            ...(headerHasVar
              ? { example: { header_text: [sampleVariables['1'] || 'ORD-4912'] } }
              : {}),
          }),
        });
      }

      const bodyVars = Array.from(new Set(bodyText.match(/\{\{(\d+)\}\}/g) || []));
      components.push({
        type: 'BODY',
        text: bodyText,
        ...(bodyVars.length > 0
          ? {
              example: {
                body_text: [
                  bodyVars.map((tok, i) => {
                    const num = tok.replace(/\D/g, '');
                    return sampleVariables[num] || `Sample${i + 1}`;
                  }),
                ],
              },
            }
          : {}),
      });

      if (footerText.trim()) {
        components.push({
          type: 'FOOTER',
          text: footerText.trim(),
        });
      }

      if (buttons.length > 0) {
        components.push({
          type: 'BUTTONS',
          buttons,
        });
      }
    }

    try {
      const saved = editingTemplateId
        ? await apiFetch(`/templates/${editingTemplateId}`, {
            method: 'PATCH',
            body: JSON.stringify({
              category: effectiveCategory,
              components,
              submitImmediately,
            }),
          })
        : await apiFetch('/templates', {
            method: 'POST',
            body: JSON.stringify({
              whatsappAccountId: selectedWabaId || undefined,
              name: name.trim().toLowerCase(),
              category: effectiveCategory,
              language,
              components,
              submitImmediately,
            }),
          });

      await loadData();
      setEditingTemplateId(null);
      setEditingRejectionReason(null);
      setMessage(
        submitImmediately
          ? `Template "${saved.name}" submitted to Meta for approval! Status: ${saved.status}${
              saved.metaTemplateId ? ` (Ref: ${saved.metaTemplateId})` : ''
            }`
          : `Template "${saved.name}" saved as local draft.`
      );
      setViewMode('list');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save or submit template');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitExistingToMeta = async (tplId: string) => {
    setSubmittingTplId(tplId);
    setMessage(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/templates/${tplId}/submit`, {
        method: 'POST',
        body: '{}',
      });
      await loadData();
      setMessage(
        `Submitted to Meta for approval! Status: ${res?.template?.status || 'PENDING'}`
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Submission to Meta failed');
    } finally {
      setSubmittingTplId(null);
    }
  };

  const handleDeleteTemplate = async (tplId: string, tplName: string) => {
    if (!window.confirm(`Delete template "${tplName}" from local catalog?`)) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/templates/${tplId}`, { method: 'DELETE' });
      await loadData();
      setMessage(`Template "${tplName}" deleted.`);
    } catch (err: any) {
      setErrorMsg(err.message || 'Delete failed');
    }
  };

  const filteredTemplates = templates.filter((tpl) => {
    const matchesCategory = filterCategory === 'ALL' || tpl.category === filterCategory;
    const matchesSearch =
      tpl.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      tpl.body.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const effectiveBuilderCategory =
    templateFormat === 'CAROUSEL' || templateFormat === 'LIMITED_TIME_OFFER'
      ? 'MARKETING'
      : category;
  const bodyCompliance =
    templateFormat === 'STANDARD' && effectiveBuilderCategory === 'AUTHENTICATION'
      ? { isValid: true, errors: [] as string[] }
      : validateMetaTemplateBody(bodyText, effectiveBuilderCategory);

  const bodyVarTokens = Array.from(new Set(bodyText.match(/\{\{(\d+)\}\}/g) || []));
  const selectedAccount = accounts.find((a) => a.id === selectedWabaId) || accounts[0];
  const selectedAccountPhone = selectedAccount?.phoneNumbers?.[0];

  const previewBody =
    templateFormat === 'STANDARD' && category === 'AUTHENTICATION'
      ? `${sampleVariables['1'] || '482913'} is your verification code. For your security, do not share this code.`
      : bodyText.replace(/\{\{(\d+)\}\}/g, (_, idx) => sampleVariables[idx] || `{{${idx}}}`);

  const availableTopics = Array.from(
    new Set(libraryItems.map((i) => i.topic).filter(Boolean))
  );

  return (
    <div className="space-y-7 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-slate-900">
              WhatsApp Template Studio
            </h1>
            <span className="text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full border border-emerald-200">
              Meta Cloud Sync
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Author Standard, Carousel &amp; Limited-Time Offer templates or instant-approve from Meta&apos;s Pre-Approved Library.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSyncFromMeta}
            disabled={isSyncing}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin text-emerald-600' : ''}`} />
            <span>{isSyncing ? 'Syncing Meta...' : 'Sync from Meta'}</span>
          </button>

          {viewMode === 'list' ? (
            <button
              type="button"
              onClick={resetBuilderForNew}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm shadow-emerald-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" /> Create Template
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setEditingTemplateId(null);
                setEditingRejectionReason(null);
                setViewMode('list');
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Catalog
            </button>
          )}
        </div>
      </div>

      {/* Top Segmented Studio Tabs (when in list mode) */}
      {viewMode === 'list' && (
        <div className="inline-flex p-1.5 rounded-2xl bg-white border border-slate-200/90 shadow-xs gap-1.5 overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setStudioTab('my-templates')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              studioTab === 'my-templates'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileCode2 className="w-4 h-4" />
            <span>My Templates ({templates.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setStudioTab('meta-library')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
              studioTab === 'meta-library'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Pre-Approved Meta Library (Instant Approval)</span>
          </button>
        </div>
      )}

      {message && (
        <div
          role="status"
          className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex items-center gap-3 text-emerald-800 text-xs font-semibold shadow-xs"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
          <span>{message}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="p-4 bg-rose-50 border border-rose-200 rounded-2xl flex items-center gap-3 text-rose-800 text-xs font-semibold shadow-xs"
        >
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB 1: MY WABA TEMPLATES LIST */}
      {viewMode === 'list' && studioTab === 'my-templates' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="flex items-center gap-2 overflow-x-auto">
              {(['ALL', 'UTILITY', 'AUTHENTICATION', 'MARKETING'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCategory(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    filterCategory === cat
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {cat === 'AUTHENTICATION' ? 'OTP / AUTHENTICATION' : cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <label htmlFor="tpl-search" className="sr-only">
                Search template name
              </label>
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="tpl-search"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search template name..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((sk) => (
                <div
                  key={sk}
                  className="h-56 rounded-3xl bg-white border border-slate-200 p-5 animate-pulse space-y-3"
                >
                  <div className="h-4 bg-slate-200 rounded w-1/2" />
                  <div className="h-24 bg-slate-100 rounded-2xl" />
                  <div className="h-4 bg-slate-200 rounded w-1/3" />
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <h3 className="text-base font-black text-slate-900">
                Couldn&apos;t Load Templates Catalog
              </h3>
              <p className="text-xs text-slate-500">{loadError}</p>
              <button
                type="button"
                onClick={loadData}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : filteredTemplates.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
              <FileCode2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="text-base font-black text-slate-900">No Templates Found</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Click <strong>Pre-Approved Meta Library</strong> for instant-approved templates, <strong>Sync from Meta</strong> to import existing templates, or <strong>Create Template</strong>.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between space-y-4 hover:shadow-md transition-shadow"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-slate-900 font-mono break-all">
                          {tpl.name}
                        </h3>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                            {tpl.category}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {tpl.language}
                          </span>
                          {tpl.hasCarousel && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200">
                              Carousel ({tpl.carouselCardsCount} cards)
                            </span>
                          )}
                          {tpl.ltoText && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                              ⏱ LTO
                            </span>
                          )}
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${
                          tpl.status === 'APPROVED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : tpl.status === 'PENDING'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : tpl.status === 'REJECTED'
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {tpl.status === 'APPROVED' && <CheckCircle2 className="w-3 h-3" />}
                        {tpl.status === 'PENDING' && <Clock className="w-3 h-3" />}
                        {tpl.status === 'REJECTED' && <XCircle className="w-3 h-3" />}
                        {tpl.status}
                      </span>
                    </div>

                    {tpl.metaTemplateId && (
                      <div className="text-[10px] font-mono text-slate-400">
                        Meta Template ID:{' '}
                        <span className="text-slate-600 font-semibold">{tpl.metaTemplateId}</span>
                      </div>
                    )}

                    {/* Message Bubble Preview */}
                    <div className="p-3.5 rounded-2xl bg-[#E7FFDB]/60 border border-emerald-200/60 text-xs text-slate-800 space-y-1.5">
                      {tpl.ltoText && (
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold">
                          <Timer className="w-3 h-3" /> {tpl.ltoText}
                        </div>
                      )}
                      {tpl.header.type === 'TEXT' && tpl.header.text && (
                        <div className="font-black text-slate-900 text-xs">{tpl.header.text}</div>
                      )}
                      <p className="leading-relaxed whitespace-pre-wrap text-xs">{tpl.body}</p>
                      {tpl.footer && (
                        <div className="text-[10px] text-slate-500 pt-1">{tpl.footer}</div>
                      )}
                    </div>

                    {tpl.rejectionReason && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700">
                        <strong>Reason:</strong> {tpl.rejectionReason}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-slate-400">{tpl.updatedAt}</span>
                    <div className="flex items-center gap-2">
                      {(tpl.status === 'DRAFT' || tpl.status === 'REJECTED') && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditTemplate(tpl)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                            title="Edit template before submitting"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSubmitExistingToMeta(tpl.id)}
                            disabled={submittingTplId === tpl.id}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                          >
                            {submittingTplId === tpl.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            <span>Submit to Meta</span>
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteTemplate(tpl.id, tpl.name)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                        title="Delete template"
                        aria-label={`Delete template ${tpl.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PRE-APPROVED META LIBRARY (INSTANT APPROVAL) */}
      {viewMode === 'list' && studioTab === 'meta-library' && (
        <div className="space-y-5">
          {/* Library Filter Toolbar */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <label htmlFor="meta-lib-search" className="sr-only">
                Search pre-approved Meta library
              </label>
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="meta-lib-search"
                type="text"
                value={libSearch}
                onChange={(e) => setLibSearch(e.target.value)}
                placeholder="Search OTP, order confirmation, payment reminder..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter by topic"
                value={libTopic}
                onChange={(e) => setLibTopic(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
              >
                <option value="">All Topics / Categories</option>
                <option value="UTILITY">UTILITY</option>
                <option value="AUTHENTICATION">AUTHENTICATION (OTP)</option>
                <option value="ORDER_MANAGEMENT">Order Management</option>
                <option value="PAYMENTS">Payments &amp; Billing</option>
                <option value="APPOINTMENTS">Appointments</option>
                {availableTopics
                  .filter(
                    (t) =>
                      ![
                        'UTILITY',
                        'AUTHENTICATION',
                        'ORDER_MANAGEMENT',
                        'PAYMENTS',
                        'APPOINTMENTS',
                      ].includes(t)
                  )
                  .map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
              </select>

              <select
                aria-label="Filter by language"
                value={libLanguage}
                onChange={(e) => setLibLanguage(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
              >
                <option value="en_US">English (en_US)</option>
                <option value="en">English (en)</option>
                <option value="hi">Hindi (hi)</option>
                <option value="gu">Gujarati (gu)</option>
                <option value="ALL">All Languages</option>
              </select>
            </div>
          </div>

          {loadingLibrary ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3].map((sk) => (
                <div
                  key={sk}
                  className="h-60 rounded-3xl bg-white border border-slate-200 p-5 animate-pulse space-y-3"
                >
                  <div className="h-4 bg-slate-200 rounded w-1/2" />
                  <div className="h-28 bg-slate-100 rounded-2xl" />
                  <div className="h-8 bg-slate-200 rounded-xl w-full" />
                </div>
              ))}
            </div>
          ) : libraryError ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
              <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
              <h3 className="text-base font-black text-slate-900">
                Couldn&apos;t Load Meta Template Library
              </h3>
              <p className="text-xs text-slate-500">{libraryError}</p>
              <button
                type="button"
                onClick={loadMetaLibrary}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : libraryItems.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-3">
              <Sparkles className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="text-base font-black text-slate-900">
                No Matching Library Templates
              </h3>
              <p className="text-xs text-slate-500">
                Clear your search or topic filter to browse Meta&apos;s pre-approved templates.
              </p>
              <button
                type="button"
                onClick={() => {
                  setLibSearch('');
                  setLibTopic('');
                  setLibLanguage('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold cursor-pointer"
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {libraryItems.map((item) => (
                <div
                  key={`${item.name}_${item.language}`}
                  className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between space-y-4 hover:shadow-md transition-shadow"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-slate-900 font-mono break-all">
                          {item.name}
                        </h3>
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200">
                            {item.category}
                          </span>
                          {item.topic && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                              {item.topic}
                            </span>
                          )}
                          <span className="text-[10px] font-mono text-slate-500">
                            {item.language || 'en_US'}
                          </span>
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                          item.source === 'META_API'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-sky-50 text-sky-800 border-sky-200'
                        }`}
                      >
                        {item.source === 'META_API' ? 'Meta Official · Instant' : 'Ready Preset'}
                      </span>
                    </div>

                    {item.useCase && (
                      <p className="text-[11px] text-slate-500">{item.useCase}</p>
                    )}

                    {/* Mini WhatsApp Bubble Preview */}
                    <div className="p-3.5 rounded-2xl bg-[#E7FFDB]/70 border border-emerald-200/70 text-xs text-slate-900 space-y-2 shadow-xs">
                      {item.header && (
                        <div className="font-black text-slate-900 text-xs">{item.header}</div>
                      )}
                      <p className="leading-relaxed whitespace-pre-wrap text-xs">{item.body}</p>
                      {Array.isArray(item.buttons) && item.buttons.length > 0 && (
                        <div className="pt-2 border-t border-emerald-300/50 space-y-1">
                          {item.buttons.map((b, idx) => (
                            <div
                              key={idx}
                              className="py-1 px-2 rounded-lg bg-white/80 text-center text-[11px] font-bold text-[#00A884]"
                            >
                              {b.text}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => openUseLibraryModal(item)}
                    className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Use &amp; Instant-Approve</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: TEMPLATE BUILDER (Standard, Carousel & Limited-Time Offer) */}
      {viewMode === 'builder' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 shadow-xs space-y-5">
            {editingTemplateId && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-1 text-xs text-amber-950">
                <div className="font-black text-amber-900">
                  Editing Template: <span className="font-mono">{name}</span>
                </div>
                {editingRejectionReason && (
                  <p className="text-amber-800">
                    <strong>Previous Meta rejection:</strong> {editingRejectionReason}
                  </p>
                )}
              </div>
            )}

            {/* Format Selector: Standard vs Carousel vs Limited-Time Offer */}
            <div>
              <span className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-2">
                Template Format
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setTemplateFormat('STANDARD')}
                  className={`p-3.5 rounded-2xl border text-left text-xs transition-all cursor-pointer ${
                    templateFormat === 'STANDARD'
                      ? 'border-emerald-500 bg-emerald-50/70 text-emerald-950 font-bold'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <FileCode2 className="w-4 h-4 text-emerald-600 mb-1" />
                  <div className="font-bold">Standard Template</div>
                  <span className="text-[10px] text-slate-500 font-normal">
                    Utility, Marketing or OTP
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTemplateFormat('CAROUSEL');
                    setCategory('MARKETING');
                  }}
                  className={`p-3.5 rounded-2xl border text-left text-xs transition-all cursor-pointer ${
                    templateFormat === 'CAROUSEL'
                      ? 'border-emerald-500 bg-emerald-50/70 text-emerald-950 font-bold'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Layers className="w-4 h-4 text-purple-600 mb-1" />
                  <div className="font-bold">Multi-Card Carousel</div>
                  <span className="text-[10px] text-slate-500 font-normal">
                    Swipeable product cards
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setTemplateFormat('LIMITED_TIME_OFFER');
                    setCategory('MARKETING');
                  }}
                  className={`p-3.5 rounded-2xl border text-left text-xs transition-all cursor-pointer ${
                    templateFormat === 'LIMITED_TIME_OFFER'
                      ? 'border-emerald-500 bg-emerald-50/70 text-emerald-950 font-bold'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Timer className="w-4 h-4 text-amber-600 mb-1" />
                  <div className="font-bold">Limited-Time Offer</div>
                  <span className="text-[10px] text-slate-500 font-normal">
                    Countdown + Copy Coupon
                  </span>
                </button>
              </div>
            </div>

            {/* WABA Selector */}
            {accounts.length > 0 && (
              <div>
                <label
                  htmlFor="builder-waba-select"
                  className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                >
                  WhatsApp Business Account
                </label>
                <select
                  id="builder-waba-select"
                  value={selectedWabaId}
                  onChange={(e) => setSelectedWabaId(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} (ID: {a.wabaId})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Name, Category, Language */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-1">
                <label
                  htmlFor="builder-tpl-name"
                  className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                >
                  Template Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="builder-tpl-name"
                  type="text"
                  disabled={Boolean(editingTemplateId)}
                  value={name}
                  onChange={(e) =>
                    setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))
                  }
                  placeholder="order_update_v1"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono disabled:bg-slate-100 disabled:text-slate-500"
                />
                <span className="text-[10px] text-slate-400 mt-1 block">
                  Lowercase letters, numbers &amp; _
                </span>
              </div>

              <div>
                <label
                  htmlFor="builder-tpl-category"
                  className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                >
                  Category
                </label>
                <select
                  id="builder-tpl-category"
                  value={
                    templateFormat === 'STANDARD' ? category : 'MARKETING'
                  }
                  disabled={templateFormat !== 'STANDARD'}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold disabled:opacity-70"
                >
                  <option value="UTILITY">UTILITY (Transactional)</option>
                  <option value="AUTHENTICATION">AUTHENTICATION (OTP Code)</option>
                  <option value="MARKETING">MARKETING (Promotional)</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="builder-tpl-lang"
                  className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                >
                  Language Code
                </label>
                <select
                  id="builder-tpl-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold"
                >
                  <option value="en_US">English (US) - en_US</option>
                  <option value="en">English - en</option>
                  <option value="en_GB">English (UK) - en_GB</option>
                  <option value="hi">Hindi - hi</option>
                </select>
              </div>
            </div>

            {templateFormat === 'STANDARD' && category === 'AUTHENTICATION' ? (
              <div className="p-5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2 text-xs text-emerald-950">
                <div className="flex items-center gap-2 font-black text-emerald-900">
                  <KeyRound className="w-4 h-4 text-emerald-700" />
                  <span>Official Meta OTP Preset</span>
                </div>
                <p className="text-slate-700 leading-relaxed">
                  Meta mandates fixed preset text for <strong>AUTHENTICATION</strong> templates:
                  <code className="block mt-2 p-2.5 rounded-xl bg-white border border-emerald-200 font-mono text-xs">
                    *&#123;&#123;1&#125;&#125;* is your verification code. For your security, do not share this code.
                  </code>
                </p>
                <p className="text-[11px] text-slate-600">
                  Includes security recommendation, 10-minute code expiration footer, and one-click{' '}
                  <strong>Copy code</strong> OTP button.
                </p>
              </div>
            ) : (
              <>
                {templateFormat === 'STANDARD' && (
                  <div>
                    <label
                      htmlFor="builder-header-type"
                      className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                    >
                      Header (Optional)
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <select
                        id="builder-header-type"
                        value={headerType}
                        onChange={(e) => setHeaderType(e.target.value as any)}
                        className="px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold"
                      >
                        <option value="NONE">None</option>
                        <option value="TEXT">Text Header</option>
                        <option value="IMAGE">Image Header</option>
                        <option value="VIDEO">Video Header</option>
                        <option value="DOCUMENT">Document Header</option>
                      </select>
                      {headerType === 'TEXT' && (
                        <input
                          type="text"
                          aria-label="Header text"
                          value={headerText}
                          onChange={(e) => setHeaderText(e.target.value)}
                          placeholder="Order Confirmation #{{1}}"
                          className="sm:col-span-2 px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                        />
                      )}
                    </div>
                  </div>
                )}

                {templateFormat === 'LIMITED_TIME_OFFER' && (
                  <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-amber-900 flex items-center gap-1.5">
                        <Timer className="w-4 h-4 text-amber-600" />
                        <span>Limited-Time Offer Countdown Configuration</span>
                      </span>
                      <label className="inline-flex items-center gap-1.5 font-bold text-amber-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ltoHasExpiration}
                          onChange={(e) => setLtoHasExpiration(e.target.checked)}
                          className="accent-amber-600"
                        />
                        <span>Live Countdown Timer</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label
                          htmlFor="lto-headline"
                          className="block text-[11px] font-bold text-slate-700 mb-1"
                        >
                          Offer Badge (max 16 chars)
                        </label>
                        <input
                          id="lto-headline"
                          type="text"
                          maxLength={16}
                          value={ltoHeadline}
                          onChange={(e) => setLtoHeadline(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="lto-coupon"
                          className="block text-[11px] font-bold text-slate-700 mb-1"
                        >
                          Sample Coupon Code
                        </label>
                        <input
                          id="lto-coupon"
                          type="text"
                          maxLength={15}
                          value={ltoCouponCode}
                          onChange={(e) => setLtoCouponCode(e.target.value.toUpperCase())}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="lto-url"
                          className="block text-[11px] font-bold text-slate-700 mb-1"
                        >
                          CTA Destination URL
                        </label>
                        <input
                          id="lto-url"
                          type="url"
                          value={ltoShopUrl}
                          onChange={(e) => setLtoShopUrl(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Body */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="builder-body-textarea"
                      className="block text-xs font-bold uppercase text-slate-700 tracking-wider"
                    >
                      Message Body <span className="text-rose-500">*</span>
                    </label>
                    <button
                      type="button"
                      onClick={insertVariable}
                      className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 cursor-pointer"
                    >
                      + Add Variable &#123;&#123;n&#125;&#125;
                    </button>
                  </div>
                  <textarea
                    id="builder-body-textarea"
                    rows={4}
                    value={bodyText}
                    onChange={(e) => setBodyText(e.target.value)}
                    className={`w-full px-4 py-3 rounded-xl border text-xs leading-relaxed ${
                      bodyCompliance.isValid
                        ? 'border-slate-300'
                        : 'border-rose-400 bg-rose-50/30 focus:outline-none focus:ring-2 focus:ring-rose-500'
                    }`}
                  />
                  {!bodyCompliance.isValid ? (
                    <div className="mt-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-700 space-y-1">
                      {bodyCompliance.errors.map((errText, idx) => (
                        <div key={idx} className="flex items-start gap-1.5 font-semibold">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-600" />
                          <span>{errText}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                      <span>Passes Meta variable placement &amp; numbering checks</span>
                    </div>
                  )}
                </div>

                {/* Sample Variables */}
                {bodyVarTokens.length > 0 && (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="text-[11px] font-bold text-slate-700">
                      Sample Variable Values for Meta Approval (Required by Meta)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {bodyVarTokens.map((tok) => {
                        const num = tok.replace(/\D/g, '');
                        return (
                          <div key={tok}>
                            <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                              Example for {tok}
                            </label>
                            <input
                              type="text"
                              value={sampleVariables[num] || ''}
                              onChange={(e) =>
                                setSampleVariables((prev) => ({ ...prev, [num]: e.target.value }))
                              }
                              placeholder={`Sample for ${tok}`}
                              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Carousel Cards Editor */}
                {templateFormat === 'CAROUSEL' && (
                  <div className="p-4 rounded-2xl bg-purple-50/50 border border-purple-200 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-black text-purple-900 flex items-center gap-1.5">
                        <Layers className="w-4 h-4 text-purple-600" />
                        <span>Carousel Cards ({carouselCards.length}/5)</span>
                      </span>
                      {carouselCards.length < 5 && (
                        <button
                          type="button"
                          onClick={() =>
                            setCarouselCards([
                              ...carouselCards,
                              {
                                headerFormat: 'IMAGE',
                                bodyText: `Product Option #${carouselCards.length + 1}`,
                                buttonType: 'QUICK_REPLY',
                                buttonText: 'Select Option',
                                buttonUrl: 'https://emperorsmartsolutions.com',
                              },
                            ])
                          }
                          className="px-2.5 py-1 rounded-lg bg-purple-600 text-white text-[11px] font-bold cursor-pointer"
                        >
                          + Add Card
                        </button>
                      )}
                    </div>

                    <div className="space-y-3">
                      {carouselCards.map((card, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bg-white border border-purple-200/80 space-y-2.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-800">Card #{idx + 1}</span>
                            {carouselCards.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCarouselCards(carouselCards.filter((_, i) => i !== idx))
                                }
                                className="text-rose-600 text-[11px] font-bold"
                              >
                                Remove
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <select
                              aria-label={`Card ${idx + 1} media format`}
                              value={card.headerFormat}
                              onChange={(e) => {
                                const next = [...carouselCards];
                                next[idx] = {
                                  ...card,
                                  headerFormat: e.target.value as 'IMAGE' | 'VIDEO',
                                };
                                setCarouselCards(next);
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
                            >
                              <option value="IMAGE">Image Header</option>
                              <option value="VIDEO">Video Header</option>
                            </select>

                            <select
                              aria-label={`Card ${idx + 1} button type`}
                              value={card.buttonType}
                              onChange={(e) => {
                                const next = [...carouselCards];
                                next[idx] = {
                                  ...card,
                                  buttonType: e.target.value as 'QUICK_REPLY' | 'URL',
                                };
                                setCarouselCards(next);
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
                            >
                              <option value="QUICK_REPLY">Quick Reply CTA</option>
                              <option value="URL">Website URL CTA</option>
                            </select>

                            <input
                              type="text"
                              aria-label={`Card ${idx + 1} button text`}
                              value={card.buttonText}
                              onChange={(e) => {
                                const next = [...carouselCards];
                                next[idx] = { ...card, buttonText: e.target.value };
                                setCarouselCards(next);
                              }}
                              placeholder="Button label"
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
                            />
                          </div>

                          <input
                            type="text"
                            aria-label={`Card ${idx + 1} body text`}
                            value={card.bodyText}
                            onChange={(e) => {
                              const next = [...carouselCards];
                              next[idx] = { ...card, bodyText: e.target.value };
                              setCarouselCards(next);
                            }}
                            placeholder="Card description..."
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {templateFormat === 'STANDARD' && (
                  <div>
                    <label
                      htmlFor="builder-footer-input"
                      className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1.5"
                    >
                      Footer Text (Optional)
                    </label>
                    <input
                      id="builder-footer-input"
                      type="text"
                      value={footerText}
                      onChange={(e) => setFooterText(e.target.value)}
                      placeholder="Reply STOP to opt out"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                )}
              </>
            )}

            <div className="pt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isSubmitting || !name || !bodyCompliance.isValid}
                onClick={() => handleCreateTemplate(true)}
                className="px-6 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md shadow-emerald-600/20 flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>
                  {editingTemplateId
                    ? 'Save Fixes & Submit to Meta'
                    : 'Create & Submit for Meta Approval'}
                </span>
              </button>

              <button
                type="button"
                disabled={isSubmitting || !name || !bodyCompliance.isValid}
                onClick={() => handleCreateTemplate(false)}
                className="px-4 py-3 rounded-2xl border border-slate-300 hover:bg-slate-50 text-slate-700 font-bold text-xs disabled:opacity-50 cursor-pointer"
              >
                {editingTemplateId ? 'Save Draft Only' : 'Save Local Draft Only'}
              </button>
            </div>
          </div>

          {/* Live WhatsApp Handset Preview */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
            <div className="text-center">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 bg-white border border-slate-200 px-3 py-1 rounded-full shadow-xs">
                📱 Live Meta Template Preview
              </span>
            </div>

            {templateFormat === 'LIMITED_TIME_OFFER' && (
              <div className="max-w-[340px] mx-auto p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between text-xs text-amber-950 shadow-xs">
                <div className="flex items-center gap-2 font-black">
                  <Timer className="w-4 h-4 text-amber-600 animate-pulse" />
                  <span>{ltoHeadline || 'Limited-Time Offer'}</span>
                </div>
                {ltoHasExpiration && (
                  <span className="font-mono text-[11px] font-bold bg-amber-200/70 px-2 py-0.5 rounded">
                    23h 59m left
                  </span>
                )}
              </div>
            )}

            <WhatsAppChatMockup
              businessName={selectedAccountPhone?.verifiedName || selectedAccount?.name || orgName}
              headerType={
                templateFormat === 'LIMITED_TIME_OFFER'
                  ? 'IMAGE'
                  : templateFormat === 'CAROUSEL' || category === 'AUTHENTICATION'
                  ? 'NONE'
                  : headerType
              }
              headerText={
                templateFormat === 'STANDARD' && category !== 'AUTHENTICATION' && headerType === 'TEXT'
                  ? headerText.replace('{{1}}', sampleVariables['1'] || '1024')
                  : undefined
              }
              bodyText={previewBody}
              footerText={
                templateFormat === 'STANDARD'
                  ? category === 'AUTHENTICATION'
                    ? 'This code expires in 10 minutes.'
                    : footerText
                  : undefined
              }
              buttons={
                templateFormat === 'LIMITED_TIME_OFFER'
                  ? [
                      { type: 'QUICK_REPLY', text: `Copy Code: ${ltoCouponCode || 'OFFER'}` },
                      { type: 'URL', text: 'Shop Offer', url: ltoShopUrl },
                    ]
                  : templateFormat === 'CAROUSEL'
                  ? []
                  : category === 'AUTHENTICATION'
                  ? [{ type: 'QUICK_REPLY', text: 'Copy code' }]
                  : buttons
              }
              time="Just now"
            />

            {/* Swipeable Carousel Cards Preview */}
            {templateFormat === 'CAROUSEL' && (
              <div className="max-w-[340px] mx-auto space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 text-center">
                  Horizontal Carousel Cards Preview ({carouselCards.length})
                </div>
                <div className="flex gap-3 overflow-x-auto pb-2">
                  {carouselCards.map((card, idx) => (
                    <div
                      key={idx}
                      className="min-w-[210px] rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden shrink-0 text-xs"
                    >
                      <div className="h-24 bg-slate-100 flex flex-col items-center justify-center text-slate-400">
                        <ImageIcon className="w-6 h-6 mb-1" />
                        <span className="text-[10px] font-bold">{card.headerFormat}</span>
                      </div>
                      <div className="p-3 space-y-2">
                        <p className="text-[11px] text-slate-700 line-clamp-3 leading-snug">
                          {card.bodyText}
                        </p>
                        <div className="pt-2 border-t border-slate-100 text-center font-bold text-[#00A884] text-[11px]">
                          {card.buttonText || 'Action'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: 1-Click Use & Instant-Approve from Meta Library */}
      {selectedLibPreset && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-600" />
                <h3 className="text-base font-black text-slate-900 tracking-tight">
                  Use &amp; Instant-Approve Template
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLibPreset(null)}
                className="w-8 h-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#E7FFDB]/70 border border-emerald-200 text-xs text-slate-900 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono text-emerald-800 font-bold">
                  {selectedLibPreset.source === 'META_API' ? 'Meta Official:' : 'Ready Preset:'}{' '}
                  {selectedLibPreset.name}
                </span>
                <span className="text-[9px] font-bold uppercase px-2 py-0.5 rounded-full bg-white text-emerald-700 border border-emerald-200">
                  {selectedLibPreset.source === 'META_API' ? 'Instant Approval' : 'Standard Review'}
                </span>
              </div>
              {selectedLibPreset.header && (
                <div className="font-black text-slate-900 text-xs">{selectedLibPreset.header}</div>
              )}
              <p className="whitespace-pre-wrap leading-relaxed">{selectedLibPreset.body}</p>
            </div>

            {libModalError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-semibold text-rose-700 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                <span>{libModalError}</span>
              </div>
            )}

            <form onSubmit={handleCreateFromLibrary} className="space-y-4">
              <div>
                <label
                  htmlFor="lib-custom-name"
                  className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1"
                >
                  Template Name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="lib-custom-name"
                  type="text"
                  required
                  value={customLibName}
                  onChange={(e) =>
                    setCustomLibName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono"
                />
              </div>

              {libButtonInputs.some((b) => b.type === 'URL' || b.type === 'PHONE_NUMBER') && (
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="text-[11px] font-bold text-slate-700">
                    Button Destination Details (Required by Meta)
                  </div>
                  {libButtonInputs.map((btn, idx) => {
                    if (btn.type === 'URL') {
                      return (
                        <div key={idx}>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Website URL for &ldquo;{btn.text}&rdquo;
                          </label>
                          <input
                            type="url"
                            required
                            value={btn.url || ''}
                            onChange={(e) => {
                              const next = [...libButtonInputs];
                              next[idx] = { ...btn, url: e.target.value };
                              setLibButtonInputs(next);
                            }}
                            placeholder="https://yourdomain.com"
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                          />
                        </div>
                      );
                    }
                    if (btn.type === 'PHONE_NUMBER') {
                      return (
                        <div key={idx}>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Phone Number for &ldquo;{btn.text}&rdquo;
                          </label>
                          <input
                            type="tel"
                            required
                            value={btn.phoneNumber || ''}
                            onChange={(e) => {
                              const next = [...libButtonInputs];
                              next[idx] = { ...btn, phoneNumber: e.target.value };
                              setLibButtonInputs(next);
                            }}
                            placeholder="+919316872859"
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono"
                          />
                        </div>
                      );
                    }
                    return null;
                  })}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="lib-custom-cat"
                    className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="lib-custom-cat"
                    value={customLibCategory}
                    disabled={selectedLibPreset.source === 'META_API'}
                    onChange={(e) => setCustomLibCategory(e.target.value as any)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100 disabled:text-slate-600"
                  >
                    <option value="UTILITY">UTILITY</option>
                    <option value="AUTHENTICATION">AUTHENTICATION</option>
                    <option value="MARKETING">MARKETING</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="lib-custom-lang"
                    className="block text-xs font-bold uppercase text-slate-700 tracking-wider mb-1"
                  >
                    Language
                  </label>
                  <select
                    id="lib-custom-lang"
                    value={customLibLang}
                    disabled={selectedLibPreset.source === 'META_API'}
                    onChange={(e) => setCustomLibLang(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 text-xs font-bold disabled:bg-slate-100 disabled:text-slate-600"
                  >
                    <option value="en_US">en_US</option>
                    <option value="en">en</option>
                    <option value="hi">hi</option>
                    <option value="gu">gu</option>
                    {!['en_US', 'en', 'hi', 'gu'].includes(customLibLang) && (
                      <option value={customLibLang}>{customLibLang}</option>
                    )}
                  </select>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedLibPreset(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingFromLib || !customLibName.trim()}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {creatingFromLib && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Instant-Approve on Meta</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
