import { describe, expect, it } from "vitest";
import { INSTALL_SNOOZE_MS, installMode } from "./installMode";

const ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const IPAD_AS_MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";
const DESKTOP_CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

describe("installMode", () => {
  it("offers the native prompt on Android once the browser allows it", () => {
    expect(installMode({ userAgent: ANDROID, hasPromptEvent: true })).toBe("android");
    expect(installMode({ userAgent: ANDROID, hasPromptEvent: false })).toBe(null);
  });

  it("shows Add to Home Screen steps on iPhone and iPad", () => {
    expect(installMode({ userAgent: IPHONE, maxTouchPoints: 5 })).toBe("ios");
    expect(installMode({ userAgent: IPAD_AS_MAC, platform: "MacIntel", maxTouchPoints: 5 })).toBe("ios");
  });

  it("stays quiet on desktops (Chrome has its own install icon there)", () => {
    expect(installMode({ userAgent: DESKTOP_CHROME, hasPromptEvent: true })).toBe(null);
    expect(installMode({ userAgent: IPAD_AS_MAC, platform: "MacIntel", maxTouchPoints: 0 })).toBe(null);
  });

  it("stays quiet when already installed", () => {
    expect(installMode({ userAgent: IPHONE, maxTouchPoints: 5, standalone: true })).toBe(null);
    expect(installMode({ userAgent: ANDROID, hasPromptEvent: true, standalone: true })).toBe(null);
  });

  it("respects 'Not now' for two weeks", () => {
    const now = 1_800_000_000_000;
    const base = { userAgent: IPHONE, maxTouchPoints: 5, now };
    expect(installMode({ ...base, dismissedAt: String(now - 1000) })).toBe(null);
    expect(installMode({ ...base, dismissedAt: String(now - INSTALL_SNOOZE_MS - 1) })).toBe("ios");
    expect(installMode({ ...base, dismissedAt: "garbage" })).toBe("ios");
  });
});
