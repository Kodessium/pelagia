import { defineConfig } from 'vite';
export default defineConfig({
  server: { port: 5188, strictPort: true, watch: { ignored: ['**/public/data/**', '**/public/tex/**'] } },
  build: { target: 'esnext', chunkSizeWarningLimit: 3000 },
  worker: { format: 'es' },
  optimizeDeps: { include: ['three/webgpu', 'three/tsl'] },
});
