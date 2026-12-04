import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A stand-in for the PDF worker: answers each job after a short delay.
let spawned;
class FakeWorker {
  constructor() {
    this.jobs = 0;
    spawned.push(this);
  }
  postMessage({ id, cert }) {
    this.jobs += 1;
    setTimeout(() => this.onmessage?.({ data: { id, blob: `pdf:${cert.n}` } }), 20);
  }
  terminate() {}
}

async function load({ cores, memory }) {
  vi.resetModules();
  vi.stubGlobal("navigator", { hardwareConcurrency: cores, deviceMemory: memory });
  return import("./renderCertificatePdf.js");
}

beforeEach(() => {
  spawned = [];
  vi.stubGlobal("Worker", FakeWorker);
});
afterEach(() => vi.unstubAllGlobals());

describe("renderCertificatePdf worker pool", () => {
  it("draws two certificates at once on a capable device", async () => {
    const mod = await load({ cores: 8, memory: 8 });
    expect(mod.pdfRenderConcurrency()).toBe(2);
    mod.preloadPdfWorker();
    const blobs = await Promise.all([1, 2, 3, 4].map((n) => mod.renderCertificatePdf({ n })));
    expect(blobs).toEqual(["pdf:1", "pdf:2", "pdf:3", "pdf:4"]);
    expect(spawned).toHaveLength(2);
    expect(spawned.map((w) => w.jobs)).toEqual([2, 2]);
  });

  it("keeps one worker on small devices", async () => {
    for (const device of [{ cores: 2, memory: 8 }, { cores: 8, memory: 2 }]) {
      spawned = [];
      const mod = await load(device);
      expect(mod.pdfRenderConcurrency()).toBe(1);
      await Promise.all([1, 2, 3].map((n) => mod.renderCertificatePdf({ n })));
      expect(spawned).toHaveLength(1);
    }
  });

  it("allows two workers when the browser doesn't report memory (Safari)", async () => {
    const mod = await load({ cores: 6, memory: undefined });
    expect(mod.pdfRenderConcurrency()).toBe(2);
  });

  it("preloads only one worker", async () => {
    const mod = await load({ cores: 8, memory: 8 });
    mod.preloadPdfWorker();
    mod.preloadPdfWorker();
    expect(spawned).toHaveLength(1);
  });
});
