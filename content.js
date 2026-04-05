// No Split View: Context Menu Fix
// botcrawl.com
(() => {
  const GLOBAL_GUARD = "__botcrawlNoSplitViewGuard__";
  if (globalThis[GLOBAL_GUARD]) return;
  globalThis[GLOBAL_GUARD] = true;

  const SETTINGS_KEY = "nsv_settings";
  const DEFAULTS = Object.freeze({ enabled: true, aggressiveMode: false, themeMode: "dark" });
  let settings = { ...DEFAULTS };

  const TOAST_ID = "__botcrawl_nsv_toast__";
  const MODAL_ID = "__botcrawl_nsv_modal__";

  const THEME_QUERY = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  const PALETTES = Object.freeze({
    dark: Object.freeze({
      bg: "rgba(25, 28, 33, 0.94)",
      text: "rgb(225, 226, 232)",
      sep: "rgb(72, 80, 96)",
      hover: "rgba(255, 255, 255, 0.08)",
      border: "rgba(255,255,255,0.08)",
      iconStroke: "rgba(225, 226, 232, 0.85)",
      toastShadow: "0 16px 40px rgba(0,0,0,0.65)",
      menuShadow: "0 18px 45px rgba(0,0,0,0.75)",
      modalShadow: "0 16px 40px rgba(0,0,0,0.70)",
      overlay: "rgba(0,0,0,0.55)",
      buttonBg: "rgba(255,255,255,0.08)",
      backdrop: "blur(18px) saturate(180%)"
    }),
    light: Object.freeze({
      bg: "#ffffff",
      text: "#1f1f1f",
      sep: "#d3e3fd",
      hover: "#eef4ff",
      border: "#d3e3fd",
      iconStroke: "rgba(95, 99, 104, 0.88)",
      toastShadow: "0 16px 40px rgba(60,64,67,0.18)",
      menuShadow: "0 18px 45px rgba(60,64,67,0.18)",
      modalShadow: "0 16px 40px rgba(60,64,67,0.24)",
      overlay: "rgba(32,33,36,0.22)",
      buttonBg: "#eef4ff",
      backdrop: "blur(18px) saturate(160%)"
    })
  });

  let menu = null;
  let lastOpenTs = 0;

  function css(el, styleObj) { for (const [k, v] of Object.entries(styleObj)) el.style[k] = v; }
  function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }
  function stop(e) { try { e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation(); } catch { } }
  function safeScheme(url) { return /^(https?:|ftp:|file:)/i.test(String(url || "")); }

  function getThemeMode() {
    const raw = String(settings.themeMode || DEFAULTS.themeMode).toLowerCase();
    return raw === "light" || raw === "dark" || raw === "system" ? raw : DEFAULTS.themeMode;
  }

  function resolveThemeName() {
    const mode = getThemeMode();
    if (mode === "system") return THEME_QUERY && THEME_QUERY.matches ? "dark" : "light";
    return mode;
  }

  function palette() {
    return PALETTES[resolveThemeName()] || PALETTES.dark;
  }

  async function loadSettings() {
    try {
      const result = await chrome.storage.sync.get(SETTINGS_KEY);
      settings = { ...DEFAULTS, ...(result[SETTINGS_KEY] || {}) };
    } catch {
      settings = { ...DEFAULTS };
    }
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "sync") return;
    if (changes[SETTINGS_KEY]) {
      settings = { ...DEFAULTS, ...(changes[SETTINGS_KEY].newValue || {}) };
      removeMenu();
      removeToast();
      removeModal();
    }
  });

  if (THEME_QUERY) {
    const onThemeChange = () => {
      if (getThemeMode() !== "system") return;
      removeMenu();
      removeToast();
      removeModal();
    };
    if (THEME_QUERY.addEventListener) THEME_QUERY.addEventListener("change", onThemeChange);
    else if (THEME_QUERY.addListener) THEME_QUERY.addListener(onThemeChange);
  }

  function removeMenu() {
    try { if (menu && menu.isConnected) menu.remove(); } catch { }
    menu = null;
  }

  function removeToast() { try { const t = document.getElementById(TOAST_ID); if (t) t.remove(); } catch { } }
  function removeModal() { try { const m = document.getElementById(MODAL_ID); if (m) m.remove(); } catch { } }

  function showToast(message, x = 16, y = 16) {
    try {
      removeToast();
      const theme = palette();

      const t = document.createElement("div");
      t.id = TOAST_ID;
      t.style.all = "initial";
      css(t, { position: "fixed", zIndex: "2147483647", left: "0", top: "0", pointerEvents: "none" });

      const box = document.createElement("div");
      box.textContent = message;
      box.style.all = "initial";
      box.style.font = "menu";
      css(box, {
        display: "inline-block",
        padding: "10px 12px",
        borderRadius: "10px",
        maxWidth: "560px",
        background: theme.bg,
        color: theme.text,
        border: `1px solid ${theme.border}`,
        boxShadow: theme.toastShadow,
        WebkitFontSmoothing: "antialiased",
        opacity: "0",
        transform: "translateY(6px)",
        transition: "opacity 140ms ease, transform 140ms ease",
        backdropFilter: theme.backdrop,
        WebkitBackdropFilter: theme.backdrop
      });

      t.appendChild(box);
      document.documentElement.appendChild(t);

      const pad = 10;
      const rect = box.getBoundingClientRect();
      const px = clamp(x + 10, pad, window.innerWidth - rect.width - pad);
      const py = clamp(y + 10, pad, window.innerHeight - rect.height - pad);
      css(t, { left: `${px}px`, top: `${py}px` });

      requestAnimationFrame(() => { box.style.opacity = "1"; box.style.transform = "translateY(0)"; });

      setTimeout(() => {
        try {
          box.style.opacity = "0";
          box.style.transform = "translateY(6px)";
          setTimeout(removeToast, 200);
        } catch { removeToast(); }
      }, 2200);
    } catch { }
  }

  async function open(url, disposition, meta) {
    removeMenu();
    try {
      const resp = await chrome.runtime.sendMessage({ type: "nsv_open", url, disposition });
      if (!resp || !resp.ok) {
        if (disposition === "incognito") {
          showToast("Enable this extension in Incognito on chrome://extensions to open incognito windows.", meta?.x ?? 16, meta?.y ?? 16);
        } else {
          showToast("Action failed on this page.", meta?.x ?? 16, meta?.y ?? 16);
        }
      }
    } catch {
      showToast("Action failed.", meta?.x ?? 16, meta?.y ?? 16);
    }
  }

  async function download(url, meta) {
    removeMenu();
    try {
      const resp = await chrome.runtime.sendMessage({ type: "nsv_download", url });
      if (!resp || !resp.ok) showToast("Save failed.", meta?.x ?? 16, meta?.y ?? 16);
    } catch {
      showToast("Save failed.", meta?.x ?? 16, meta?.y ?? 16);
    }
  }

  async function copyText(text, meta) {
    removeMenu();
    try {
      await navigator.clipboard.writeText(String(text));
    } catch {
      try {
        const ta = document.createElement("textarea");
        ta.value = String(text);
        ta.setAttribute("readonly", "");
        css(ta, { position: "fixed", left: "-9999px", top: "-9999px" });
        document.documentElement.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      } catch {
        showToast("Copy failed. Use Shift + Right-click and copy from the native menu.", meta?.x ?? 16, meta?.y ?? 16);
      }
    }
  }

  async function copyImage(imageUrl, meta) {
    removeMenu();
    try {
      const resp = await chrome.runtime.sendMessage({ type: "nsv_fetch_image", url: imageUrl });
      if (!resp || !resp.ok) {
        showToast("Copy image failed (blocked by site). Use Shift + Right-click.", meta?.x ?? 16, meta?.y ?? 16);
        return;
      }
      const bytes = new Uint8Array(resp.data);
      const blob = new Blob([bytes], { type: resp.contentType || "image/png" });

      if (!navigator.clipboard || !window.ClipboardItem) {
        showToast("Clipboard image copy not supported here. Use Shift + Right-click.", meta?.x ?? 16, meta?.y ?? 16);
        return;
      }

      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      showToast("Image copied.", meta?.x ?? 16, meta?.y ?? 16);
    } catch {
      showToast("Copy image failed. Use Shift + Right-click.", meta?.x ?? 16, meta?.y ?? 16);
    }
  }

  function openLens(imageUrl, meta) {
    const url = "https://lens.google.com/uploadbyurl?url=" + encodeURIComponent(imageUrl);
    open(url, "newTab", meta);
  }

  function getLinkInfo(target) {
    const el = (target && target.nodeType === Node.TEXT_NODE) ? target.parentElement : target;
    if (!el || !el.closest) return null;

    const a = el.closest("a[href]");
    if (a && a.href) return { url: a.href };

    if (settings.aggressiveMode) {
      const maybe = el.closest("[href],[data-href],[data-url],[role='link']");
      if (maybe) {
        const raw = maybe.getAttribute("href") || maybe.getAttribute("data-href") || maybe.getAttribute("data-url");
        if (raw && /^(https?:|file:|ftp:|\/)/i.test(raw)) return { url: new URL(raw, location.href).toString() };
      }
    }
    return null;
  }

  function getImageInfo(target) {
    const el = (target && target.nodeType === Node.TEXT_NODE) ? target.parentElement : target;
    if (!el || !el.closest) return null;

    const img = el.closest("img");
    if (!img) return null;

    const src = img.currentSrc || img.src;
    if (!src) return null;

    return { url: src };
  }

  function makeSeparator() {
    const theme = palette();
    const wrap = document.createElement("div");
    wrap.style.all = "initial";
    css(wrap, {
      display: "block",
      padding: "6px 0"
    });

    const line = document.createElement("div");
    line.style.all = "initial";
    css(line, {
      display: "block",
      height: "1px",
      background: theme.sep,
      width: "100%"
    });

    wrap.appendChild(line);
    wrap.setAttribute("role", "separator");
    return wrap;
  }

  function iconSvg(name) {
    const theme = palette();
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", "16");
    svg.setAttribute("height", "16");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");

    const p = (d) => {
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", d);
      path.setAttribute("stroke", theme.iconStroke);
      path.setAttribute("stroke-width", "1.4");
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      return path;
    };

    if (name === "qr") {
      svg.appendChild(p("M3.5 3.5h4v4h-4z"));
      svg.appendChild(p("M8.5 3.5h4v4h-4z"));
      svg.appendChild(p("M3.5 8.5h4v4h-4z"));
      svg.appendChild(p("M9 9h1.5"));
      svg.appendChild(p("M10.5 10.5h2"));
      svg.appendChild(p("M9 12.5h3.5"));
    } else if (name === "lens") {
      svg.appendChild(p("M7 11a4 4 0 1 0 0-8a4 4 0 0 0 0 8z"));
      svg.appendChild(p("M10.5 10.5L13 13"));
    }
    return svg;
  }

  function makeRow(label, iconName, onActivate) {
    const theme = palette();
    const row = document.createElement("div");
    row.setAttribute("role", "menuitem");
    row.tabIndex = 0;
    row.style.all = "initial";
    row.style.font = "menu";

    css(row, {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "10px 16px",
      cursor: "default",
      userSelect: "none",
      outline: "none",
      color: theme.text,
      WebkitFontSmoothing: "antialiased"
    });

    const iconWrap = document.createElement("div");
    iconWrap.style.all = "initial";
    css(iconWrap, {
      width: "22px",
      height: "18px",
      display: "grid",
      placeItems: "center"
    });
    if (iconName) iconWrap.appendChild(iconSvg(iconName));

    const text = document.createElement("div");
    text.style.all = "initial";
    text.style.font = "menu";
    text.textContent = label;
    css(text, { flex: "1", color: "inherit" });

    row.appendChild(iconWrap);
    row.appendChild(text);

    row.addEventListener("mouseenter", () => { row.style.background = theme.hover; });
    row.addEventListener("mouseleave", () => { row.style.background = "transparent"; });

    row.addEventListener("click", (e) => { stop(e); try { onActivate(); } catch { } }, true);
    row.addEventListener("contextmenu", (e) => { stop(e); try { onActivate(); } catch { } }, true);
    row.addEventListener("keydown", (e) => { if (e.key === "Enter") { stop(e); try { onActivate(); } catch { } } }, true);

    return row;
  }

  function showQrModal(title, value) {
    removeMenu();
    removeToast();
    removeModal();
    const theme = palette();

    const modal = document.createElement("div");
    modal.id = MODAL_ID;
    modal.style.all = "initial";
    css(modal, {
      position: "fixed",
      inset: "0",
      zIndex: "2147483647",
      background: theme.overlay,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: "18px"
    });

    const card = document.createElement("div");
    card.style.all = "initial";
    card.style.font = "menu";
    css(card, {
      width: "min(420px, 100%)",
      borderRadius: "12px",
      background: theme.bg,
      color: theme.text,
      border: `1px solid ${theme.border}`,
      boxShadow: theme.modalShadow,
      padding: "14px",
      backdropFilter: theme.backdrop,
      WebkitBackdropFilter: theme.backdrop
    });

    const head = document.createElement("div");
    head.style.all = "initial";
    css(head, { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" });

    const h = document.createElement("div");
    h.style.all = "initial";
    h.style.font = "menu";
    h.textContent = title;
    css(h, { fontWeight: "600", color: theme.text });

    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "Close";
    close.style.all = "initial";
    close.style.font = "menu";
    css(close, {
      padding: "8px 10px",
      borderRadius: "10px",
      cursor: "pointer",
      background: theme.buttonBg,
      color: theme.text,
      border: `1px solid ${theme.border}`
    });
    close.addEventListener("click", () => removeModal(), true);

    head.appendChild(h);
    head.appendChild(close);

    const body = document.createElement("div");
    body.style.all = "initial";
    css(body, { display: "grid", gridTemplateColumns: "1fr", gap: "12px", marginTop: "12px" });

    const canvas = document.createElement("canvas");
    canvas.style.all = "initial";
    css(canvas, {
      width: "260px",
      height: "260px",
      margin: "0 auto",
      borderRadius: "10px",
      background: "#fff",
      border: `1px solid ${theme.border}`
    });

    const small = document.createElement("div");
    small.style.all = "initial";
    small.style.font = "menu";
    small.textContent = value;
    css(small, { fontSize: "12px", opacity: "0.85", wordBreak: "break-all", color: theme.text });

    body.appendChild(canvas);
    body.appendChild(small);

    card.appendChild(head);
    card.appendChild(body);

    modal.appendChild(card);
    modal.addEventListener("click", (e) => { if (e.target === modal) removeModal(); }, true);

    window.addEventListener("keydown", function esc(e) {
      if (e.key === "Escape") {
        window.removeEventListener("keydown", esc, true);
        removeModal();
      }
    }, true);

    document.documentElement.appendChild(modal);

    try {
      const qr = window.qrcodegen.encodeText(value, window.qrcodegen.Ecc.MEDIUM);
      qr.drawCanvas(canvas, 6, 4);
    } catch {
      showToast("QR code failed for this URL.", 24, 24);
    }
  }

  function createMenu(x, y, ctx) {
    removeMenu();
    removeToast();
    const theme = palette();

    menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    menu.style.all = "initial";
    menu.style.font = "menu";

    css(menu, {
      position: "fixed",
      zIndex: "2147483647",
      minWidth: "300px",
      maxWidth: "420px",
      borderRadius: "12px",
      overflow: "hidden",
      background: theme.bg,
      color: theme.text,
      border: `1px solid ${theme.border}`,
      boxShadow: theme.menuShadow,
      padding: "6px 0",
      WebkitFontSmoothing: "antialiased",
      backdropFilter: theme.backdrop,
      WebkitBackdropFilter: theme.backdrop
    });

    const meta = { x, y };
    const hasLink = !!ctx.linkUrl;
    const hasImg = !!ctx.imageUrl;
    const sections = [];

    if (hasLink) {
      sections.push([
        makeRow("open link in new tab", null, () => open(ctx.linkUrl, "backgroundTab", meta)),

        makeRow("Open link in new window", null, () => open(ctx.linkUrl, "newWindow", meta)),

        makeRow("Open link in incognito window", null, () => open(ctx.linkUrl, "incognito", meta)),

        makeRow("Open link switch to tab", null, () => open(ctx.linkUrl, "newTab", meta)),
      ]);
    }

    if (hasImg) {
      sections.push([
        makeRow("Create QR Code for this image", "qr", () => showQrModal("QR code for image", ctx.imageUrl)),
      ]);
    }

    if (hasLink) {
      sections.push([
        makeRow("Save link as...", null, () => download(ctx.linkUrl, meta)),
        makeRow("Copy link address", null, () => copyText(ctx.linkUrl, meta)),
      ]);
    }

    if (hasImg) {
      sections.push([
        makeRow("Open image in new tab", null, () => open(ctx.imageUrl, "newTab", meta)),
        makeRow("Save image as...", null, () => download(ctx.imageUrl, meta)),
        makeRow("Copy image", null, () => copyImage(ctx.imageUrl, meta)),
        makeRow("Copy image address", null, () => copyText(ctx.imageUrl, meta)),
        makeRow("Search this image with Google Lens", "lens", () => openLens(ctx.imageUrl, meta)),
      ]);
    }

    sections.push([
      makeRow("Inspect", null, () => {
        removeMenu();
        showToast("Press F12 or Ctrl+Shift+I to open DevTools. Chrome blocks launching Inspect from extensions.", x, y);
      }),
    ]);

    for (let i = 0; i < sections.length; i++) {
      const sec = sections[i];
      for (const row of sec) menu.appendChild(row);
      if (i < sections.length - 1) menu.appendChild(makeSeparator());
    }

    document.documentElement.appendChild(menu);

    const pad = 10;
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;

    const rect = menu.getBoundingClientRect();
    const px = clamp(x, pad, window.innerWidth - rect.width - pad);
    const py = clamp(y, pad, window.innerHeight - rect.height - pad);
    menu.style.left = `${px}px`;
    menu.style.top = `${py}px`;

    const rect2 = menu.getBoundingClientRect();
    if (!(rect2.width > 140 && rect2.height > 90)) {
      removeMenu();
      return false;
    }

    lastOpenTs = Date.now();

    const onPointerDown = (e) => {
      if (!menu) return;
      if (Date.now() - lastOpenTs < 120) return;
      if (e.button !== 0) return;

      const path = e.composedPath ? e.composedPath() : [];
      if (path.includes(menu)) return;
      removeMenu();
    };

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        removeMenu();
      }
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);

    const originalRemove = removeMenu;
    removeMenu = function () {
      try {
        window.removeEventListener("pointerdown", onPointerDown, true);
        window.removeEventListener("keydown", onKeyDown, true);
      } catch { }
      removeMenu = originalRemove;
      originalRemove();
    };

    return true;
  }

  function buildContextFromTarget(target) {
    const link = getLinkInfo(target);
    const img = getImageInfo(target);

    const linkUrl = link && link.url && safeScheme(link.url) ? link.url : null;
    const imageUrl = img && img.url && safeScheme(img.url) ? img.url : null;

    if (!linkUrl && !imageUrl) return null;
    return { linkUrl, imageUrl };
  }

  function onContextMenu(e) {
    if (!settings.enabled) return;

    if (e.shiftKey) {
      removeMenu();
      return;
    }

    const path = e.composedPath ? e.composedPath() : [];
    if (menu && path.includes(menu)) {
      e.preventDefault();
      return;
    }

    if (menu) removeMenu();

    const ctx = buildContextFromTarget(e.target);
    if (!ctx) return;

    try {
      const ok = createMenu(e.clientX, e.clientY, ctx);
      if (ok) e.preventDefault();
    } catch {
      removeMenu();
    }
  }

  loadSettings().finally(() => {
    window.addEventListener("contextmenu", onContextMenu, true);
  });
})();
