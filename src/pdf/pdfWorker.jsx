// Web Worker: draws certificate PDFs off the main thread so the bulk page never
// freezes while certificates render. Receives { id, cert } and replies with
// { id, blob } or { id, error }. Jobs are processed one at a time.
import React from "react";
import { pdf } from "@react-pdf/renderer";
import SingleCertificateDocument from "./BulkCertificatesDocument";

let chain = Promise.resolve();

self.onmessage = (event) => {
  const { id, cert } = event.data || {};
  chain = chain.then(async () => {
    try {
      const blob = await pdf(<SingleCertificateDocument cert={cert} />).toBlob();
      self.postMessage({ id, blob });
    } catch (error) {
      self.postMessage({ id, error: error?.message || String(error) });
    }
  });
};
