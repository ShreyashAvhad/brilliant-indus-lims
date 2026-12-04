import { beforeEach, describe, expect, it } from "vitest";
import { ABSOLUTE_LIMIT_MS, IDLE_LIMIT_MS, markActivity, markSignedIn, sessionExpiryReason } from "./session";

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

describe("sessionExpiryReason", () => {
  const t0 = 1_800_000_000_000;
  beforeEach(() => store.clear());

  it("is fine right after sign-in", () => {
    markSignedIn(t0);
    expect(sessionExpiryReason(t0 + 1000)).toBeNull();
  });

  it("ends after 15 minutes idle", () => {
    markSignedIn(t0);
    expect(sessionExpiryReason(t0 + IDLE_LIMIT_MS)).toBeNull();
    expect(sessionExpiryReason(t0 + IDLE_LIMIT_MS + 1)).toMatch(/15 minutes/);
  });

  it("activity keeps it alive, but not past 12 hours", () => {
    markSignedIn(t0);
    for (let t = t0; t < t0 + ABSOLUTE_LIMIT_MS; t += 10 * 60 * 1000) markActivity(t);
    markActivity(t0 + ABSOLUTE_LIMIT_MS);
    expect(sessionExpiryReason(t0 + ABSOLUTE_LIMIT_MS)).toBeNull();
    expect(sessionExpiryReason(t0 + ABSOLUTE_LIMIT_MS + 1)).toMatch(/12 hours/);
  });

  it("has nothing to enforce without a recorded sign-in", () => {
    expect(sessionExpiryReason(t0)).toBeNull();
  });
});
