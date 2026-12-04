let runtimePromise = null;
let pdfLibPromise = null;

/**
 * Loads pdf-lib on demand (memoised). This is all the page itself needs: it
 * merges the certificates that the PDF worker has already drawn.
 */
export function loadPdfLib() {
  if (!pdfLibPromise) {
    pdfLibPromise = import("pdf-lib").then((pdfLib) => ({ PDFDocument: pdfLib.PDFDocument }));
    pdfLibPromise.catch(() => {
      pdfLibPromise = null;
    });
  }
  return pdfLibPromise;
}

/**
 * Loads @react-pdf/renderer and the certificate document on the main thread
 * (memoised). Only the fallback for when the PDF worker can't run, so it is
 * never loaded up front: it is large and slow to start on phones.
 */
export function loadPdfRuntime() {
  if (!runtimePromise) {
    runtimePromise = Promise.all([
      import("@react-pdf/renderer"),
      import("./BulkCertificatesDocument"),
    ]).then(([reactPdf, documentModule]) => ({
      pdf: reactPdf.pdf,
      SingleCertificateDocument: documentModule.default,
    }));
    runtimePromise.catch(() => {
      runtimePromise = null;
    });
  }
  return runtimePromise;
}
