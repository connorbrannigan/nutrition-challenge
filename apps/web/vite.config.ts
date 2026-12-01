import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0', // reachable from the Windows host browser
    port: 5173,
    proxy: { '/api': 'http://localhost:3000' },
  },
});
