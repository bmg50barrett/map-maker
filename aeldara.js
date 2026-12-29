/*
 * aeldara.js: the part of the house style that needs a script, shared by Duckweed's D&D Tools. Load it in the <head>,
 * before the page is drawn, so a returning visitor never sees a flash of the wrong theme.
 *
 * - The theme: Parchment (the default) or Lamplight, kept on <html data-theme> ('parchment' or 'dark') and
 *   remembered on this device under one key for all three tools. Each tool has its own address under duckweed.dev,
 *   so the choice is also kept in a cookie for the whole of duckweed.dev, and a choice made in one holds in the others. A change fires an 'aeldara:theme' event on document, with { theme } as detail.
 * - The top bar (.suite-bar): its Parchment / Lamplight buttons, and its links between the tools. Opened as a file
 *   from a folder holding the three repos side by side, the links go to the sibling folders instead of the web.
 *
 * Each tool keeps an identical copy (see aeldara.css).
 */
(function () {
  const root = typeof globalThis !== 'undefined' ? globalThis : window;
  const THEMES = ['parchment', 'dark'];
  const DEFAULT_THEME = 'parchment';
  const THEME_KEY = 'duckweed.theme';
  const OLD_KEYS = ['dungeonMaker.theme']; // where Dungeon Drafter kept the choice before the tools shared one

  const isTheme = (name) => THEMES.includes(name);

  // The cookie the tools share: set for the parent domain (duckweed.dev) when the page is served from under it.
  const SHARED_DOMAIN = 'duckweed.dev';
  function sharedCookieDomain() {
    const host = typeof location !== 'undefined' ? location.hostname : '';
    return host === SHARED_DOMAIN || host.endsWith('.' + SHARED_DOMAIN) ? SHARED_DOMAIN : null;
  }
  function cookieTheme() {
    if (!sharedCookieDomain() || typeof document === 'undefined') return null;
    const m = document.cookie.match(/(?:^|;\s*)duckweed\.theme=([a-z]+)/);
    return m && isTheme(m[1]) ? m[1] : null;
  }

  /** The theme kept on this device, or Parchment if none is kept (or storage cannot be reached). */
  function savedTheme() {
    const shared = cookieTheme();
    if (shared) return shared;
    try {
      for (const key of [THEME_KEY, ...OLD_KEYS]) {
        const kept = localStorage.getItem(key);
        if (isTheme(kept)) return kept;
      }
    } catch (err) {
      // storage can be blocked (private mode, a local file in some browsers)
    }
    return DEFAULT_THEME;
  }

  /** The theme the page is in now. */
  function currentTheme() {
    const shown = typeof document !== 'undefined' && document.documentElement.getAttribute('data-theme');
    return isTheme(shown) ? shown : DEFAULT_THEME;
  }

  /** Remember the theme on this device. */
  function saveTheme(name) {
    if (!isTheme(name)) return;
    try {
      localStorage.setItem(THEME_KEY, name);
    } catch (err) {
      // the page just opens in Parchment next time
    }
    const domain = sharedCookieDomain();
    if (domain) document.cookie = `${THEME_KEY}=${name}; domain=${domain}; path=/; max-age=31536000; SameSite=Lax; Secure`;
  }

  /** Show the page in this theme (anything unknown becomes Parchment), mark the top bar, and tell the page. */
  function applyTheme(name) {
    const theme = isTheme(name) ? name : DEFAULT_THEME;
    const before = document.documentElement.getAttribute('data-theme');
    document.documentElement.setAttribute('data-theme', theme);
    for (const b of document.querySelectorAll('[data-theme-choice]')) b.setAttribute('aria-pressed', String(b.dataset.themeChoice === theme));
    if (before !== theme) document.dispatchEvent(new CustomEvent('aeldara:theme', { detail: { theme } }));
    return theme;
  }

  /** Where each tool lives: on the web, and inside its repo folder (for a copy opened as a file). */
  const TOOLS = {
    drafter: { repo: 'Dungeon-Maker', page: 'index.html', web: 'https://dungeon.duckweed.dev/' },
    roller: { repo: 'duckweeds-encounter-roller', page: 'dist/index.html', web: 'https://encounter.duckweed.dev/dist/' },
    loot: { repo: 'Loot-Generator', page: 'index.html', web: 'https://loot.duckweed.dev/' },
    puzzle: { repo: 'puzzle-generator', page: 'index.html', web: 'https://puzzle.duckweed.dev/' },
    town: { repo: 'town-builder', page: 'index.html', web: 'https://town.duckweed.dev/' },
    map: { repo: 'map-maker', page: 'index.html', web: 'https://map.duckweed.dev/' },
    trap: { repo: 'Trap-Generator', page: 'index.html', web: 'https://bmg50barrett.github.io/Trap-Generator/' },
    crit: { repo: 'Critical-Hits-and-Misses', page: 'index.html', web: 'https://bmg50barrett.github.io/Critical-Hits-and-Misses/' },
  };

  /** The link to a tool: its sibling folder when this page is a local file inside one of the repos, else the web. */
  function toolHref(id, here) {
    const tool = TOOLS[id];
    if (!tool) return null;
    if (here && here.startsWith('file:')) {
      for (const t of Object.values(TOOLS)) {
        const at = here.indexOf(`/${t.repo}/`);
        if (at >= 0) return `${here.slice(0, at)}/${tool.repo}/${tool.page}`;
      }
    }
    return tool.web;
  }

  function wireBar() {
    for (const a of document.querySelectorAll('.suite-nav a[data-tool]')) {
      const href = toolHref(a.dataset.tool, location.href);
      if (href) a.href = href;
    }
    for (const b of document.querySelectorAll('[data-theme-choice]')) {
      b.addEventListener('click', () => saveTheme(applyTheme(b.dataset.themeChoice)));
    }
    applyTheme(currentTheme());
  }

  // ---- "i" tips (see aeldara.css): one open at a time, beside its "i", kept inside the window -----------------------------------
  let openInfo = null; // the "i" whose tip is showing
  let pinnedInfo = false; // opened by a click or tap (stays until closed), not by hover or focus
  const tipFor = (btn) => document.getElementById(btn.getAttribute('aria-controls'));
  // (also the warning triangle on a button that can't be pressed yet: its tip says what is missing)
  const infoAt = (el) => (el instanceof Element ? el.closest('button.info, .warn-mark[aria-controls]') : null);
  function placeInfo() {
    const tip = openInfo && tipFor(openInfo);
    if (!tip) return;
    const b = openInfo.getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const x = Math.max(8, Math.min(b.left - 4, window.innerWidth - 8 - w));
    let y = b.bottom + 8;
    if (y + h > window.innerHeight - 8) y = Math.max(8, b.top - 8 - h);
    tip.style.left = `${x}px`;
    tip.style.top = `${y}px`;
  }
  function showInfo(btn, pin) {
    if (openInfo && openInfo !== btn) hideInfo();
    const tip = tipFor(btn);
    if (!tip) return;
    openInfo = btn;
    pinnedInfo = pin;
    if (btn.matches('button')) btn.setAttribute('aria-expanded', 'true');
    tip.classList.add('open');
    placeInfo();
  }
  function hideInfo() {
    if (!openInfo) return;
    const tip = tipFor(openInfo);
    if (tip) tip.classList.remove('open');
    if (openInfo.matches('button')) openInfo.setAttribute('aria-expanded', 'false');
    openInfo = null;
    pinnedInfo = false;
  }
  function wireInfo() {
    document.addEventListener('pointerover', (e) => {
      const btn = infoAt(e.target);
      if (btn && e.pointerType === 'mouse' && btn !== openInfo) showInfo(btn, false);
    });
    document.addEventListener('pointerout', (e) => {
      const btn = infoAt(e.target);
      if (btn && btn === openInfo && !pinnedInfo && e.pointerType === 'mouse' && !btn.contains(e.relatedTarget)) hideInfo();
    });
    // a click on an "i" opens (or closes) its tip and nothing else: not the label, switch or fold it sits in
    document.addEventListener('click', (e) => {
      const btn = infoAt(e.target);
      if (btn) {
        e.preventDefault();
        e.stopPropagation();
        if (btn === openInfo && pinnedInfo) hideInfo();
        else showInfo(btn, true);
      } else if (openInfo && !tipFor(openInfo).contains(e.target)) hideInfo();
    }, true);
    for (const type of ['mousedown', 'pointerdown']) document.addEventListener(type, (e) => { if (infoAt(e.target)) e.stopPropagation(); }, true);
    document.addEventListener('focusin', (e) => {
      const btn = infoAt(e.target);
      if (btn && btn.matches(':focus-visible')) showInfo(btn, false);
    });
    document.addEventListener('focusout', (e) => {
      if (infoAt(e.target) === openInfo && !pinnedInfo) hideInfo();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && openInfo) {
        hideInfo();
        e.stopPropagation();
      }
    }, true);
    document.addEventListener('scroll', placeInfo, true);
    window.addEventListener('resize', placeInfo);
  }

  /**
   * Fade a freshly made output in, one whole section after another (aeldara.css .rv-in): a section's title, subtitle and
   * details come in together. The container's children are grouped into sections: everything before the first h3 (the
   * output's own title and what is under it) is the first; each h3 starts one and takes the lists and text under it; .controls
   * and .gaps boxes are their own. Call it when the whole output is new, not after one part is rerolled.
   */
  function reveal(container, { step = 300, total = 3000 } = {}) {
    if (!container) return;
    const kids = [...container.children];
    const sections = [];
    for (const el of kids) {
      if (!sections.length || el.tagName === 'H3' || el.matches('.controls, .gaps') || sections[sections.length - 1][0].matches('.controls, .gaps')) sections.push([el]);
      else sections[sections.length - 1].push(el);
    }
    const gap = Math.min(step, total / Math.max(1, sections.length));
    sections.forEach((els, i) => {
      for (const el of els) {
        el.classList.remove('rv-in');
        void el.offsetWidth; // (restart the animation)
        el.style.animationDelay = `${Math.round(i * gap)}ms`;
        el.classList.add('rv-in');
      }
    });
  }

  root.Aeldara = { THEMES, DEFAULT_THEME, THEME_KEY, savedTheme, saveTheme, applyTheme, currentTheme, toolHref, showInfo, hideInfo, placeInfo, reveal };

  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', savedTheme());
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireBar);
    else wireBar();
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function' && typeof document.addEventListener === 'function') wireInfo();
  }
})();
