import { ImageResponse } from 'next/og';

export const runtime = 'edge';
export const alt =
  'CONVOZA — Official Meta WhatsApp Business Cloud API v20.0 Automation SaaS (₹0 Markup)';
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundColor: '#021812',
          backgroundImage:
            'radial-gradient(circle at 18% 22%, rgba(37, 211, 102, 0.24) 0%, rgba(2, 24, 18, 0) 48%), radial-gradient(circle at 86% 78%, rgba(18, 140, 126, 0.28) 0%, rgba(2, 24, 18, 0) 52%)',
          padding: '56px 64px',
          fontFamily: 'sans-serif',
          color: '#ffffff',
          position: 'relative',
        }}
      >
        {/* Top Row: Brand Identity + Official Meta API Pill */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '54px',
                height: '54px',
                borderRadius: '14px',
                backgroundColor: '#25D366',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#021812',
                fontSize: '28px',
                fontWeight: 900,
              }}
            >
              C
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span
                style={{
                  fontSize: '30px',
                  fontWeight: 900,
                  letterSpacing: '-0.03em',
                  color: '#ffffff',
                }}
              >
                CONVOZA
              </span>
              <span
                style={{
                  fontSize: '13px',
                  fontWeight: 600,
                  color: '#6ee7b7',
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                }}
              >
                by Emperor Smart Solutions
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 20px',
              borderRadius: '999px',
              backgroundColor: 'rgba(6, 78, 59, 0.72)',
              border: '1px solid rgba(37, 211, 102, 0.45)',
              color: '#a7f3d0',
              fontSize: '16px',
              fontWeight: 700,
            }}
          >
            <div
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '999px',
                backgroundColor: '#25D366',
                display: 'flex',
              }}
            />
            <span>Official Meta WhatsApp Cloud API v20.0</span>
          </div>
        </div>

        {/* Center Headline */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '18px',
            maxWidth: '980px',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              fontSize: '60px',
              fontWeight: 900,
              lineHeight: 1.1,
              letterSpacing: '-0.03em',
              color: '#ffffff',
            }}
          >
            <span>WhatsApp Business Automation</span>
            <span style={{ color: '#25D366' }}>
              ₹0.00 Message Markup. Zero Ban Risk.
            </span>
          </div>

          <div
            style={{
              fontSize: '23px',
              lineHeight: 1.45,
              color: '#cbd5e1',
              maxWidth: '900px',
              display: 'flex',
            }}
          >
            50–250+ msg/s Bulk Broadcasts • Multi-Agent Masked Shared Inbox • AI
            Flows &amp; COD Recovery • Miracle ERP, IndiaMART &amp; Shopify Sync
          </div>
        </div>

        {/* Bottom Metric Pills + Domain */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            paddingTop: '24px',
            borderTop: '1px solid rgba(52, 211, 153, 0.22)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            {[
              'Plans from ₹1,999/mo',
              '2-Min Meta Embedded Signup',
              'Phone Masking Privacy',
              '14-Day Free Trial',
            ].map((pill) => (
              <div
                key={pill}
                style={{
                  display: 'flex',
                  padding: '8px 16px',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(15, 23, 42, 0.65)',
                  border: '1px solid rgba(52, 211, 153, 0.28)',
                  color: '#e2e8f0',
                  fontSize: '15px',
                  fontWeight: 700,
                }}
              >
                {pill}
              </div>
            ))}
          </div>

          <div
            style={{
              fontSize: '16px',
              fontWeight: 700,
              color: '#34d399',
              display: 'flex',
            }}
          >
            convoza.emperorsmartsolutions.com
          </div>
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
