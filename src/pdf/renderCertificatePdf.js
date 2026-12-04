// Renders one certificate to a PDF Blob, preferring Web Workers so the page
// stays responsive. Devices with enough cores and memory get two workers, so
// Generate can draw two certificates at once; others keep one. Falls back to
// rendering on the main thread (after yielding so the UI can repaint) if
// workers are unavailable or a worker fails.
import { loadPdfRuntime } from "./pdfRuntime";

const workers = []; // [{ worker, pending: Map<id, { resolve, reject }> }]
let workersBroken = false;
let nextId = 1;

/**
 * How many certificates this device should draw at once: 2 with at least 4 CPU
 * cores and (where the browser reports it) at least 4 GB of memory, else 1.
 * Each worker holds its own copy of the PDF engine and fonts.
 */
export function pdfRenderConcurrency() {
  if (typeof navigator === "undefined") return 1;
  const cores = Number(navigator.hardwareConcurrency) || 1;
  const memoryGb = navigator.deviceMemory;
  if (cores < 4) return 1;
  if (memoryGb != null && Number(memoryGb) < 4) return 1;
  return 2;
}

function failAll(message) {
  for (const slot of workers) {
    for (const { reject } of slot.pending.values()) reject(new Error(message));
    slot.pending.clear();
    slot.worker.terminate();
  }
  workers.length = 0;
}

function spawnWorker() {
  const worker = new Worker(new URL("./pdfWorker.jsx", import.meta.url), { type: "module" });
  const slot = { worker, pending: new Map() };
  worker.onmessage = (event) => {
    const { id, blob, error } = event.data || {};
    const job = slot.pending.get(id);
    if (!job) return;
    slot.pending.delete(id);
    if (error) job.reject(new Error(error));
    else job.resolve(blob);
  };
  worker.onerror = (event) => {
    event.preventDefault?.();
    workersBroken = true;
    failAll(event.message || "PDF worker failed");
  };
  workers.push(slot);
  return slot;
}

/** An idle worker, a new one while under the device's limit, or the least busy. */
function getWorkerSlot() {
  if (workersBroken || typeof Worker === "undefined") return null;
  try {
    const idle = workers.find((slot) => slot.pending.size === 0);
    if (idle) return idle;
    if (workers.length < pdfRenderConcurrency()) return spawnWorker();
    return workers.reduce((best, slot) => (slot.pending.size < best.pending.size ? slot : best));
  } catch {
    workersBroken = true;
    failAll("PDF worker could not start");
    return null;
  }
}

/** Let the browser paint and handle input before more CPU-heavy work. */
export function yieldToBrowser() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function renderOnMainThread(cert) {
  await yieldToBrowser();
  const { pdf, SingleCertificateDocument } = await loadPdfRuntime();
  const React = await import("react");
  return pdf(React.createElement(SingleCertificateDocument, { cert })).toBlob();
}

function renderInWorker(cert) {
  const slot = getWorkerSlot();
  if (!slot) return null;
  const id = nextId++;
  return new Promise((resolve, reject) => {
    slot.pending.set(id, { resolve, reject });
    try {
      slot.worker.postMessage({ id, cert });
    } catch (error) {
      // cert couldn't be cloned (shouldn't happen: certs are plain data)
      slot.pending.delete(id);
      reject(error);
    }
  });
}

/** @returns {Promise<Blob>} */
export async function renderCertificatePdf(cert) {
  const job = renderInWorker(cert);
  if (job) {
    try {
      return await job;
    } catch (error) {
      console.warn("PDF worker failed, rendering on the main thread instead:", error);
    }
  }
  return renderOnMainThread(cert);
}

/** Warm up one worker (loads react-pdf and fonts in the background). */
export function preloadPdfWorker() {
  if (workersBroken || typeof Worker === "undefined" || workers.length > 0) return;
  try {
    spawnWorker();
  } catch {
    workersBroken = true;
  }
}
