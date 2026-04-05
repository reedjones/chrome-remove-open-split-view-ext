No Split View: Context Menu Fix

modified from botcrawl.com

What it does
- Replaces the right-click menu for links and images with a clean Chrome-style menu that removes Split View items.
- Includes theme modes: System, Dark, and Light.
- Shift + Right-click always shows Chrome's native menu.


Fixes - 
- make tab open next to current tab 
- make tab open in background 

Permissions
- storage: save your enabled state, theme mode, and other local settings.
- scripting: used only to inject the extension menu scripts into already-open tabs on install or update.
- downloads: used for "Save link as..." and "Save image as...".
- clipboardWrite: used for copy link address and copy image.

Privacy
- The extension does not collect analytics, tracking data, or browsing history.
- Settings and diagnostics stay in Chrome storage on the user's device.

Incognito
- To enable "Open link in incognito window", go to chrome://extensions > Details > Allow in Incognito.

Build
- Zip the folder so manifest.json is at the root, then upload the zip to the Chrome Web Store.
