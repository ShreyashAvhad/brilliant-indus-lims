import { Font } from "@react-pdf/renderer";

let registered = false;

/**
 * Liberation Serif (SIL OFL, see public/fonts/LICENSE-LiberationSerif.txt) is
 * metric-compatible with Times New Roman; it is registered under the
 * "TimesNewRoman" family name that the certificate styles reference.
 */
export function registerCertificateFonts(baseUrl = "/fonts/") {
  if (registered) return;
  registered = true;
  Font.register({
    family: "TimesNewRoman",
    fonts: [
      { src: `${baseUrl}LiberationSerif-Regular.ttf`, fontWeight: 400 },
      { src: `${baseUrl}LiberationSerif-Bold.ttf`, fontWeight: 700 },
      { src: `${baseUrl}LiberationSerif-Italic.ttf`, fontWeight: 400, fontStyle: "italic" },
      { src: `${baseUrl}LiberationSerif-BoldItalic.ttf`, fontWeight: 700, fontStyle: "italic" },
    ],
  });
}
