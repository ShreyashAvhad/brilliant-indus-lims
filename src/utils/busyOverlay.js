// A tiny global "working on it" overlay. Heavy work (opening a big job) can
// block the page for a while; the overlay is painted first, its spinner is a
// pure CSS rotation that the browser keeps animating even while scripts run,
// and it hides once the page has been responsive again for a moment.

let current = null; // { title, detail } | null
const listeners = new Set();

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeBusy(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getBusy() {
  return current;
}

export function showBusy(info) {
  performance.mark?.("busy-overlay:show");
  current = { title: info?.title || "Working…", detail: info?.detail || "" };
  emit();
}

export function hideBusy() {
  performance.mark?.("busy-overlay:hide");
  current = null;
  emit();
}

/** Resolves after the browser has painted at least one frame. */
export function afterPaint() {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}

/**
 * Resolves once the page has kept up with a 100 ms timer for `quietMs` in a
 * row, i.e. whatever heavy work was queued has finished. Gives up after
 * `maxMs` so the overlay can never get stuck.
 */
export function whenResponsive({ quietMs = 400, maxMs = 5 * 60 * 1000, until = null } = {}) {
  return new Promise((resolve) => {
    const started = performance.now();
    let last = started;
    let quietSince = started;
    const tick = () => {
      const now = performance.now();
      if (now - last > 160) quietSince = now; // a tick ran late: page was busy
      if (until && !until()) quietSince = now; // the work hasn't shown up yet
      last = now;
      if (now - quietSince >= quietMs || now - started >= maxMs) {
        resolve();
        return;
      }
      setTimeout(tick, 100);
    };
    setTimeout(tick, 100);
  });
}

/** Show the overlay, let it paint, run `work`, then hide when the page is responsive. */
export async function runWithBusyOverlay(info, work, { until = null } = {}) {
  showBusy(info);
  await afterPaint();
  await afterPaint();
  performance.mark?.("busy-overlay:painted");
  try {
    return await work();
  } finally {
    await whenResponsive({ until });
    hideBusy();
  }
}

/** Jobs bigger than this get the overlay when opened. */
export const BIG_JOB_ROWS = 25;

/** True once the bulk table shows at least `count` rows. */
export function bulkRowsRendered(count) {
  return () => document.querySelectorAll("tbody tr[data-bulk-row]").length >= count;
}
