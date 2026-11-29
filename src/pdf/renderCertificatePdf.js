// Renders one certificate to a PDF Blob, preferring a Web Worker so the page
// stays responsive. Falls back to rendering on the main thread (after yielding
// so the UI can repaint) if workers are unavailable or the worker fails.
import { loadPdfRuntime } from "./pdfRuntime";

let worker = null;
let workerBroken = false;
let nextId = 1;
const pending = new Map();

function failAll(message) {
  for (const { reject } of pending.values()) reject(new Error(message));
  pending.clear();
}

function getWorker() {
  if (workerBroken || typeof Worker === "undefined") return null;
  if (!worker) {
    try {
      worker = new Worker(new URL("./pdfWorker.jsx", import.meta.url), { type: "module" });
      worker.onmessage = (event) => {
        const { id, blob, error } = event.data || {};
        const job = pending.get(id);
        if (!job) return;
        pending.delete(id);
        if (error) job.reject(new Error(error));
        else job.resolve(blob);
      };
      worker.onerror = (event) => {
        event.preventDefault?.();
        workerBroken = true;
        worker?.terminate();
        worker = null;
        failAll(event.message || "PDF worker failed");
      };
    } catch {
      workerBroken = true;
      worker = null;
    }
  }
  return worker;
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
  const w = getWorker();
  if (!w) return null;
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    try {
      w.postMessage({ id, cert });
    } catch (error) {
      // cert couldn't be cloned (shouldn't happen: certs are plain data)
      pending.delete(id);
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

/** Warm up the worker (loads react-pdf and fonts in the background). */
export function preloadPdfWorker() {
  getWorker();
}
