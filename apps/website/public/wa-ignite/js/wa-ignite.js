(() => {
  'use strict';

  const CONSENT_STORAGE_KEY = 'wa_ignite_cookie_consent_v1';
  const CONVOZA_CONSENT_STORAGE_KEY = 'convoza_cookie_consent_v1';

  /* ------------------------------------------------------------------
     0. CONVOZA Backend API, Portal URLs & Bot Shield Helpers
     ------------------------------------------------------------------ */
  function getApiBaseUrl() {
    const rt = window.__WA_IGNITE_RUNTIME__ || {};
    if (rt.apiBaseUrl) return String(rt.apiBaseUrl).replace(/\/$/, '');
    const { protocol, hostname, port, origin } = window.location;
    if (port === '3000' || port === '3001' || port === '3002') {
      return `${protocol}//${hostname}:4000/api/v1`;
    }
    return `${origin}/api/v1`;
  }

  function getPortalUrls() {
    const rt = window.__WA_IGNITE_RUNTIME__ || {};
    const { protocol, hostname, port } = window.location;
    if (port === '3000') {
      return {
        dashboard: rt.dashboardUrl || `${protocol}//${hostname}:3001/dashboard`,
        admin: rt.adminUrl || `${protocol}//${hostname}:3002/admin`,
      };
    }
    return {
      dashboard: rt.dashboardUrl || '/dashboard',
      admin: rt.adminUrl || '/admin',
    };
  }

  async function sha256HexBrowser(input) {
    const bytes = new TextEncoder().encode(input);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', bytes);
    const arr = Array.from(new Uint8Array(hashBuffer));
    return arr.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async function resolveBotShieldPayload(action, email) {
    try {
      const qs = new URLSearchParams({ action });
      if (email) qs.set('email', email.trim().toLowerCase());
      const res = await fetch(`${getApiBaseUrl()}/auth/bot-challenge?${qs.toString()}`, {
        credentials: 'include',
      });
      const json = await res.json().catch(() => ({}));
      const data = json?.data || json;

      if (data?.mode === 'POW' && data?.pow) {
        const pow = data.pow;
        const target = '0'.repeat(Math.max(1, Number(pow.difficulty) || 3));
        let nonce = 0;
        while (nonce < 2000000) {
          const candidate = String(nonce);
          const digest = await sha256HexBrowser(`${pow.prefix}:${candidate}`);
          if (digest.startsWith(target)) {
            return {
              powSolution: {
                challengeId: pow.challengeId,
                difficulty: pow.difficulty,
                expiresAtMs: pow.expiresAtMs,
                signature: pow.signature,
                nonce: candidate,
              },
            };
          }
          nonce++;
        }
      }
    } catch {
      // Server enforces validation if a challenge is required
    }
    return {};
  }

  function initConvozaSessionNavbar() {
    const guestNodes = document.querySelectorAll('[data-wa-auth-guest]');
    const userNodes = document.querySelectorAll('[data-wa-auth-user]');
    const dashboardLinks = document.querySelectorAll('[data-wa-dashboard-link]');
    const adminLinks = document.querySelectorAll('[data-wa-admin-link]');
    const logoutBtns = document.querySelectorAll('[data-wa-logout-btn]');

    const urls = getPortalUrls();
    dashboardLinks.forEach((link) => {
      link.setAttribute('href', urls.dashboard);
    });
    adminLinks.forEach((link) => {
      link.setAttribute('href', urls.admin);
    });

    function syncAuthUi() {
      let user = null;
      try {
        const hasSession =
          window.localStorage.getItem('convoza_session_active') === '1' ||
          Boolean(window.localStorage.getItem('convoza_user'));
        const rawUser = window.localStorage.getItem('convoza_user');
        if (hasSession && rawUser) {
          user = JSON.parse(rawUser);
        }
      } catch {
        user = null;
      }

      const isSignedIn = Boolean(user);
      guestNodes.forEach((el) => {
        el.hidden = isSignedIn;
      });
      userNodes.forEach((el) => {
        el.hidden = !isSignedIn;
      });
      adminLinks.forEach((el) => {
        el.hidden = !(isSignedIn && user && user.isSuperAdmin === true);
      });
    }

    logoutBtns.forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await fetch(`${getApiBaseUrl()}/auth/logout`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          }).catch(() => {});
        } catch {
          // Always clear local UI state on logout
        }
        try {
          window.localStorage.removeItem('convoza_session_active');
          window.localStorage.removeItem('convoza_access_token');
          window.localStorage.removeItem('convoza_refresh_token');
          window.localStorage.removeItem('convoza_user');
          window.localStorage.removeItem('convoza_org_id');
          window.localStorage.removeItem('convoza_org_name');
          window.sessionStorage.removeItem('convoza_csrf');
        } catch {}
        syncAuthUi();
      });
    });

    syncAuthUi();
    window.addEventListener('storage', syncAuthUi);
  }

  /* ------------------------------------------------------------------
     1. Feature Category Filter Tabs
     ------------------------------------------------------------------ */
  function initFeatureFilters() {
    const buttons = document.querySelectorAll('[data-wa-filter]');
    const cards = document.querySelectorAll('[data-wa-category]');
    if (!buttons.length || !cards.length) return;

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const selected = btn.getAttribute('data-wa-filter');
        buttons.forEach((b) => {
          const active = b === btn;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });

        cards.forEach((card) => {
          const cat = card.getAttribute('data-wa-category');
          const show = selected === 'all' || cat === selected;
          card.classList.toggle('is-hidden', !show);
        });

        if (window.ScrollTrigger && typeof window.ScrollTrigger.refresh === 'function') {
          window.ScrollTrigger.refresh();
        }
      });
    });
  }

  /* ------------------------------------------------------------------
     2. Accessible 5-Item FAQ Accordion
     ------------------------------------------------------------------ */
  function initFaqAccordion() {
    const cards = document.querySelectorAll('.wa-faq-card');
    if (!cards.length) return;

    cards.forEach((card, idx) => {
      const trigger = card.querySelector('.wa-faq-trigger');
      const panel = card.querySelector('.wa-faq-panel');
      if (!trigger || !panel) return;

      // Open the first FAQ by default so visitors immediately see rich content
      if (idx === 0) {
        card.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
      }

      trigger.addEventListener('click', () => {
        const willOpen = !card.classList.contains('is-open');
        cards.forEach((other) => {
          if (other !== card) {
            other.classList.remove('is-open');
            const otherTrigger = other.querySelector('.wa-faq-trigger');
            if (otherTrigger) otherTrigger.setAttribute('aria-expanded', 'false');
          }
        });

        card.classList.toggle('is-open', willOpen);
        trigger.setAttribute('aria-expanded', String(willOpen));
      });
    });
  }

  /* ------------------------------------------------------------------
     3. Book a Free Demo / Get Started Modal
     ------------------------------------------------------------------ */
  function initDemoModal() {
    const backdrop = document.getElementById('waDemoModal');
    if (!backdrop) return;

    const closeBtn = backdrop.querySelector('[data-wa-modal-close]');
    const form = document.getElementById('waDemoForm');
    const planSelect = document.getElementById('waPlanInput');
    const modalHeading = document.getElementById('waDemoModalTitle');
    const formWrapper = document.getElementById('waDemoFormWrap');
    const successPanel = document.getElementById('waDemoSuccess');
    const successSummary = document.getElementById('waDemoSuccessSummary');
    const submitBtn = document.getElementById('waDemoSubmit');
    const resetBtn = document.getElementById('waDemoResetBtn');
    const formErrorEl = document.getElementById('waDemoFormError');

    let lastTriggerEl = null;

    function openModal(planLabel, modeTitle, triggerEl) {
      lastTriggerEl = triggerEl || document.activeElement;
      if (formErrorEl) {
        formErrorEl.textContent = '';
        formErrorEl.hidden = true;
      }
      if (planSelect && planLabel) {
        const option = Array.from(planSelect.options).find(
          (opt) => opt.value.toLowerCase() === planLabel.toLowerCase()
        );
        if (option) planSelect.value = option.value;
      }
      if (modalHeading) {
        modalHeading.textContent = modeTitle || 'Book Your Free WA IGNITE Demo';
      }
      if (formWrapper && successPanel) {
        formWrapper.style.display = 'block';
        successPanel.classList.remove('is-visible');
      }
      backdrop.classList.add('is-open');
      backdrop.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';

      const firstInput = form && form.querySelector('input');
      if (firstInput) setTimeout(() => firstInput.focus(), 80);
    }

    function closeModal() {
      // Move focus out of modal BEFORE hiding from assistive tech to prevent aria-hidden focus warning
      if (document.activeElement && backdrop.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (window.location.hash === '#demo' && window.history && window.history.replaceState) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      if (lastTriggerEl && typeof lastTriggerEl.focus === 'function' && document.contains(lastTriggerEl)) {
        lastTriggerEl.focus({ preventScroll: true });
      }
    }

    document.querySelectorAll('[data-wa-open-demo]').forEach((trigger) => {
      trigger.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const plan = trigger.getAttribute('data-wa-plan') || 'Growth Plan';
        const heading = trigger.getAttribute('data-wa-modal-heading') || 'Book Your Free WA IGNITE Demo';
        openModal(plan, heading, trigger);
      });
    });

    function checkDemoHash() {
      if (window.location.hash === '#demo') {
        openModal('Growth Plan', 'Book Your Free WA IGNITE Demo');
      }
    }
    checkDemoHash();
    window.addEventListener('hashchange', checkDemoHash);

    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (resetBtn) resetBtn.addEventListener('click', closeModal);

    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeModal();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && backdrop.classList.contains('is-open')) {
        closeModal();
      }
    });

    if (form) {
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const nameInput = document.getElementById('waNameInput');
        const businessInput = document.getElementById('waBusinessInput');
        const emailInput = document.getElementById('waEmailInput');
        const phoneInput = document.getElementById('waPhoneInput');

        if (formErrorEl) {
          formErrorEl.textContent = '';
          formErrorEl.hidden = true;
        }

        const fields = [
          { el: nameInput, errId: 'waNameErr', test: (v) => v.trim().length >= 2, msg: 'Please enter your name.' },
          { el: businessInput, errId: 'waBusinessErr', test: (v) => v.trim().length >= 2, msg: 'Please enter your business name.' },
          { el: emailInput, errId: 'waEmailErr', test: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()), msg: 'Please enter a valid work email.' },
          { el: phoneInput, errId: 'waPhoneErr', test: (v) => v.replace(/\D/g, '').length >= 8, msg: 'Please enter a valid WhatsApp number.' }
        ];

        let valid = true;
        fields.forEach(({ el, errId, test, msg }) => {
          const errEl = document.getElementById(errId);
          if (!el || !test(el.value)) {
            valid = false;
            if (errEl) errEl.textContent = msg;
          } else if (errEl) {
            errEl.textContent = '';
          }
        });

        if (!valid) return;

        const nameVal = nameInput.value.trim();
        const businessVal = businessInput.value.trim();
        const emailVal = emailInput.value.trim().toLowerCase();
        const phoneVal = phoneInput.value.trim();
        const selectedPlan = planSelect ? planSelect.value : 'Growth Plan';
        const headingText = modalHeading ? modalHeading.textContent.trim() : 'Book a Free Demo';

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Submitting Request...';
        }

        try {
          const botPayload = await resolveBotShieldPayload('contact', emailVal);
          const res = await fetch(`${getApiBaseUrl()}/public/contact-inquiries`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: nameVal,
              email: emailVal,
              phone: phoneVal,
              company: businessVal,
              topic: `${selectedPlan} — ${headingText}`.slice(0, 120),
              message: `Demo / Onboarding request submitted via WA IGNITE website for ${businessVal} (${selectedPlan}).`,
              ...botPayload,
            }),
          });

          const json = await res.json().catch(() => ({}));
          if (!res.ok || json.success === false) {
            throw new Error(
              json.error?.message ||
                json.message ||
                'Unable to submit your request right now. Please try again.'
            );
          }

          if (formWrapper && successPanel) {
            formWrapper.style.display = 'none';
            successPanel.classList.add('is-visible');
            if (successSummary) {
              successSummary.textContent = `Thank you, ${nameVal}. Our Emperor Smart Solutions onboarding team has received your request for ${businessVal} (${selectedPlan}).`;
            }
          }
          form.reset();
        } catch (err) {
          if (formErrorEl) {
            formErrorEl.textContent =
              (err && err.message) ||
              'Unable to reach the server right now. Please try again in a moment.';
            formErrorEl.hidden = false;
          }
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Request Free Demo';
          }
        }
      });
    }
  }

  /* ------------------------------------------------------------------
     4. First-Visit Cookie & Privacy Consent Banner
     ------------------------------------------------------------------ */
  function initCookieBanner() {
    const banner = document.getElementById('waCookieBanner');
    if (!banner) return;

    const prefsPanel = document.getElementById('waCookiePrefs');
    const analyticsCheckbox = document.getElementById('waCookieAnalytics');
    const marketingCheckbox = document.getElementById('waCookieMarketing');
    const btnAcceptAll = document.getElementById('waCookieAcceptAll');
    const btnEssential = document.getElementById('waCookieEssentialOnly');
    const btnManage = document.getElementById('waCookieManage');
    const btnSavePrefs = document.getElementById('waCookieSavePrefs');

    function readConsent() {
      try {
        const raw =
          window.localStorage.getItem(CONSENT_STORAGE_KEY) ||
          window.localStorage.getItem(CONVOZA_CONSENT_STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    }

    function saveConsent(preferences) {
      const payload = {
        essential: true,
        analytics: Boolean(preferences.analytics),
        marketing: Boolean(preferences.marketing),
        updatedAt: new Date().toISOString()
      };
      try {
        const serialized = JSON.stringify(payload);
        window.localStorage.setItem(CONSENT_STORAGE_KEY, serialized);
        window.localStorage.setItem(CONVOZA_CONSENT_STORAGE_KEY, serialized);
      } catch {
        // Storage unavailable; still dismiss cleanly for this session
      }
      banner.classList.remove('is-visible');
      if (prefsPanel) prefsPanel.classList.remove('is-open');
    }

    const existing = readConsent();
    if (!existing) {
      banner.classList.add('is-visible');
    }

    if (btnAcceptAll) {
      btnAcceptAll.addEventListener('click', () => saveConsent({ analytics: true, marketing: true }));
    }

    if (btnEssential) {
      btnEssential.addEventListener('click', () => saveConsent({ analytics: false, marketing: false }));
    }

    if (btnManage && prefsPanel) {
      btnManage.addEventListener('click', () => {
        const isOpen = prefsPanel.classList.toggle('is-open');
        btnManage.setAttribute('aria-expanded', String(isOpen));
      });
    }

    if (btnSavePrefs) {
      btnSavePrefs.addEventListener('click', () => {
        saveConsent({
          analytics: analyticsCheckbox ? analyticsCheckbox.checked : false,
          marketing: marketingCheckbox ? marketingCheckbox.checked : false
        });
      });
    }

    document.querySelectorAll('[data-wa-open-cookies]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const current = readConsent();
        if (current) {
          if (analyticsCheckbox) analyticsCheckbox.checked = Boolean(current.analytics);
          if (marketingCheckbox) marketingCheckbox.checked = Boolean(current.marketing);
        }
        banner.classList.add('is-visible');
        if (prefsPanel) prefsPanel.classList.add('is-open');
      });
    });
  }

  /* ------------------------------------------------------------------
     5. Remove Webflow Badge Dynamically if Injected Late by Runtime
     ------------------------------------------------------------------ */
  function stripWebflowBadge() {
    document.querySelectorAll('.w-webflow-badge').forEach((el) => el.remove());
  }

  /* ------------------------------------------------------------------
     6. Sticky Scroll-Stacking Depth Effect for Features 01–04 (Desktop & Mobile)
     ------------------------------------------------------------------ */
  function initFeatureStackDepth() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const wrappers = Array.from(document.querySelectorAll('#features .service-card'));
    if (wrappers.length < 2) return;

    const cards = wrappers.map((w) => w.querySelector('.service-single-card'));
    let ticking = false;

    function updateStack() {
      ticking = false;
      const isMobile = window.innerWidth <= 767;
      const stepBuffer = isMobile ? 14 : 30;
      const maxScaleDrop = isMobile ? 0.038 : 0.045;
      const maxBrightDrop = isMobile ? 0.05 : 0.06;

      for (let i = 0; i < wrappers.length - 1; i++) {
        const currentCard = cards[i];
        const currentWrap = wrappers[i];
        const nextWrap = wrappers[i + 1];
        if (!currentCard || !nextWrap) continue;

        const curRect = currentWrap.getBoundingClientRect();
        const nextRect = nextWrap.getBoundingClientRect();
        const cardH = Math.max(curRect.height, isMobile ? 200 : 260);
        // Progress 0 when next card enters below current card, 1 when next card overlaps current card
        const distance = nextRect.top - curRect.top;
        const raw = 1 - (distance - stepBuffer) / cardH;
        const progress = Math.max(0, Math.min(1, raw));

        if (progress > 0.005) {
          const scale = (1 - progress * maxScaleDrop).toFixed(4);
          const brightness = (1 - progress * maxBrightDrop).toFixed(3);
          currentCard.style.transform = `translate3d(0, 0, 0) scale(${scale})`;
          currentCard.style.filter = `brightness(${brightness})`;
        } else {
          currentCard.style.transform = '';
          currentCard.style.filter = '';
        }
      }
    }

    function requestUpdate() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateStack);
      }
    }

    window.addEventListener('scroll', requestUpdate, { passive: true });
    window.addEventListener('touchmove', requestUpdate, { passive: true });
    window.addEventListener('resize', requestUpdate, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(requestUpdate, 180));
    updateStack();
  }

  /* ------------------------------------------------------------------
     7. Instant Pre-Triggered GPU Scroll Reveal Engine (Desktop & Mobile)
        Pre-triggers 180px BEFORE entering the viewport so sections are
        already gliding smoothly into place with ZERO blank-screen delay.
     ------------------------------------------------------------------ */
  function initScrollReveals() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (typeof window.IntersectionObserver !== 'function') return;

    const heroGroups = [
      { el: document.querySelector('.wa-hero-split-left'), delay: 0 },
      { el: document.querySelector('.wa-hero-split-right'), delay: 50 },
      { el: document.querySelector('.wa-hero-stage'), delay: 95 }
    ];

    const scrollGroups = [
      { selector: '#about .about-top-wrap, #about .about-left-wrap, #about .about-right-wrap', stagger: 45, maxDelay: 90 },
      { selector: '#about .wa-about-highlight-card', stagger: 35, maxDelay: 110 },
      { selector: '#features .service-top-wrap', stagger: 0, maxDelay: 0 },
      { selector: '#mission .wa-mission-left > *', stagger: 40, maxDelay: 80 },
      { selector: '#mission .wa-mission-pillar', stagger: 45, maxDelay: 100 },
      { selector: '#solutions .wa-solutions-header', stagger: 0, maxDelay: 0 },
      { selector: '#solutions .wa-solution-card', stagger: 30, maxDelay: 110 },
      { selector: '#integrations .wa-integrations-shell > div:first-child', stagger: 0, maxDelay: 0 },
      { selector: '#integrations .wa-tool-chip', stagger: 30, maxDelay: 110 },
      { selector: '#how-it-works .process-left-wrap, #how-it-works .process-right-wrap', stagger: 50, maxDelay: 60 },
      { selector: '#pricing .pricing-top-wrap', stagger: 0, maxDelay: 0 },
      { selector: '#pricing .pricing-single-card', stagger: 45, maxDelay: 100 },
      { selector: '#faq .faq-left-wrap', stagger: 0, maxDelay: 0 },
      { selector: '#faq .wa-faq-card', stagger: 35, maxDelay: 120 },
      { selector: '#cta .wa-cta-card', stagger: 0, maxDelay: 0 },
      { selector: '.section.footer .footer-flex-wrap', stagger: 0, maxDelay: 0 }
    ];

    const targets = [];

    heroGroups.forEach(({ el, delay }) => {
      if (!el) return;
      el.classList.add('wa-reveal', 'wa-reveal-hero');
      el.style.setProperty('--wa-delay', `${delay}ms`);
      targets.push({ el, immediate: true });
    });

    const preloadLimit = window.innerHeight + 160;

    scrollGroups.forEach(({ selector, stagger, maxDelay }) => {
      const nodes = document.querySelectorAll(selector);
      nodes.forEach((el, idx) => {
        if (el.classList.contains('wa-reveal')) return;
        const delay = Math.min(idx * stagger, maxDelay);
        el.classList.add('wa-reveal');
        el.style.setProperty('--wa-delay', `${delay}ms`);
        // Anything already within or just below the initial viewport reveals immediately
        const rect = el.getBoundingClientRect();
        if (rect.top <= preloadLimit) {
          el.classList.add('is-in');
        } else {
          targets.push({ el, immediate: false });
        }
      });
    });

    if (!targets.length) return;

    document.documentElement.classList.add('wa-anim-ready');

    function revealEl(el) {
      if (!el.classList.contains('is-in')) {
        el.classList.add('is-in');
      }
    }

    // Immediate hero paint animation
    window.requestAnimationFrame(() => {
      targets.forEach(({ el, immediate }) => {
        if (immediate) revealEl(el);
      });
    });

    const scrollTargets = targets.filter((t) => !t.immediate).map((t) => t.el);
    if (!scrollTargets.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting || entry.boundingClientRect.top <= window.innerHeight + 180) {
            revealEl(entry.target);
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0,
        rootMargin: '200px 0px 180px 0px'
      }
    );

    scrollTargets.forEach((el) => observer.observe(el));

    // Fast-scroll / scrollbar-drag instant sweep (180px lookahead)
    let sweepQueued = false;
    function sweepVisible() {
      sweepQueued = false;
      const limit = window.innerHeight + 180;
      for (let i = 0; i < scrollTargets.length; i++) {
        const el = scrollTargets[i];
        if (el.classList.contains('is-in')) continue;
        if (el.getBoundingClientRect().top <= limit) {
          revealEl(el);
          observer.unobserve(el);
        }
      }
    }

    function queueSweep() {
      if (!sweepQueued) {
        sweepQueued = true;
        window.requestAnimationFrame(sweepVisible);
      }
    }

    window.addEventListener('scroll', queueSweep, { passive: true });
    window.addEventListener('touchmove', queueSweep, { passive: true });
    window.addEventListener('resize', queueSweep, { passive: true });
    sweepVisible();
  }

  /* ------------------------------------------------------------------
     8. Mobile Navigation Drawer Auto-Close on Link / CTA Tap
     ------------------------------------------------------------------ */
  function initMobileNavMenu() {
    const navMenu = document.querySelector('#Nav .w-nav-menu');
    const menuBtn = document.querySelector('#Nav .w-nav-button');
    if (!navMenu || !menuBtn) return;

    navMenu.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        if (window.innerWidth <= 991 && menuBtn.classList.contains('w--open')) {
          menuBtn.click();
        }
      });
    });
  }

  /* ------------------------------------------------------------------
     9. Single-Page Legal Reader Modal (Privacy Policy & Terms)
     ------------------------------------------------------------------ */
  function initLegalModal() {
    const backdrop = document.getElementById('waLegalModal');
    if (!backdrop) return;

    const closeBtn = backdrop.querySelector('[data-wa-legal-close]');
    const titleEl = document.getElementById('waLegalModalTitle');
    const bodyEl = backdrop.querySelector('.wa-legal-modal-body');
    const tabs = Array.from(backdrop.querySelectorAll('[data-wa-legal-tab]'));
    const panels = {
      privacy: document.getElementById('waPanelPrivacy'),
      terms: document.getElementById('waPanelTerms')
    };

    let lastTriggerEl = null;

    function setActiveDoc(docKey) {
      const key = docKey === 'terms' ? 'terms' : 'privacy';
      tabs.forEach((tab) => {
        const active = tab.getAttribute('data-wa-legal-tab') === key;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
      });
      Object.entries(panels).forEach(([k, panel]) => {
        if (!panel) return;
        const active = k === key;
        panel.classList.toggle('is-active', active);
        panel.hidden = !active;
      });
      if (titleEl) {
        titleEl.textContent = key === 'terms' ? 'Terms & Conditions' : 'Privacy Policy';
      }
      if (bodyEl) bodyEl.scrollTop = 0;
    }

    function openLegal(docKey, triggerEl) {
      lastTriggerEl = triggerEl || document.activeElement;
      setActiveDoc(docKey);
      backdrop.classList.add('is-open');
      backdrop.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
      if (closeBtn) setTimeout(() => closeBtn.focus(), 60);
    }

    function closeLegal() {
      if (document.activeElement && backdrop.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
      if (window.location.hash === '#privacy' || window.location.hash === '#terms') {
        try {
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
        } catch {
          // Ignore history restriction on file://
        }
      }
      if (lastTriggerEl && typeof lastTriggerEl.focus === 'function' && document.contains(lastTriggerEl)) {
        lastTriggerEl.focus({ preventScroll: true });
      }
    }

    document.querySelectorAll('[data-wa-open-legal]').forEach((trigger) => {
      trigger.addEventListener('click', (event) => {
        event.preventDefault();
        const key = trigger.getAttribute('data-wa-open-legal') || 'privacy';
        openLegal(key, trigger);
      });
    });

    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        setActiveDoc(tab.getAttribute('data-wa-legal-tab') || 'privacy');
      });
    });

    if (closeBtn) closeBtn.addEventListener('click', closeLegal);
    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeLegal();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && backdrop.classList.contains('is-open')) {
        closeLegal();
      }
    });

    // Support direct #privacy or #terms hash links on this single-page website
    function checkHash() {
      if (window.location.hash === '#privacy') openLegal('privacy');
      else if (window.location.hash === '#terms') openLegal('terms');
    }
    window.addEventListener('hashchange', checkHash);
    checkHash();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initConvozaSessionNavbar();
    initFeatureFilters();
    initFaqAccordion();
    initDemoModal();
    initLegalModal();
    initCookieBanner();
    initFeatureStackDepth();
    initScrollReveals();
    initMobileNavMenu();
    stripWebflowBadge();
    setTimeout(stripWebflowBadge, 600);
    setTimeout(stripWebflowBadge, 1800);
  });
})();
