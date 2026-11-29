let runtimePromise = null;

/** Loads @react-pdf/renderer, pdf-lib and the certificate document on demand (memoised). */
export function loadPdfRuntime() {
  if (!runtimePromise) {
    runtimePromise = Promise.all([
      import("@react-pdf/renderer"),
      import("pdf-lib"),
      import("./BulkCertificatesDocument"),
    ]).then(([reactPdf, pdfLib, documentModule]) => ({
      pdf: reactPdf.pdf,
      PDFDocument: pdfLib.PDFDocument,
      SingleCertificateDocument: documentModule.default,
    }));
    runtimePromise.catch(() => {
      runtimePromise = null;
    });
  }
  return runtimePromise;
}
