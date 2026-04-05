// No Split View: Context Menu Fix
// botcrawl.com

const DEFAULTS = Object.freeze({
  enabled: true,
  aggressiveMode: false,
  logRetention: 80,
  themeMode: "dark"
});

const LOG_KEY = "nsv_logs";
const SETTINGS_KEY = "nsv_settings";

function nowIso() {
  return new Date().toISOString();
}

async function getSettings() {
  const { [SETTINGS_KEY]: s } = await chrome.storage.sync.get(SETTINGS_KEY);
  return { ...DEFAULTS, ...(s || {}) };
}

async function setSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial };
  await chrome.storage.sync.set({ [SETTINGS_KEY]: next });
  return next;
}

async function appendLog(level, message, context = {}) {
  try {
    const { [LOG_KEY]: logs } = await chrome.storage.local.get(LOG_KEY);
    const list = Array.isArray(logs) ? logs : [];
    const entry = {
      ts: nowIso(),
      level: String(level || "info"),
      message: String(message || ""),
      context
    };
    list.push(entry);
    const settings = await getSettings();
    const max = Math.max(20, Math.min(500, settings.logRetention || DEFAULTS.logRetention));
    const trimmed = list.slice(-max);
    await chrome.storage.local.set({ [LOG_KEY]: trimmed });
  } catch {
    // Intentionally silent: no console spam
  }
}

async function clearLogs() {
  await chrome.storage.local.set({ [LOG_KEY]: [] });
}

async function injectIntoExistingTabs() {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    try {
      if (!tab.id) continue;
      await chrome.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: ["vendor/qrcodegen.js", "content.js"]
      });
    } catch (e) {
      await appendLog("warn", "Injection skipped on a tab (likely restricted).", {
        tabId: tab.id,
        error: String(e && e.message ? e.message : e)
      });
    }
  }
}

chrome.runtime.onInstalled.addListener(async (details) => {
  const { [SETTINGS_KEY]: existing } = await chrome.storage.sync.get(SETTINGS_KEY);
  if (!existing) {
    await chrome.storage.sync.set({
      [SETTINGS_KEY]: {
        ...DEFAULTS,
        themeMode: details.reason === "install" ? "system" : "dark"
      }
    });
  } else if (!existing.themeMode) {
    await chrome.storage.sync.set({
      [SETTINGS_KEY]: {
        ...existing,
        themeMode: details.reason === "update" ? "dark" : "system"
      }
    });
    await appendLog("info", "Theme setting migrated.", { themeMode: details.reason === "update" ? "dark" : "system" });
  }

  try {
    chrome.runtime.setUninstallURL("https://github.com/reedjones");
  } catch { }

  await appendLog("info", `Installed (${details.reason}).`);
  await injectIntoExistingTabs();
});

chrome.runtime.onStartup.addListener(async () => {
  await appendLog("info", "Browser startup.");
});

function getCurrentTabIndex() {

}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (!msg || typeof msg !== "object") return sendResponse({ ok: false });

      if (msg.type === "nsv_get_state") {
        const settings = await getSettings();
        const { [LOG_KEY]: logs } = await chrome.storage.local.get(LOG_KEY);
        return sendResponse({ ok: true, settings, logs: Array.isArray(logs) ? logs : [] });
      }

      if (msg.type === "nsv_set_state") {
        const settings = await setSettings(msg.settings || {});
        return sendResponse({ ok: true, settings });
      }

      if (msg.type === "nsv_clear_logs") {
        await clearLogs();
        return sendResponse({ ok: true });
      }

      if (msg.type === "nsv_log") {
        await appendLog(msg.level || "info", msg.message || "", msg.context || {});
        return sendResponse({ ok: true });
      }

      if (msg.type === "nsv_download") {
        const url = String(msg.url || "");
        if (!url) return sendResponse({ ok: false, error: "Missing URL." });

        const allowed = /^(https?:|ftp:|file:)/i.test(url);
        if (!allowed) return sendResponse({ ok: false, error: "Blocked scheme." });

        try {
          const id = await chrome.downloads.download({
            url,
            saveAs: true,
            conflictAction: "uniquify"
          });
          return sendResponse({ ok: true, downloadId: id });
        } catch (e) {
          await appendLog("warn", "Download failed.", { url, error: String(e && e.message ? e.message : e) });
          return sendResponse({ ok: false, error: "Download failed." });
        }
      }

      if (msg.type === "nsv_fetch_image") {
        const url = String(msg.url || "");
        if (!url) return sendResponse({ ok: false, error: "Missing URL." });

        const allowed = /^(https?:|ftp:|file:)/i.test(url);
        if (!allowed) return sendResponse({ ok: false, error: "Blocked scheme." });

        try {
          const res = await fetch(url, { method: "GET", credentials: "omit", cache: "no-store" });
          if (!res.ok) {
            await appendLog("warn", "Image fetch failed.", { url, status: res.status });
            return sendResponse({ ok: false, error: "Fetch failed." });
          }

          const contentType = res.headers.get("content-type") || "application/octet-stream";
          const buf = await res.arrayBuffer();

          if (buf.byteLength > 8 * 1024 * 1024) {
            await appendLog("warn", "Image too large for clipboard transfer.", { url, bytes: buf.byteLength });
            return sendResponse({ ok: false, error: "Image too large." });
          }

          const u8 = new Uint8Array(buf);
          return sendResponse({ ok: true, contentType, data: Array.from(u8) });
        } catch (e) {
          await appendLog("warn", "Image fetch threw.", { url, error: String(e && e.message ? e.message : e) });
          return sendResponse({ ok: false, error: "Fetch error." });
        }
      }

      if (msg.type === "nsv_open") {
        const url = String(msg.url || "");
        const disposition = String(msg.disposition || "newTab");

        if (!url) return sendResponse({ ok: false, error: "Missing URL." });

        const allowed = /^(https?:|file:|ftp:|about:blank|chrome-extension:)/i.test(url);
        if (!allowed) return sendResponse({ ok: false, error: "Blocked scheme." });

        if (disposition === "newWindow") {
          await chrome.windows.create({ url, focused: true });
          return sendResponse({ ok: true });
        }

        if (disposition === "incognito") {
          const allowedIncognito = await chrome.extension.isAllowedIncognitoAccess();
          if (!allowedIncognito) return sendResponse({ ok: false, error: "Incognito access not allowed." });
          await chrome.windows.create({ url, incognito: true, focused: true });
          return sendResponse({ ok: true });
        }

        const active = disposition !== "backgroundTab";
        const currentTabIndex = sender.tab?.index || 1000; //will be clamped 

        const index = currentTabIndex + 1;



        await chrome.tabs.create({ url, active, index });
        return sendResponse({ ok: true });
      }

      return sendResponse({ ok: false, error: "Unknown message." });
    } catch (e) {
      await appendLog("error", "Unhandled background error.", { error: String(e && e.message ? e.message : e) });
      return sendResponse({ ok: false, error: "Unhandled error." });
    }
  })();

  return true;
});
