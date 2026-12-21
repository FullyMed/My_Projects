import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    exclude: ['lucide-react'],
  },
  build: {
    // The 3D week (Three.js, about 560 kB) is one chunk that loads after the page.
    chunkSizeWarningLimit: 600,
    // Vite 5's browser list. Vite 8's default would drop iPhones before iOS 16.4.
    target: ['es2020', 'edge88', 'firefox78', 'chrome87', 'safari14'],
  },
});
