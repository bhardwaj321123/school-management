import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // In development the React app runs on port 5173 and the API on port 4000.
    // This sends /api requests to the API, so the browser sees one site.
    proxy: { '/api': 'http://localhost:4000' },
  },
});
