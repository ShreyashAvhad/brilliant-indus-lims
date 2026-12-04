// Session rules and the current access token, shared by the auth provider and
// the code that calls /api (axios adapter, sync fetch).

export const ABSOLUTE_LIMIT_MS = 12 * 60 * 60 * 1000; // signed out 12 h after signing in
export const IDLE_LIMIT_MS = 15 * 60 * 1000; // …or after 15 min without activity
// Both only apply while online: an offline device keeps working and is checked
// as soon as it reconnects.

const LOGIN_AT_KEY = "bil-login-at";
const ACTIVITY_KEY = "bil-last-activity";
const ACCESS_KEY = "bil-access";

let accessToken = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

/** Headers for a request to our own /api. */
export function authHeaders() {
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : {};
}

function readNumber(key) {
  const n = Number(localStorage.getItem(key));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function markSignedIn(now = Date.now()) {
  localStorage.setItem(LOGIN_AT_KEY, String(now));
  localStorage.setItem(ACTIVITY_KEY, String(now));
}

export function markActivity(now = Date.now()) {
  localStorage.setItem(ACTIVITY_KEY, String(now));
}

/** Why the session should end now, or null. Pure apart from reading localStorage. */
export function sessionExpiryReason(now = Date.now()) {
  const loginAt = readNumber(LOGIN_AT_KEY);
  const lastActivity = readNumber(ACTIVITY_KEY) ?? loginAt;
  if (loginAt && now - loginAt > ABSOLUTE_LIMIT_MS) {
    return "You were signed out after 12 hours. Sign in again to continue.";
  }
  if (lastActivity && now - lastActivity > IDLE_LIMIT_MS) {
    return "You were signed out after 15 minutes without activity.";
  }
  return null;
}

export function cacheAccess(access) {
  if (access) localStorage.setItem(ACCESS_KEY, JSON.stringify(access));
  else localStorage.removeItem(ACCESS_KEY);
}

export function cachedAccess() {
  try {
    return JSON.parse(localStorage.getItem(ACCESS_KEY) || "null");
  } catch {
    return null;
  }
}

export function clearSessionMarks() {
  localStorage.removeItem(LOGIN_AT_KEY);
  localStorage.removeItem(ACTIVITY_KEY);
  cacheAccess(null);
}
