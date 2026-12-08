import { cpus } from 'node:os';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { ENQUIRY_CARD, missingPreviewTags, withPreviewCard } from './src/utils/linkPreview';

/** Writes enquiry.html: the app's page with the enquiry link's own preview card (see src/utils/linkPreview.ts). */
const enquiryPreview = (): Plugin => ({
  name: 'enquiry-link-preview',
  apply: 'build',
  enforce: 'post',
  generateBundle(_options, bundle) {
    const index = bundle['index.html'];
    if (!index || index.type !== 'asset') this.error('enquiry link preview: the build has no index.html to copy.');
    // A changed index.html that no longer has the og tags must fail the build, not ship the enquiry link without its card.
    const missing = missingPreviewTags(String(index.source));
    if (missing.length) this.error(`enquiry link preview: index.html has no ${missing.join(', ')} tag.`);
    this.emitFile({ type: 'asset', fileName: 'enquiry.html', source: withPreviewCard(String(index.source), ENQUIRY_CARD) });
  },
});

export default defineConfig({
  plugins: [react(), enquiryPreview()],
  server: {
    port: 5173,
    watch: {
      usePolling: true,
    },
    proxy: {
      // The docker-compose service name, not "localhost" — this proxy
      // runs *inside* the frontend container, where "localhost" is the
      // frontend container's own loopback, not the backend's. Restarting
      // (or recreating) the frontend container surfaced this: it was
      // only ever proxying successfully by accident, on however this
      // container's network happened to be set up at its original
      // startup — a fresh container reliably gets ECONNREFUSED instead.
      // Matches how `backend` itself already reaches `db` (see
      // DB_HOST: db in docker-compose.yml), the standard pattern for
      // cross-container calls on a compose bridge network.
      '/api': 'http://backend:4000',
      '/uploads': 'http://backend:4000',
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/tests/setup.ts',
    // At most 4 test files at once. The default (one per CPU, less one) ran 13 on the dev laptop beside Docker, and the
    // tests that render a whole page went past the 5 s limit. Measured: 4 takes no longer overall than 7.
    maxWorkers: Math.max(1, Math.min(4, cpus().length - 1)),
    minWorkers: 1,
  },
});
