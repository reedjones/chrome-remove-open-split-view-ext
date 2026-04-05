const SETTINGS_KEY = "nsv_settings";

const $ = (id) => document.getElementById(id);

const statusPill = $("statusPill");
const toggleEnabled = $("toggleEnabled");
const toggleAggressive = $("toggleAggressive");
const themeMode = $("themeMode");
const logBox = $("logBox");
const diagMeta = $("diagMeta");
const btnClear = $("btnClear");

const DEFAULTS = Object.freeze({ enabled: true, aggressiveMode: false, logRetention: 80, themeMode: "dark" });
const THEME_QUERY = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

function getThemeModeValue() {
  const raw = String(themeMode.value || DEFAULTS.themeMode).toLowerCase();
  return raw === "light" || raw === "dark" || raw === "system" ? raw : DEFAULTS.themeMode;
}

function resolveTheme(mode) {
  const current = mode || getThemeModeValue();
  if (current === "system") return THEME_QUERY && THEME_QUERY.matches ? "dark" : "light";
  return current;
}

function applyTheme(mode) {
  document.documentElement.dataset.theme = resolveTheme(mode);
}

function setPill(enabled) {
  const light = document.documentElement.dataset.theme === "light";
  statusPill.textContent = enabled ? "Enabled" : "Disabled";
  if (enabled) {
    statusPill.style.borderColor = light ? "rgba(24,128,56,.35)" : "rgba(34,197,94,.55)";
    statusPill.style.color = light ? "rgba(24,128,56,.96)" : "rgba(34,197,94,.95)";
    statusPill.style.background = light ? "rgba(24,128,56,.08)" : "rgba(34,197,94,.08)";
  } else {
    statusPill.style.borderColor = light ? "rgba(217,48,37,.28)" : "rgba(239,68,68,.55)";
    statusPill.style.color = light ? "rgba(217,48,37,.96)" : "rgba(239,68,68,.95)";
    statusPill.style.background = light ? "rgba(217,48,37,.08)" : "rgba(239,68,68,.08)";
  }
}

function formatLogs(logs) {
  if (!logs || !logs.length) return "No logs yet.\n\nTip: Right-click a link to test.";
  return logs
    .slice()
    .reverse()
    .map((l) => {
      const ts = l.ts || "";
      const lvl = (l.level || "info").toUpperCase().padEnd(5, " ");
      const msg = l.message || "";
      const ctx = l.context && Object.keys(l.context).length ? ` | ${JSON.stringify(l.context)}` : "";
      return `${ts}  ${lvl}  ${msg}${ctx}`;
    })
    .join("\n");
}

async function getState() {
  const resp = await chrome.runtime.sendMessage({ type: "nsv_get_state" });
  if (!resp || !resp.ok) throw new Error("Failed to load state.");
  return resp;
}

async function setState(partialSettings) {
  const resp = await chrome.runtime.sendMessage({ type: "nsv_set_state", settings: partialSettings });
  if (!resp || !resp.ok) throw new Error("Failed to save.");
  return resp.settings;
}

async function refresh() {
  try {
    const { settings, logs } = await getState();
    toggleEnabled.checked = !!settings.enabled;
    toggleAggressive.checked = !!settings.aggressiveMode;
    themeMode.value = settings.themeMode || DEFAULTS.themeMode;
    applyTheme(themeMode.value);
    setPill(!!settings.enabled);
    logBox.textContent = formatLogs(logs);
    diagMeta.textContent = `${logs.length || 0} entries`;
  } catch (e) {
    statusPill.textContent = "Error";
    logBox.textContent = "Failed to load extension state.\n\nTry reloading the extension on chrome://extensions.";
  }
}

toggleEnabled.addEventListener("change", async () => {
  toggleEnabled.disabled = true;
  try {
    const next = await setState({ enabled: toggleEnabled.checked });
    setPill(!!next.enabled);
    await refresh();
  } finally {
    toggleEnabled.disabled = false;
  }
});

toggleAggressive.addEventListener("change", async () => {
  toggleAggressive.disabled = true;
  try {
    await setState({ aggressiveMode: toggleAggressive.checked });
    await refresh();
  } finally {
    toggleAggressive.disabled = false;
  }
});

themeMode.addEventListener("change", async () => {
  themeMode.disabled = true;
  try {
    applyTheme(themeMode.value);
    const next = await setState({ themeMode: themeMode.value });
    applyTheme(next.themeMode);
    setPill(!!toggleEnabled.checked);
  } finally {
    themeMode.disabled = false;
    await refresh();
  }
});

btnClear.addEventListener("click", async () => {
  btnClear.disabled = true;
  try {
    await chrome.runtime.sendMessage({ type: "nsv_clear_logs" });
    await refresh();
  } finally {
    btnClear.disabled = false;
  }
});

if (THEME_QUERY) {
  const onThemeChange = () => {
    if (getThemeModeValue() !== "system") return;
    applyTheme("system");
    setPill(!!toggleEnabled.checked);
  };
  if (THEME_QUERY.addEventListener) THEME_QUERY.addEventListener("change", onThemeChange);
  else if (THEME_QUERY.addListener) THEME_QUERY.addListener(onThemeChange);
}

document.addEventListener("DOMContentLoaded", refresh);
