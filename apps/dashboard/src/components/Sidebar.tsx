'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { WhatsAppIcon } from '@convoza/ui';
import { apiFetch } from '../lib/api';
import {
  ACTIVE_PHONE_EVENT,
  WHATSAPP_ACCOUNTS_CHANGED_EVENT,
  extractConnectedPhones,
  formatQualityLabel,
  formatTierLabel,
  getStoredActivePhoneId,
} from '../lib/active-phone';
import {
  LayoutDashboard,
  Smartphone,
  FileCode2,
  Users2,
  Send,
  Flame,
  Inbox,
  Bot,
  BarChart3,
  CreditCard,
  Settings,
  ShieldCheck,
  PhoneCall,
  GitBranch,
  X,
} from 'lucide-react';

interface NavItem {
  name: string;
  href: string;
  icon: any;
  badge?: string;
  badgeColor?: string;
}

interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen = false, onClose }) => {
  const pathname = usePathname();
  const [orgName, setOrgName] = useState('Workspace');
  const [hasConnectedPhone, setHasConnectedPhone] = useState(false);
  const [connectedCount, setConnectedCount] = useState(0);
  const [phoneDisplay, setPhoneDisplay] = useState('No Active Number');
  const [phoneTier, setPhoneTier] = useState('Connect WhatsApp Number');
  const [openConversations, setOpenConversations] = useState(0);
  const [activeCampaigns, setActiveCampaigns] = useState(0);
  const [planTier, setPlanTier] = useState<string>('');

  useEffect(() => {
    try {
      const storedOrg = localStorage.getItem('convoza_org_name');
      if (storedOrg) setOrgName(storedOrg);
      const isSessionActive = localStorage.getItem('convoza_session_active') === '1';
      if (!isSessionActive) return;

      let loadedPhones: any[] = [];
      const applySelectedPhone = (activeId: string) => {
        const picked =
          (activeId !== 'ALL' ? loadedPhones.find((x: any) => x.phoneNumberId === activeId) : null) ||
          loadedPhones[0];
        if (picked) {
          const q = formatQualityLabel(picked.qualityRating);
          setHasConnectedPhone(true);
          setPhoneDisplay(picked.displayPhoneNumber);
          setPhoneTier(`${formatTierLabel(picked.messagingLimitTier)} • ${q.label}`);
        } else {
          setHasConnectedPhone(false);
          setPhoneDisplay('No Active Number');
          setPhoneTier('Connect WhatsApp Number');
        }
      };

      const applyAccountsList = (list: any[]) => {
        loadedPhones = extractConnectedPhones(list);
        setConnectedCount(loadedPhones.length);
        applySelectedPhone(getStoredActivePhoneId());
      };

      const onPhoneSwitch = (e: Event) => {
        const next = (e as CustomEvent)?.detail?.phoneNumberId || 'ALL';
        applySelectedPhone(next);
      };

      const onAccountsChanged = (e: Event) => {
        const detailAccounts = (e as CustomEvent)?.detail?.accounts;
        if (Array.isArray(detailAccounts)) {
          applyAccountsList(detailAccounts);
          return;
        }
        apiFetch<any[]>('/whatsapp/accounts')
          .then((list) => applyAccountsList(Array.isArray(list) ? list : []))
          .catch(() => {});
      };

      window.addEventListener(ACTIVE_PHONE_EVENT, onPhoneSwitch);
      window.addEventListener(WHATSAPP_ACCOUNTS_CHANGED_EVENT, onAccountsChanged);

      Promise.allSettled([
        apiFetch<any[]>('/whatsapp/accounts'),
        apiFetch<any>('/analytics/dashboard'),
        apiFetch<any>('/billing/usage'),
      ]).then(([accOutcome, dashOutcome, usageOutcome]) => {
        if (accOutcome.status === 'fulfilled') {
          const list = Array.isArray(accOutcome.value) ? accOutcome.value : [];
          applyAccountsList(list);
        }

        if (dashOutcome.status === 'fulfilled' && dashOutcome.value) {
          const d = dashOutcome.value;
          setOpenConversations(Number(d.openConversations ?? 0));
          setActiveCampaigns(Number(d.activeCampaigns ?? 0));
        }

        if (usageOutcome.status === 'fulfilled' && usageOutcome.value) {
          const u = usageOutcome.value;
          if (u.tier) {
            setPlanTier(String(u.tier).toUpperCase());
          }
        }
      });

      return () => {
        window.removeEventListener(ACTIVE_PHONE_EVENT, onPhoneSwitch);
        window.removeEventListener(WHATSAPP_ACCOUNTS_CHANGED_EVENT, onAccountsChanged);
      };
    } catch {}
  }, []);

  const navSections: { title: string; dividerBefore?: boolean; items: NavItem[] }[] = [
    {
      title: 'CORE',
      items: [
        { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
        {
          name: 'Shared Team Inbox',
          href: '/dashboard/inbox',
          icon: Inbox,
          badge: openConversations > 0 ? `${openConversations} Open` : undefined,
          badgeColor: 'bg-emerald-500 text-slate-950 font-bold border-emerald-400',
        },
        {
          name: 'AI Chatbot',
          href: '/dashboard/automations',
          icon: Bot,
        },
        {
          name: 'Bulk Campaigns',
          href: '/dashboard/campaigns',
          icon: Flame,
          badge: activeCampaigns > 0 ? `${activeCampaigns} Active` : undefined,
          badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
        },
        {
          name: 'Drip Sequences',
          href: '/dashboard/sequences',
          icon: GitBranch,
        },
        { name: 'Single Message', href: '/dashboard/messages', icon: Send },
        {
          name: 'Template Builder',
          href: '/dashboard/templates',
          icon: FileCode2,
        },
      ],
    },
    {
      title: 'MANAGEMENT',
      items: [
        { name: 'Contacts & Lists', href: '/dashboard/contacts', icon: Users2 },
        {
          name: 'WhatsApp Numbers',
          href: '/dashboard/whatsapp',
          icon: Smartphone,
          badge: connectedCount > 0 ? `${connectedCount} Live` : undefined,
          badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
        },
        {
          name: 'Voice Calls',
          href: '/dashboard/calls',
          icon: PhoneCall,
        },
      ],
    },
    {
      title: 'INSIGHTS',
      items: [
        { name: 'Analytics & CTWA', href: '/dashboard/analytics', icon: BarChart3 },
      ],
    },
    {
      title: 'SYSTEM',
      dividerBefore: true,
      items: [
        {
          name: 'Billing & Quota',
          href: '/dashboard/billing',
          icon: CreditCard,
          badge: planTier || undefined,
          badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
        },
        { name: 'Team & Security', href: '/dashboard/settings', icon: Settings },
      ],
    },
  ];

  return (
    <>
      {/* Mobile Drawer Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs z-40 lg:hidden transition-opacity"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#04190e] border-r border-[#bfe8cb]/15 flex flex-col justify-between shrink-0 text-[#b7cebf] select-none shadow-2xl lg:shadow-xl transform transition-transform duration-200 ease-in-out lg:static lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="overflow-y-auto">
          {/* Brand Header */}
          <div className="h-16 flex items-center justify-between px-4 border-b border-white/10 bg-[#04190e]/95 sticky top-0 backdrop-blur z-10">
            <Link
              href="/dashboard"
              onClick={onClose}
              className="flex items-center gap-2.5 group min-w-0"
            >
              <div className="bg-white rounded-xl px-2 py-1 shadow-md shrink-0 group-hover:scale-[1.03] transition-transform duration-200">
                <img
                  src="/wa-ignite/images/wa-ignite-logo.png"
                  width={500}
                  height={400}
                  alt="WA IGNITE"
                  className="h-7 w-auto object-contain block"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-extrabold tracking-tight text-white">WA IGNITE</span>
                  <span className="text-[9px] font-bold uppercase tracking-wider bg-[#138a24]/30 text-[#b7f578] px-1.5 py-0.5 rounded-full border border-[#6ce000]/30">
                    Live
                  </span>
                </div>
                <span className="block text-[10px] text-[#8fb09c] font-medium tracking-wide truncate max-w-[116px]">
                  {orgName}
                </span>
              </div>
            </Link>

            {/* Mobile Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="lg:hidden p-1.5 rounded-xl text-[#8fb09c] hover:text-white hover:bg-[#0b331d] transition-colors cursor-pointer"
              aria-label="Close sidebar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Sections */}
          <div className="p-3 space-y-5">
            {navSections.map((section, idx) => (
              <div
                key={idx}
                className={`space-y-1 ${section.dividerBefore ? 'pt-3 border-t border-white/10' : ''}`}
              >
                <div className="px-3 pb-1 text-[10px] font-bold text-[#7c9686] tracking-wider">
                  {section.title}
                </div>
                {section.items.map((item) => {
                  const isActive =
                    item.href === '/dashboard'
                      ? pathname === '/dashboard'
                      : pathname === item.href || pathname?.startsWith(`${item.href}/`);
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={onClose}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all duration-150 group ${
                        isActive
                          ? 'bg-gradient-to-r from-[#138a24] to-[#0b5a1e] text-white border border-[#6ce000]/30 shadow-[0_6px_18px_rgba(19,138,36,0.32)]'
                          : 'text-[#b7cebf]/85 hover:text-white hover:bg-[#0b331d]/70'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <Icon
                          className={`w-4 h-4 transition-colors ${
                            isActive ? 'text-[#b7f578]' : 'text-[#8fb09c] group-hover:text-[#6ce000]'
                          }`}
                        />
                        <span>{item.name}</span>
                      </div>

                      {item.badge && (
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded-full border ${
                            item.badgeColor || 'bg-[#0b331d] text-[#d5e5db] border-white/15'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Footer Info & Quality Tier Pill */}
        <div className="p-3.5 border-t border-white/10 bg-[#03120a]/80 space-y-2">
          <Link
            href="/dashboard/whatsapp"
            onClick={onClose}
            className="flex items-center justify-between text-xs bg-[#062415] hover:bg-[#0b331d] border border-[#bfe8cb]/15 rounded-xl p-2.5 transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  hasConnectedPhone ? 'bg-[#6ce000] animate-pulse' : 'bg-[#7c9686]'
                }`}
              />
              <div className="leading-none min-w-0">
                <span className="text-[11px] font-bold text-white block truncate">{phoneDisplay}</span>
                <span
                  className={`text-[9px] font-medium block mt-0.5 truncate ${
                    hasConnectedPhone ? 'text-[#b7f578]' : 'text-[#8fb09c]'
                  }`}
                >
                  {phoneTier}
                </span>
              </div>
            </div>
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${hasConnectedPhone ? 'text-[#6ce000]' : 'text-[#7c9686]'}`}
            />
          </Link>

          <div className="flex items-center justify-between px-1 text-[10px] text-[#7c9686]">
            <span>WA IGNITE • Live</span>
            <span className="text-[#b7f578] flex items-center gap-1 font-medium">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  hasConnectedPhone ? 'bg-[#6ce000]' : 'bg-[#7c9686]'
                }`}
              />
              {hasConnectedPhone ? 'Connected' : 'Standby'}
            </span>
          </div>
        </div>
      </aside>
    </>
  );
};
