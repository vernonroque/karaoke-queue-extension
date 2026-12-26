import { defineConfig } from 'wxt';
import { publicEnv } from '../public-env';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  // A visible folder, so it can be picked in Chrome's "Load unpacked" window.
  outDir: 'build',
  outDirTemplate: 'karaoke-queue',
  vite: ({ command }) => ({ define: command === 'build' || command === 'serve' ? publicEnv() : {} }),
  manifest: {
    name: 'Karaoke Queue',
    description: 'Run a karaoke queue beside your videos, without covering the screen.',
    minimum_chrome_version: '116',
    permissions: ['sidePanel', 'storage'],
    action: { default_title: 'Open Karaoke Queue' },
  },
});
