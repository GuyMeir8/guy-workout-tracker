import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Generates the app icons in public/ from public/icon.svg:
//   npx pwa-assets-generator
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, resizeOptions: { background: '#0b0b0f' } },
    apple: { ...minimal2023Preset.apple, resizeOptions: { background: '#0b0b0f' } },
  },
  images: ['public/icon.svg'],
});
