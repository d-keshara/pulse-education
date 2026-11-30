import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const page = (p: string) => resolve(import.meta.dirname, p);

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: { home: page('index.html'), apply: page('apply.html'), app: page('app/index.html') },
    },
  },
});
