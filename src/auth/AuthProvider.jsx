import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { supabase, SESSION_STORAGE_KEY } from "../lib/supabaseClient";
import { clearSavedSession } from "../utils/jobSerialization";
import {
  cacheAccess,
  cachedAccess,
  clearSessionMarks,
  markActivity,
  markSignedIn,
  sessionExpiryReason,
  setAccessToken,
} from "./session";

const AuthContext = createContext(null);
const SESSION_DEAD_EVENT = "bil-session-dead";

/**
 * Staff login is switched on per build with VITE_STAFF_LOGIN=on. While it's off the
 * app behaves as before (no sign-in, everything except staff management allowed),
 * so the login code can ship before the first accounts exist.
 */
export const STAFF_LOGIN_ENABLED = import.meta.env.VITE_STAFF_LOGIN === "on";

const CHECK_EVERY_MS = 30 * 1000;
const ACTIVITY_THROTTLE_MS = 20 * 1000;
const ACCESS_REFRESH_MS = 5 * 60 * 1000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"];

const isOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;

function hasStoredSession() {
  try {
    return Boolean(SESSION_STORAGE_KEY && localStorage.getItem(SESSION_STORAGE_KEY));
  } catch {
    return false;
  }
}

function friendlyAuthError(error) {
  const msg = String(error?.message || error || "");
  if (error?.code === "email_not_confirmed" || /email not confirmed/i.test(msg)) {
    return "Confirm your email address first: open the link we emailed you, then sign in.";
  }
  if (/invalid login credentials/i.test(msg)) return "Wrong email or password.";
  if (/banned|user is banned/i.test(msg)) return "This account has been deactivated. Ask an admin.";
  if (/failed to fetch|network/i.test(msg)) return "Can't reach the server. Check the internet connection.";
  return msg || "Sign-in failed.";
}

/**
 * Staff sign-in state.
 *   status: "loading" | "signedOut" | "signedIn"
 *   access: { id, email, full_name, roles[], permissions[], must_change_password }
 * Offline grace: a device that was signed in keeps working offline (with the access it
 * last saw) and is checked against the 12 h / 15 min rules and deactivation once online.
 */
export default function AuthProvider({ children }) {
  const [status, setStatus] = useState("loading");
  const [access, setAccess] = useState(null);
  const [notice, setNotice] = useState("");
  const statusRef = useRef(status);
  statusRef.current = status;

  const endSession = useCallback(async (reason = "") => {
    clearSessionMarks();
    // Shared lab PCs: the next person must not see this person's unfinished bulk job.
    // (Signing out unmounts the bulk session, which cancels its pending autosave; the
    // second clear catches one that fired in between.)
    clearSavedSession();
    setTimeout(clearSavedSession, 0);
    setAccessToken(null);
    setAccess(null);
    setStatus("signedOut");
    setNotice(reason);
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // offline: the local session is removed anyway
    }
  }, []);

  /** Load roles/permissions. Returns false if the account has no access (then signs out). */
  const loadAccess = useCallback(async () => {
    const { data, error } = await supabase.rpc("my_access");
    if (error) {
      // Network trouble: keep what we had. An auth rejection means the session is dead.
      if (error.code === "PGRST301" || /jwt|token/i.test(error.message || "")) {
        await endSession("Your session has ended. Sign in again.");
        return false;
      }
      return true;
    }
    if (!data) {
      await endSession("This account isn't set up for the lab app yet. Ask an admin.");
      return false;
    }
    if (!data.active) {
      await endSession("This account has been deactivated. Ask an admin.");
      return false;
    }
    cacheAccess(data);
    setAccess(data);
    return true;
  }, [endSession]);

  // Start-up: restore the session (or, offline, the last one we had).
  useEffect(() => {
    if (!STAFF_LOGIN_ENABLED) return undefined;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession().catch(() => ({ data: {} }));
      if (cancelled) return;
      const session = data?.session;
      const cached = cachedAccess();
      if (session) {
        setAccessToken(session.access_token);
        if (isOnline()) {
          const reason = sessionExpiryReason();
          if (reason) return endSession(reason);
        }
        if (cached) {
          setAccess(cached);
          setStatus("signedIn");
        }
        if (isOnline()) {
          if (await loadAccess()) setStatus("signedIn");
        } else if (!cached) {
          setStatus("signedOut");
        }
        return;
      }
      if (!isOnline() && hasStoredSession() && cached) {
        // Offline with an expired token supabase couldn't refresh: offline grace.
        setAccess(cached);
        setStatus("signedIn");
        return;
      }
      setStatus("signedOut");
    })();
    return () => {
      cancelled = true;
    };
  }, [endSession, loadAccess]);

  // Keep the API token current; react to sign-out from another tab.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.access_token) setAccessToken(session.access_token);
      if (event === "SIGNED_OUT" && statusRef.current === "signedIn") {
        clearSessionMarks();
        clearSavedSession();
        setAccessToken(null);
        setAccess(null);
        setStatus("signedOut");
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // 12 h / 15 min rules (online only), activity tracking, and picking up
  // deactivation or role changes.
  useEffect(() => {
    if (status !== "signedIn") return undefined;
    let lastMark = 0;
    const onActivity = () => {
      const now = Date.now();
      if (now - lastMark < ACTIVITY_THROTTLE_MS) return;
      // Activity after the idle limit doesn't revive a session that already expired.
      if (isOnline() && sessionExpiryReason(now)) return;
      lastMark = now;
      markActivity(now);
    };
    const check = () => {
      if (!isOnline()) return;
      const reason = sessionExpiryReason();
      if (reason) endSession(reason);
    };
    const recheckAccess = () => {
      if (isOnline()) loadAccess();
    };
    const onOnline = () => {
      check();
      if (statusRef.current === "signedIn") recheckAccess();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") onOnline();
    };
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    const checkTimer = setInterval(check, CHECK_EVERY_MS);
    const accessTimer = setInterval(recheckAccess, ACCESS_REFRESH_MS);
    return () => {
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(checkTimer);
      clearInterval(accessTimer);
    };
  }, [status, endSession, loadAccess]);

  const signIn = useCallback(
    async (email, password) => {
      if (!isOnline()) throw new Error("Signing in needs an internet connection.");
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) {
        const err = new Error(friendlyAuthError(error));
        err.code = error.code || (/email not confirmed/i.test(error.message || "") ? "email_not_confirmed" : "");
        throw err;
      }
      setAccessToken(data.session?.access_token);
      markSignedIn();
      setNotice("");
      // Don't enter the app without roles/permissions: retry a network blip a few times.
      for (let attempt = 0; attempt < 3; attempt++) {
        const { data: accessData, error: accessError } = await supabase.rpc("my_access");
        if (!accessError) {
          if (!accessData || !accessData.active) {
            await endSession("");
            throw new Error(
              accessData ? "This account has been deactivated. Ask an admin." : "This account isn't set up for the lab app yet. Ask an admin.",
            );
          }
          cacheAccess(accessData);
          setAccess(accessData);
          setStatus("signedIn");
          return;
        }
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
      await endSession("");
      throw new Error("Signed in, but couldn't load your access. Check the connection and try again.");
    },
    [loadAccess],
  );

  const changeOwnPassword = useCallback(
    async (password) => {
      const { data, error } = await supabase.functions.invoke("admin-users", {
        body: { action: "change_own_password", password },
      });
      if (error || data?.error) {
        const body = await error?.context?.json?.().catch(() => null);
        throw new Error(body?.error || data?.error || error?.message || "Couldn't change the password.");
      }
      // Supabase ends every session of an account whose password is changed this way,
      // including this one, so sign straight back in with the new password.
      const email = access?.email;
      const { data: fresh, error: signInError } = email
        ? await supabase.auth.signInWithPassword({ email, password })
        : { data: null, error: new Error("no email") };
      if (signInError || !fresh?.session) {
        await endSession("Your password was changed. Sign in with your new password.");
        return;
      }
      setAccessToken(fresh.session.access_token);
      await loadAccess();
    },
    [access, endSession, loadAccess],
  );

  // The server said the session no longer exists (password changed elsewhere,
  // account deactivated, signed out on another device): sign out cleanly.
  useEffect(() => {
    const onDead = () => {
      if (statusRef.current === "signedIn") endSession("Your session has ended. Sign in again.");
    };
    window.addEventListener(SESSION_DEAD_EVENT, onDead);
    return () => window.removeEventListener(SESSION_DEAD_EVENT, onDead);
  }, [endSession]);

  const value = useMemo(
    () => ({
      status,
      access,
      notice,
      signIn,
      signOut: () => endSession(""),
      changeOwnPassword,
      refreshAccess: loadAccess,
      can: (permission) =>
        STAFF_LOGIN_ENABLED
          ? permission === "view_data" || Boolean(access?.permissions?.includes(permission))
          : permission !== "manage_staff",
    }),
    [status, access, notice, signIn, endSession, changeOwnPassword, loadAccess],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** Where the confirmation email's link should bring people back to. */
export const confirmRedirectUrl = () => `${window.location.origin}/?confirmed=1`;

/** Send the "confirm your email" message again (for accounts not confirmed yet). */
export async function resendConfirmation(email) {
  const { error } = await supabase.auth.resend({
    type: "signup",
    email: email.trim().toLowerCase(),
    options: { emailRedirectTo: confirmRedirectUrl() },
  });
  if (error) throw new Error(error.message || "Couldn't send the email.");
}

/** Shared by the admin page: call the admin-users edge function. */
export async function adminUsers(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke("admin-users", { body: { action, ...payload } });
  if (error) {
    const body = await error.context?.json?.().catch(() => null);
    if (error.context?.status === 401) window.dispatchEvent(new Event(SESSION_DEAD_EVENT));
    throw new Error(body?.error || error.message || "Request failed.");
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
