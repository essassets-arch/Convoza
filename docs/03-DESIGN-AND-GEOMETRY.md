# 03 — Product IA, Visual Direction & Screen Matrix (CONVOZA)

## 1. Bespoke Visual Direction
- **Brand Palette:** Deep Obsidian/Emerald (`#021812`, `#064e3b`) + Official WhatsApp Emerald (`#10B981`, `#25D366`) for Workspace & Marketing; High-Signal Rose/Crimson (`#E11D48`) accent for Super Admin Root Control Plane (`apps/admin`).
- **Theme Support:** Zero-flicker Dark & Light mode toggle across both `apps/dashboard` and `apps/admin`.

## 2. 4-Zone Sidebar Hierarchy (`ess-product-ui-craft`)
### Customer Dashboard (`apps/dashboard`)
1. **CORE:** `Dashboard` (clickable KPIs), `Shared Team Inbox` (+ WebRTC Softphone & AI Handoff), `Bulk Campaigns`, `Single Message`, `Template Builder` (+ Meta Pre-Approved Library, Carousel & LTO).
2. **MANAGEMENT:** `Contacts & Lists`, `WhatsApp Numbers` (+ Coexistence, Business Profile Drawer, QR & Chat Widget Drawer), `Voice Calls` (History, Consent & SIP/Voice-AI Routing Drawer).
3. **INSIGHTS:** `Analytics & CTWA` (Messaging Funnel + Click-to-WhatsApp Ad ROAS & CAPI).
4. **SYSTEM:** `AI & Automations` (4-Tab Workstation: Rule Flows, Custom LLM Agent, Knowledge Base, Store/ERP Connectors), `Billing & Quota`, `Team & Security` (+ Server-Side Agent Phone Masking).

### Super Admin (`apps/admin`)
1. **EXECUTIVE TELEMETRY:** `Command Center`
2. **TENANTS & WHATSAPP CLOUD:** `Organizations & KYC` (+ Verified Sender toggle), `Users & Live Sessions`, `Global WABAs & Numbers`, `Templates & Spam Shield`
3. **MONETIZATION & INFRA:** `Billing, Wallets & Meta Cost Sync` (+ Live `pricing_analytics` + 18% GST + Default LLM), `Resource & Queue Manager`, `Security Audit Logs`
