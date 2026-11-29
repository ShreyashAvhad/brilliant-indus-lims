// Decides which "install this app" hint to show, if any.
//   "android": the browser offered a native install prompt (beforeinstallprompt)
//   "ios":     iPhone/iPad, where installing is Share → Add to Home Screen
//   null:      already installed, not a phone/tablet, or no way to install

export const INSTALL_DISMISS_KEY = "bil.installPrompt.dismissedAt";
export const INSTALL_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

export function isIosDevice({ userAgent = "", platform = "", maxTouchPoints = 0 } = {}) {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return true;
  // iPadOS 13+ reports itself as a Mac; real Macs have no touch points.
  return /Macintosh/i.test(userAgent) && maxTouchPoints > 1 && !/Windows/i.test(platform);
}

export function isMobileDevice({ userAgent = "", maxTouchPoints = 0 } = {}) {
  return (
    /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)
  );
}

export function installMode({
  userAgent = "",
  platform = "",
  maxTouchPoints = 0,
  standalone = false,
  hasPromptEvent = false,
  dismissedAt = null,
  now = Date.now(),
} = {}) {
  if (standalone) return null;
  const dismissed = Number(dismissedAt);
  if (Number.isFinite(dismissed) && dismissed > 0 && now - dismissed < INSTALL_SNOOZE_MS) {
    return null;
  }
  const device = { userAgent, platform, maxTouchPoints };
  if (!isMobileDevice(device)) return null;
  if (isIosDevice(device)) return "ios";
  return hasPromptEvent ? "android" : null;
}
