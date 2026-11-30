/**
 * CONVOZA Free Website WhatsApp Chat Widget (v1.0)
 * Lightweight (<4KB), Shadow-DOM isolated, XSS-safe, zero dependencies.
 * Docs & Customizer: https://convoza.emperorsmartsolutions.com/tools/whatsapp-chat-widget-generator
 */
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__CONVOZA_WA_WIDGET_MOUNTED__) return;
  window.__CONVOZA_WA_WIDGET_MOUNTED__ = true;

  var scriptEl =
    document.currentScript ||
    document.querySelector('script[src*="convoza-whatsapp.js"]');
  var cfg = window.ConvozaWidgetConfig || {};

  function attr(name, fallback) {
    if (scriptEl && scriptEl.getAttribute('data-' + name)) {
      return scriptEl.getAttribute('data-' + name);
    }
    if (cfg[name] !== undefined && cfg[name] !== null) {
      return String(cfg[name]);
    }
    return fallback;
  }

  var rawPhone = attr('phone', '916354351080').replace(/[^0-9]/g, '');
  var brandName = attr('brand', 'Support Desk');
  var subtitle = attr('subtitle', 'Typically replies within 2 minutes');
  var welcomeText = attr(
    'welcome',
    'Hi there! 👋 How can our team help you today?'
  );
  var prefillText = attr(
    'prefill',
    'Hello! I visited your website and have a quick question.'
  );
  var ctaText = attr('cta', 'Start WhatsApp Chat');
  var accentColor = attr('color', '#25D366');
  if (!/^#[0-9A-Fa-f]{3,8}$/.test(accentColor)) {
    accentColor = '#25D366';
  }
  var position = attr('position', 'right') === 'left' ? 'left' : 'right';
  var openByDefault = attr('open-by-default', 'false') === 'true';

  function mountWidget() {
    var host = document.createElement('div');
    host.id = 'convoza-whatsapp-widget-root';
    document.body.appendChild(host);

    var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;

    var style = document.createElement('style');
    style.textContent =
      ':host{all:initial;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}' +
      '.cvz-wrap{position:fixed;bottom:22px;' +
      position +
      ':22px;z-index:2147483000;display:flex;flex-direction:column;align-items:' +
      (position === 'left' ? 'flex-start' : 'flex-end') +
      ';gap:12px;}' +
      '.cvz-card{width:330px;max-width:calc(100vw - 36px);border-radius:20px;overflow:hidden;background:#ffffff;box-shadow:0 20px 50px rgba(2,24,18,0.24),0 2px 10px rgba(0,0,0,0.08);border:1px solid rgba(15,23,42,0.08);transform-origin:bottom ' +
      position +
      ';transition:opacity 0.22s ease,transform 0.22s ease;}' +
      '.cvz-card.cvz-closed{opacity:0;transform:scale(0.92) translateY(10px);pointer-events:none;position:absolute;bottom:70px;}' +
      '.cvz-card.cvz-open{opacity:1;transform:scale(1) translateY(0);pointer-events:auto;}' +
      '.cvz-head{background:#075E54;background:linear-gradient(135deg,#021812 0%,#075E54 100%);color:#ffffff;padding:16px 18px;display:flex;align-items:center;justify-content:space-between;gap:10px;}' +
      '.cvz-head-left{display:flex;align-items:center;gap:11px;min-width:0;}' +
      '.cvz-avatar{width:40px;height:40px;border-radius:999px;background:' +
      accentColor +
      ';color:#021812;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:16px;flex-shrink:0;position:relative;}' +
      '.cvz-dot{position:absolute;right:0;bottom:0;width:10px;height:10px;border-radius:999px;background:#25D366;border:2px solid #075E54;}' +
      '.cvz-title{font-size:14.5px;font-weight:700;line-height:1.25;color:#ffffff;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
      '.cvz-sub{font-size:11.5px;color:#a7f3d0;margin:2px 0 0 0;line-height:1.3;}' +
      '.cvz-close{background:rgba(255,255,255,0.12);border:none;color:#ffffff;width:28px;height:28px;border-radius:999px;cursor:pointer;font-size:16px;line-height:1;display:flex;align-items:center;justify-content:center;}' +
      '.cvz-body{background:#efeae2;padding:18px 16px;}' +
      '.cvz-bubble{background:#ffffff;color:#0f172a;padding:12px 14px;border-radius:0 14px 14px 14px;font-size:13.5px;line-height:1.48;box-shadow:0 1px 2px rgba(0,0,0,0.08);max-width:90%;white-space:pre-line;}' +
      '.cvz-time{font-size:10.5px;color:#64748b;text-align:right;margin-top:5px;}' +
      '.cvz-foot{padding:14px 16px 12px;background:#ffffff;display:flex;flex-direction:column;gap:8px;}' +
      '.cvz-cta{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:11px 16px;border-radius:999px;background:' +
      accentColor +
      ';color:#021812;font-weight:800;font-size:13.5px;text-decoration:none;box-sizing:border-box;box-shadow:0 6px 18px rgba(37,211,102,0.28);transition:filter 0.18s ease;}' +
      '.cvz-cta:hover{filter:brightness(0.96);}' +
      '.cvz-credit{text-align:center;font-size:10.5px;color:#64748b;}' +
      '.cvz-credit a{color:#059669;font-weight:700;text-decoration:none;}' +
      '.cvz-credit a:hover{text-decoration:underline;}' +
      '.cvz-fab{width:58px;height:58px;border-radius:999px;border:none;cursor:pointer;background:' +
      accentColor +
      ';color:#021812;display:flex;align-items:center;justify-content:center;box-shadow:0 12px 28px rgba(2,24,18,0.28);transition:transform 0.2s ease;}' +
      '.cvz-fab:hover{transform:scale(1.06);}';

    var wrap = document.createElement('div');
    wrap.className = 'cvz-wrap';

    var card = document.createElement('div');
    card.className = 'cvz-card ' + (openByDefault ? 'cvz-open' : 'cvz-closed');

    var head = document.createElement('div');
    head.className = 'cvz-head';

    var headLeft = document.createElement('div');
    headLeft.className = 'cvz-head-left';

    var avatar = document.createElement('div');
    avatar.className = 'cvz-avatar';
    avatar.textContent = (brandName || 'C').charAt(0).toUpperCase();
    var dot = document.createElement('span');
    dot.className = 'cvz-dot';
    avatar.appendChild(dot);

    var meta = document.createElement('div');
    meta.style.minWidth = '0';
    var titleEl = document.createElement('p');
    titleEl.className = 'cvz-title';
    titleEl.textContent = brandName;
    var subEl = document.createElement('p');
    subEl.className = 'cvz-sub';
    subEl.textContent = subtitle;
    meta.appendChild(titleEl);
    meta.appendChild(subEl);

    headLeft.appendChild(avatar);
    headLeft.appendChild(meta);

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'cvz-close';
    closeBtn.setAttribute('aria-label', 'Close WhatsApp chat');
    closeBtn.textContent = '×';

    head.appendChild(headLeft);
    head.appendChild(closeBtn);

    var body = document.createElement('div');
    body.className = 'cvz-body';
    var bubble = document.createElement('div');
    bubble.className = 'cvz-bubble';
    bubble.textContent = welcomeText;
    var time = document.createElement('div');
    time.className = 'cvz-time';
    time.textContent = 'Online now';
    bubble.appendChild(time);
    body.appendChild(bubble);

    var foot = document.createElement('div');
    foot.className = 'cvz-foot';
    var cta = document.createElement('a');
    cta.className = 'cvz-cta';
    cta.href =
      'https://wa.me/' +
      rawPhone +
      (prefillText ? '?text=' + encodeURIComponent(prefillText) : '');
    cta.target = '_blank';
    cta.rel = 'noopener noreferrer';
    cta.textContent = ctaText + ' →';

    var credit = document.createElement('div');
    credit.className = 'cvz-credit';
    credit.appendChild(document.createTextNode('Powered by '));
    var creditLink = document.createElement('a');
    creditLink.href =
      'https://convoza.emperorsmartsolutions.com/tools/whatsapp-chat-widget-generator?utm_source=widget_badge';
    creditLink.target = '_blank';
    creditLink.rel = 'noopener';
    creditLink.textContent = 'CONVOZA Official API';
    credit.appendChild(creditLink);

    foot.appendChild(cta);
    foot.appendChild(credit);

    card.appendChild(head);
    card.appendChild(body);
    card.appendChild(foot);

    var fab = document.createElement('button');
    fab.type = 'button';
    fab.className = 'cvz-fab';
    fab.setAttribute('aria-label', 'Chat with us on WhatsApp');
    fab.innerHTML =
      '<svg viewBox="0 0 32 32" width="28" height="28" fill="#ffffff" aria-hidden="true"><path d="M16.004 3.2c-7.068 0-12.8 5.732-12.8 12.8 0 2.256.588 4.46 1.706 6.404L3.096 28.8l6.556-1.72a12.74 12.74 0 0 0 6.352 1.688h.006c7.066 0 12.794-5.732 12.794-12.8 0-3.42-1.332-6.636-3.75-9.054A12.712 12.712 0 0 0 16.004 3.2zm0 23.408h-.004a10.6 10.6 0 0 1-5.404-1.48l-.388-.23-3.89 1.02 1.038-3.792-.252-.402a10.584 10.584 0 0 1-1.624-5.644c0-5.856 4.766-10.62 10.628-10.62 2.838 0 5.506 1.106 7.512 3.114a10.556 10.556 0 0 1 3.11 7.514c0 5.858-4.768 10.52-10.726 10.52zm5.828-7.956c-.32-.16-1.89-.932-2.182-1.038-.292-.106-.506-.16-.718.16-.214.32-.826 1.038-1.012 1.252-.186.212-.372.24-.692.08-.32-.16-1.348-.496-2.568-1.584-.95-.846-1.59-1.892-1.776-2.212-.186-.32-.02-.492.14-.652.144-.142.32-.372.48-.558.16-.186.212-.32.32-.532.106-.214.054-.4-.026-.56-.08-.16-.718-1.73-.984-2.37-.26-.622-.524-.538-.718-.548l-.612-.01c-.212 0-.558.08-.852.4-.292.32-1.118 1.092-1.118 2.662s1.144 3.088 1.304 3.3c.16.214 2.252 3.438 5.456 4.822.762.33 1.356.526 1.82.674.764.242 1.46.208 2.01.126.614-.092 1.89-.772 2.156-1.518.266-.746.266-1.384.186-1.518-.08-.132-.292-.212-.612-.372z"/></svg>';

    var isOpen = openByDefault;
    function toggle(nextState) {
      isOpen = typeof nextState === 'boolean' ? nextState : !isOpen;
      card.className = 'cvz-card ' + (isOpen ? 'cvz-open' : 'cvz-closed');
    }

    fab.addEventListener('click', function () {
      toggle();
    });
    closeBtn.addEventListener('click', function () {
      toggle(false);
    });

    wrap.appendChild(card);
    wrap.appendChild(fab);
    root.appendChild(style);
    root.appendChild(wrap);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountWidget);
  } else {
    mountWidget();
  }
})();
