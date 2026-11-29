// Generates the PWA icons in public/ from public/icon.svg:
//   npx pwa-assets-generator
const { defineConfig, minimal2023Preset } = require("@vite-pwa/assets-generator/config");

module.exports = defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: "#1a237e" } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: "#1a237e" } },
  },
  images: ["public/icon.svg"],
});
